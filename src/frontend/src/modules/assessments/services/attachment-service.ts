import 'server-only';

import type { UserDTO } from '@/modules/accounts/contracts/auth-contract';
import {
  FILE_UPLOAD_LIMITS,
  SPEAKING_AUDIO_ALLOWED_MIME_TYPES,
  SUBMISSION_ALLOWED_MIME_TYPES,
  TUTOR_MATERIAL_ALLOWED_MIME_TYPES,
  type AttachmentDTO,
} from '@/modules/files/contracts/file-contract';
import { verifyUploadedFile } from '@/modules/files/server/file-verifier';
import {
  buildPrivateObjectKey,
  getPrivateStorageProvider,
} from '@/modules/files/server/storage-provider';
import { canAssessment } from '../lib/authorization';
import { AssessmentDomainError, toSafeAssessmentDomainError } from '../lib/errors';
import { toAssessmentAttachmentDTO } from '../mappers/assessment-dto-mapper';
import * as repo from '../repositories/assessment-repository';
import { requireAuthenticatedActor } from './actor-context';

export type AssessmentUploadPurpose = 'ASSIGNMENT' | 'SUBMISSION' | 'SPEAKING';

export interface UploadAssessmentAttachmentParams {
  purpose: AssessmentUploadPurpose;
  fileBuffer: Buffer | Uint8Array;
  fileName?: string | null;
  declaredMimeType?: string | null;
}

export interface DownloadedAssessmentAttachmentPayload {
  buffer: Buffer;
  fileName: string;
  detectedMimeType: string;
  sizeBytes: number;
}

const STAGING_TTL_MS = 24 * 60 * 60 * 1000;

export async function uploadAssessmentAttachment(
  params: UploadAssessmentAttachmentParams,
  actorOverride?: UserDTO,
): Promise<AttachmentDTO> {
  const actor = actorOverride ?? (await requireAuthenticatedActor());

  let maxBytes: number;
  let allowedMimeTypes: readonly string[];
  let namespace: 'assignments' | 'submissions';

  if (params.purpose === 'ASSIGNMENT') {
    if (!canAssessment(actor, 'attachment:upload:tutor')) {
      throw new AssessmentDomainError('FORBIDDEN');
    }
    maxBytes = FILE_UPLOAD_LIMITS.TUTOR_MATERIAL_MAX_BYTES;
    allowedMimeTypes = TUTOR_MATERIAL_ALLOWED_MIME_TYPES;
    namespace = 'assignments';
  } else if (params.purpose === 'SPEAKING') {
    if (
      !canAssessment(actor, 'attachment:upload:student') &&
      !canAssessment(actor, 'attachment:upload:tutor')
    ) {
      throw new AssessmentDomainError('FORBIDDEN');
    }
    maxBytes = FILE_UPLOAD_LIMITS.SPEAKING_AUDIO_MAX_BYTES;
    allowedMimeTypes = SPEAKING_AUDIO_ALLOWED_MIME_TYPES;
    namespace = 'submissions';
  } else if (params.purpose === 'SUBMISSION') {
    if (
      !canAssessment(actor, 'attachment:upload:student') &&
      !canAssessment(actor, 'attachment:upload:tutor')
    ) {
      throw new AssessmentDomainError('FORBIDDEN');
    }
    maxBytes = FILE_UPLOAD_LIMITS.SUBMISSION_MAX_FILE_BYTES;
    allowedMimeTypes = SUBMISSION_ALLOWED_MIME_TYPES;
    namespace = 'submissions';
  } else {
    throw new AssessmentDomainError('VALIDATION_ERROR', { purpose: 'INVALID_UPLOAD_PURPOSE' });
  }

  let verified;
  try {
    verified = verifyUploadedFile({
      buffer: params.fileBuffer,
      declaredMimeType: params.declaredMimeType,
      fileName: params.fileName,
      maxBytes,
      allowedMimeTypes,
    });
  } catch (error) {
    throw toSafeAssessmentDomainError(error);
  }

  const dailyWindowStart = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const usage = await repo.getUserCombinedStorageUsageBytes(actor.id, dailyWindowStart);
  if (
    usage.dailyBytes + verified.sizeBytes > FILE_UPLOAD_LIMITS.USER_DAILY_UPLOAD_QUOTA_BYTES ||
    usage.totalBytes + verified.sizeBytes > FILE_UPLOAD_LIMITS.USER_TOTAL_STORAGE_QUOTA_BYTES
  ) {
    throw new AssessmentDomainError('STORAGE_QUOTA_EXCEEDED');
  }

  const storage = getPrivateStorageProvider();
  const objectKey = buildPrivateObjectKey(namespace, actor.id, verified.sanitizedFileName);

  await storage.putObject({
    objectKey,
    body: params.fileBuffer,
    contentType: verified.detectedMimeType,
  });

  try {
    const staging = await repo.createAssessmentUploadStaging({
      uploadedById: actor.id,
      purpose: params.purpose,
      objectKey,
      fileName: verified.sanitizedFileName,
      detectedMimeType: verified.detectedMimeType,
      sizeBytes: verified.sizeBytes,
      checksumSha256: verified.checksumSha256,
      status: 'VERIFIED',
      expiresAt: new Date(Date.now() + STAGING_TTL_MS),
    });

    return toAssessmentAttachmentDTO(staging);
  } catch (error) {
    await storage.deleteObject(objectKey).catch(() => undefined);
    throw toSafeAssessmentDomainError(error);
  }
}

