import 'server-only';

import crypto from 'node:crypto';
import path from 'node:path';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db/prisma';
import type { UserDTO } from '@/modules/accounts/contracts/auth-contract';
import {
  FILE_UPLOAD_LIMITS,
  SPEAKING_AUDIO_ALLOWED_MIME_TYPES,
  TUTOR_MATERIAL_ALLOWED_MIME_TYPES,
  type AttachmentDTO,
} from '@/modules/files/contracts/file-contract';
import { verifyUploadedFile } from '@/modules/files/server/file-verifier';
import {
  getPrivateStorageProvider,
  sanitizeObjectKey,
} from '@/modules/files/server/storage-provider';
import { canNotification } from '../lib/authorization';
import {
  NotificationDomainError,
  toSafeNotificationDomainError,
} from '../lib/errors';
import { verifyLiveThreadAccess } from './chat-service';

const STAGING_TTL_MS = 24 * 60 * 60 * 1000;

export type ChatUploadPurpose = 'IMAGE' | 'FILE' | 'VOICE_NOTE';

export function toChatAttachmentDTO(row: {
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
    downloadUrl: `/api/v1/notifications/attachments/${row.id}/download`,
    createdAt: row.createdAt.toISOString(),
  };
}

function buildChatObjectKey(ownerUserId: string, fileName: string): string {
  const safeOwner =
    ownerUserId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64) || 'user';
  const baseName =
    path.posix
      .basename(fileName.replace(/\\/g, '/'))
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .replace(/^\.+/, '')
      .slice(0, 120) || 'chat-file';
  const uniqueId = crypto.randomUUID().replace(/-/g, '');
  return sanitizeObjectKey(
    `chat-attachments/${safeOwner}/${Date.now()}_${uniqueId}_${baseName}`,
  );
}

export async function uploadChatAttachment(
  actor: UserDTO,
  params: {
    purpose?: ChatUploadPurpose;
    fileBuffer: Buffer | Uint8Array;
    fileName?: string | null;
    declaredMimeType?: string | null;
  },
): Promise<AttachmentDTO> {
  if (!canNotification(actor, 'ATTACHMENT_UPLOAD')) {
    throw new NotificationDomainError('FORBIDDEN');
  }

  const purpose = params.purpose ?? 'FILE';
  const isVoice = purpose === 'VOICE_NOTE';
  const maxBytes = isVoice
    ? FILE_UPLOAD_LIMITS.SPEAKING_AUDIO_MAX_BYTES
    : actor.roles.includes('tutor')
      ? FILE_UPLOAD_LIMITS.TUTOR_MATERIAL_MAX_BYTES
      : FILE_UPLOAD_LIMITS.SUBMISSION_MAX_FILE_BYTES;
  const allowedMimeTypes = isVoice
    ? SPEAKING_AUDIO_ALLOWED_MIME_TYPES
    : TUTOR_MATERIAL_ALLOWED_MIME_TYPES;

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
    throw toSafeNotificationDomainError(error);
  }

  const storage = getPrivateStorageProvider();
  const objectKey = buildChatObjectKey(actor.id, verified.sanitizedFileName);

  await storage.putObject({
    objectKey,
    body: params.fileBuffer,
    contentType: verified.detectedMimeType,
  });

  try {
    const staging = await prisma.chatUploadStaging.create({
      data: {
        uploadedById: actor.id,
        purpose,
        objectKey,
        fileName: verified.sanitizedFileName,
        detectedMimeType: verified.detectedMimeType,
        sizeBytes: verified.sizeBytes,
        checksumSha256: verified.checksumSha256,
        status: 'VERIFIED',
        expiresAt: new Date(Date.now() + STAGING_TTL_MS),
      },
    });
    return toChatAttachmentDTO(staging);
  } catch (err) {
    await storage.deleteObject(objectKey).catch(() => {});
    throw toSafeNotificationDomainError(err);
  }
}

export async function bindStagedChatAttachmentTx(
  tx: Prisma.TransactionClient,
  params: {
    stagingId: string;
    uploadedById: string;
    chatMessageId: string;
  },
): Promise<void> {
  const staging = await tx.chatUploadStaging.findUnique({
    where: { id: params.stagingId },
  });

  if (!staging) {
    throw new NotificationDomainError('ATTACHMENT_NOT_FOUND');
  }
  if (staging.uploadedById !== params.uploadedById) {
    throw new NotificationDomainError('FORBIDDEN');
  }
  if (
    staging.status !== 'VERIFIED' ||
    staging.expiresAt.getTime() <= Date.now()
  ) {
    throw new NotificationDomainError('ATTACHMENT_NOT_FOUND');
  }

  await tx.chatUploadStaging.delete({
    where: { id: staging.id },
  });

  await tx.attachment.create({
    data: {
      id: staging.id,
      uploadedById: staging.uploadedById,
      chatMessageId: params.chatMessageId,
      objectKey: staging.objectKey,
      fileName: staging.fileName,
      detectedMimeType: staging.detectedMimeType,
      sizeBytes: staging.sizeBytes,
      checksumSha256: staging.checksumSha256,
      status: staging.status,
    },
  });
}

export async function downloadChatAttachment(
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
      chatMessage: {
        include: {
          thread: {
            include: {
              class: { select: { id: true, name: true, status: true } },
              participants: {
                include: {
                  user: { select: { id: true, name: true, username: true } },
                },
              },
            },
          },
        },
      },
    },
  });

  if (!attachment || !attachment.chatMessage) {
    throw new NotificationDomainError('ATTACHMENT_NOT_FOUND');
  }
  if (attachment.status !== 'VERIFIED' || attachment.chatMessage.isRevoked) {
    throw new NotificationDomainError('FORBIDDEN');
  }

  await verifyLiveThreadAccess(actor, attachment.chatMessage.thread);

  const storage = getPrivateStorageProvider();
  const buffer = await storage.readObject(attachment.objectKey);

  return {
    buffer,
    fileName: attachment.fileName,
    detectedMimeType: attachment.detectedMimeType,
    sizeBytes: buffer.byteLength,
  };
}
