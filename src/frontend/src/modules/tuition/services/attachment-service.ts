import 'server-only';

import crypto from 'node:crypto';
import path from 'node:path';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db/prisma';
import type { UserDTO } from '@/modules/accounts/contracts/auth-contract';
import {
  FILE_UPLOAD_LIMITS,
  SUBMISSION_ALLOWED_MIME_TYPES,
  type AttachmentDTO,
} from '@/modules/files/contracts/file-contract';
import { verifyUploadedFile } from '@/modules/files/server/file-verifier';
import {
  getPrivateStorageProvider,
  sanitizeObjectKey,
} from '@/modules/files/server/storage-provider';
import { verifyActiveParentAccessToEnrollment } from '@/modules/parents/public-api';
import { canTuition } from '../lib/authorization';
import { TuitionDomainError, toSafeTuitionDomainError } from '../lib/errors';

const STAGING_TTL_MS = 24 * 60 * 60 * 1000;

export function toTuitionAttachmentDTO(row: {
  id: string;
  fileName: string;
  detectedMimeType: string;
  sizeBytes: number;
  checksumSha256: string;
  status: AttachmentDTO['status'];
  createdAt: Date;
}): AttachmentDTO {
  return {
    id: row.id,
    fileName: row.fileName,
    detectedMimeType: row.detectedMimeType,
    sizeBytes: row.sizeBytes,
    checksumSha256: row.checksumSha256,
    status: row.status,
    downloadUrl: `/api/v1/tuition/attachments/${row.id}/download`,
    createdAt: row.createdAt.toISOString(),
  };
}

function buildTuitionProofObjectKey(ownerUserId: string, fileName: string): string {
  const safeOwner =
    ownerUserId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64) || 'user';
  const baseName =
    path.posix
      .basename(fileName.replace(/\\/g, '/'))
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .replace(/^\.+/, '')
      .slice(0, 120) || 'proof';
  const uniqueId = crypto.randomUUID().replace(/-/g, '');
  return sanitizeObjectKey(
    `tuition-proofs/${safeOwner}/${Date.now()}_${uniqueId}_${baseName}`,
  );
}

export async function uploadTuitionProofAttachment(
  actor: UserDTO,
  params: {
    fileBuffer: Buffer | Uint8Array;
    fileName?: string | null;
    declaredMimeType?: string | null;
  },
): Promise<AttachmentDTO> {
  if (!canTuition(actor, 'ATTACHMENT_UPLOAD')) {
    throw new TuitionDomainError('FORBIDDEN');
  }

  let verified;
  try {
    verified = verifyUploadedFile({
      buffer: params.fileBuffer,
      declaredMimeType: params.declaredMimeType,
      fileName: params.fileName,
      maxBytes: FILE_UPLOAD_LIMITS.SUBMISSION_MAX_FILE_BYTES, // 10 MB PDF/JPEG/PNG
      allowedMimeTypes: SUBMISSION_ALLOWED_MIME_TYPES,
    });
  } catch (error) {
    throw toSafeTuitionDomainError(error);
  }

  const storage = getPrivateStorageProvider();
  const objectKey = buildTuitionProofObjectKey(actor.id, verified.sanitizedFileName);

  await storage.putObject({
    objectKey,
    body: params.fileBuffer,
    contentType: verified.detectedMimeType,
  });

  try {
    const staging = await prisma.tuitionUploadStaging.create({
      data: {
        uploadedById: actor.id,
        objectKey,
        fileName: verified.sanitizedFileName,
        detectedMimeType: verified.detectedMimeType,
        sizeBytes: verified.sizeBytes,
        checksumSha256: verified.checksumSha256,
        status: 'VERIFIED',
        expiresAt: new Date(Date.now() + STAGING_TTL_MS),
      },
    });
    return toTuitionAttachmentDTO(staging);
  } catch (err) {
    await storage.deleteObject(objectKey).catch(() => {});
    throw toSafeTuitionDomainError(err);
  }
}

export async function bindStagedProofToPaymentTx(
  tx: Prisma.TransactionClient,
  params: {
    stagingOrAttachmentId: string;
    uploadedByUserId: string;
    tuitionPaymentId: string;
  },
): Promise<void> {
  const staging = await tx.tuitionUploadStaging.findUnique({
    where: { id: params.stagingOrAttachmentId },
  });

  if (!staging) {
    throw new TuitionDomainError('ATTACHMENT_NOT_FOUND');
  }
  if (staging.uploadedById !== params.uploadedByUserId) {
    throw new TuitionDomainError('FORBIDDEN');
  }
  if (
    staging.status !== 'VERIFIED' ||
    staging.expiresAt.getTime() <= Date.now()
  ) {
    throw new TuitionDomainError('ATTACHMENT_NOT_FOUND');
  }

  await tx.tuitionUploadStaging.delete({
    where: { id: staging.id },
  });

  await tx.attachment.create({
    data: {
      id: staging.id,
      uploadedById: staging.uploadedById,
      tuitionPaymentId: params.tuitionPaymentId,
      objectKey: staging.objectKey,
      fileName: staging.fileName,
      detectedMimeType: staging.detectedMimeType,
      sizeBytes: staging.sizeBytes,
      checksumSha256: staging.checksumSha256,
      status: staging.status,
    },
  });
}

export async function downloadTuitionProofAttachment(
  actor: UserDTO,
  attachmentId: string,
): Promise<{
  buffer: Buffer;
  fileName: string;
  detectedMimeType: string;
  sizeBytes: number;
}> {
  const attachment = await prisma.attachment.findUnique({
    where: { id: attachmentId },
    include: {
      tuitionPayment: {
        select: {
          id: true,
          ownerTutorId: true,
          enrollmentId: true,
        },
      },
    },
  });

  if (!attachment || !attachment.tuitionPayment) {
    throw new TuitionDomainError('ATTACHMENT_NOT_FOUND');
  }
  if (attachment.status !== 'VERIFIED') {
    throw new TuitionDomainError('FORBIDDEN');
  }

  let hasActiveParentLink = false;
  if (actor.roles.includes('parent')) {
    const activeLink = await verifyActiveParentAccessToEnrollment(
      actor.id,
      attachment.tuitionPayment.enrollmentId,
    );
    hasActiveParentLink = Boolean(activeLink);
  }

  // Note: If a parent's link was revoked, do NOT allow download even via uploadedById!
  const allowUploaderShortcut = actor.roles.includes('tutor');

  if (
    !canTuition(actor, 'ATTACHMENT_DOWNLOAD', {
      ownerTutorId: attachment.tuitionPayment.ownerTutorId,
      hasActiveParentLink,
      uploadedById: allowUploaderShortcut ? attachment.uploadedById : null,
    })
  ) {
    throw new TuitionDomainError('FORBIDDEN');
  }

  const storage = getPrivateStorageProvider();
  const buffer = await storage.readObject(attachment.objectKey);

  return {
    buffer,
    fileName: attachment.fileName,
    detectedMimeType: attachment.detectedMimeType,
    sizeBytes: buffer.byteLength,
  };
}