/**
 * Promotes staged uploads (or copies already-promoted owned attachments when republishing/duplicating)
 * into permanent `Attachment` rows owned by `assignmentVersionId` or `submissionId`,
 * strictly preserving `num_nonnulls(material_id, assignment_version_id, submission_id) = 1`.
 */
export async function bindAttachmentsToOwner(
  params: {
    actorUserId: string;
    attachmentIds: string[];
    ownerType: 'ASSIGNMENT_VERSION' | 'SUBMISSION';
    ownerId: string;
    allowedPurposes: readonly AssessmentUploadPurpose[];
  },
  tx: repo.TxClient,
) {
  const uniqueIds = Array.from(new Set(params.attachmentIds.filter(Boolean)));
  if (uniqueIds.length === 0) return [];

  const stagings = await repo.findAssessmentUploadStagingsByIds(uniqueIds, tx);
  const stagingById = new Map(stagings.map((s) => [s.id, s]));

  const existingAttachments = await repo.findAttachmentsByIds(uniqueIds, tx);
  const existingById = new Map(existingAttachments.map((a) => [a.id, a]));

  const storage = getPrivateStorageProvider();
  const createdAttachments = [];

  for (const id of uniqueIds) {
    const staging = stagingById.get(id);
    if (staging) {
      if (staging.uploadedById !== params.actorUserId) {
        throw new AssessmentDomainError('FORBIDDEN', { attachmentIds: 'ATTACHMENT_FORBIDDEN' });
      }
      if (staging.status !== 'VERIFIED') {
        throw new AssessmentDomainError('FORBIDDEN', { attachmentIds: 'FILE_UNVERIFIED' });
      }
      if (
        !params.allowedPurposes.includes(staging.purpose as AssessmentUploadPurpose)
      ) {
        throw new AssessmentDomainError('VALIDATION_ERROR', {
          attachmentIds: 'ATTACHMENT_PURPOSE_MISMATCH',
        });
      }

      const promoted = await repo.createLinkedAttachment(
        {
          id: staging.id,
          uploadedById: staging.uploadedById,
          assignmentVersionId:
            params.ownerType === 'ASSIGNMENT_VERSION' ? params.ownerId : null,
          submissionId: params.ownerType === 'SUBMISSION' ? params.ownerId : null,
          objectKey: staging.objectKey,
          fileName: staging.fileName,
          detectedMimeType: staging.detectedMimeType,
          sizeBytes: staging.sizeBytes,
          checksumSha256: staging.checksumSha256,
          status: 'VERIFIED',
        },
        tx,
      );
      await repo.deleteAssessmentUploadStaging(staging.id, tx);
      createdAttachments.push(promoted);
      continue;
    }

    const existing = existingById.get(id);
    if (existing) {
      if (existing.uploadedById !== params.actorUserId) {
        throw new AssessmentDomainError('FORBIDDEN', { attachmentIds: 'ATTACHMENT_FORBIDDEN' });
      }
      if (existing.status !== 'VERIFIED') {
        throw new AssessmentDomainError('FORBIDDEN', { attachmentIds: 'FILE_UNVERIFIED' });
      }

      // Copy storage object under a fresh unique objectKey for the new version/submission owner
      const namespace =
        params.ownerType === 'ASSIGNMENT_VERSION' ? 'assignments' : 'submissions';
      const clonedKey = buildPrivateObjectKey(namespace, params.actorUserId, existing.fileName);
      const sourceBytes = await storage.readObject(existing.objectKey);
      await storage.putObject({
        objectKey: clonedKey,
        body: sourceBytes,
        contentType: existing.detectedMimeType,
      });

      const cloned = await repo.createLinkedAttachment(
        {
          uploadedById: params.actorUserId,
          assignmentVersionId:
            params.ownerType === 'ASSIGNMENT_VERSION' ? params.ownerId : null,
          submissionId: params.ownerType === 'SUBMISSION' ? params.ownerId : null,
          objectKey: clonedKey,
          fileName: existing.fileName,
          detectedMimeType: existing.detectedMimeType,
          sizeBytes: existing.sizeBytes,
          checksumSha256: existing.checksumSha256,
          status: 'VERIFIED',
        },
        tx,
      );
      createdAttachments.push(cloned);
      continue;
    }

    throw new AssessmentDomainError('ATTACHMENT_NOT_FOUND', {
      attachmentIds: 'ATTACHMENT_NOT_FOUND',
    });
  }

  return createdAttachments;
}

export async function downloadAssessmentAttachment(
  attachmentId: string,
  actorOverride?: UserDTO,
): Promise<DownloadedAssessmentAttachmentPayload> {
  const actor = actorOverride ?? (await requireAuthenticatedActor());
  const storage = getPrivateStorageProvider();

  // Check permanent Attachment table first
  const attachment = await repo.findAssessmentAttachmentWithAccessContext(attachmentId);
  if (attachment) {
    if (attachment.status !== 'VERIFIED') {
      throw new AssessmentDomainError('FORBIDDEN');
    }

    if (attachment.assignmentVersion) {
      const assignment = attachment.assignmentVersion.assignment;
      if (actor.roles.includes('tutor') && assignment.ownerTutorId === actor.id) {
        const buffer = await storage.readObject(attachment.objectKey);
        return {
          buffer,
          fileName: attachment.fileName,
          detectedMimeType: attachment.detectedMimeType,
          sizeBytes: buffer.byteLength,
        };
      }

      if (actor.roles.includes('student')) {
        await repo.activateDueScheduledAssignments({ assignmentId: assignment.id });
        const refreshedStatus =
          assignment.status === 'SCHEDULED' &&
          assignment.scheduledPublishAt &&
          assignment.scheduledPublishAt <= new Date()
            ? 'PUBLISHED'
            : assignment.status;

        const now = new Date();
        const isOpen = !assignment.openAt || assignment.openAt <= now;
        const enrollments = await repo.findActiveStudentEnrollmentsByUser(actor.id);
        const classEnrollment = enrollments.find((e) => e.classId === assignment.classId);

        const isTargeted = Boolean(
          classEnrollment &&
            (assignment.targetScope === 'CLASS' ||
              assignment.targets.some(
                (t) => t.studentProfileId === classEnrollment.studentProfileId,
              )),
        );

        if (
          isOpen &&
          canAssessment(actor, 'attachment:download', {
            ownerTutorId: assignment.ownerTutorId,
            assignmentStatus: refreshedStatus,
            hasActiveEnrollment: Boolean(classEnrollment),
            isTargetedStudent: isTargeted && refreshedStatus === 'PUBLISHED',
          })
        ) {
          const buffer = await storage.readObject(attachment.objectKey);
          return {
            buffer,
            fileName: attachment.fileName,
            detectedMimeType: attachment.detectedMimeType,
            sizeBytes: buffer.byteLength,
          };
        }
      }

      throw new AssessmentDomainError('FORBIDDEN');
    }

    if (attachment.submission) {
      const sub = attachment.submission;
      const isOwningTutor =
        actor.roles.includes('tutor') && sub.assignment.ownerTutorId === actor.id;

      const isActiveSubmittingStudent = Boolean(
        actor.roles.includes('student') &&
          sub.enrollment.status === 'ACTIVE' &&
          sub.enrollment.class.status === 'ACTIVE' &&
          sub.enrollment.studentProfile.status === 'ACTIVE' &&
          sub.enrollment.studentProfile.userId === actor.id,
      );

      if (isOwningTutor || isActiveSubmittingStudent) {
        const buffer = await storage.readObject(attachment.objectKey);
        return {
          buffer,
          fileName: attachment.fileName,
          detectedMimeType: attachment.detectedMimeType,
          sizeBytes: buffer.byteLength,
        };
      }

      throw new AssessmentDomainError('FORBIDDEN');
    }

    throw new AssessmentDomainError('FORBIDDEN');
  }

  // Fallback: unconsumed staging upload can only be downloaded by its own uploader
  const staging = await repo.findAssessmentUploadStagingById(attachmentId);
  if (!staging) {
    throw new AssessmentDomainError('ATTACHMENT_NOT_FOUND');
  }
  if (staging.uploadedById !== actor.id || staging.status !== 'VERIFIED') {
    throw new AssessmentDomainError('FORBIDDEN');
  }

  const buffer = await storage.readObject(staging.objectKey);
  return {
    buffer,
    fileName: staging.fileName,
    detectedMimeType: staging.detectedMimeType,
    sizeBytes: buffer.byteLength,
  };
}
