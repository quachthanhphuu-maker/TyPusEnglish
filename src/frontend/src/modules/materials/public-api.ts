import 'server-only';

import type { MaterialAttachmentBridgeDTO } from './contracts/material-contract';
import { MaterialDomainError } from './lib/errors';
import * as repo from './repositories/material-repository';
import { mapAudioMetadata, mapFlashcardSet } from './services/material-service';

/**
 * Server-only cross-module bridge for Wave 2 (Assessments — Task 04).
 * Verifies that every requested Material exists and is strictly owned by `tutorId`
 * (and any linked Attachment is VERIFIED), returning allowlisted snapshot DTOs.
 */
export async function verifyTutorOwnedMaterials(
  tutorId: string,
  materialIds: string[],
): Promise<MaterialAttachmentBridgeDTO[]> {
  const normalizedTutorId = typeof tutorId === 'string' ? tutorId.trim() : '';
  if (!normalizedTutorId) {
    throw new MaterialDomainError('FORBIDDEN');
  }

  if (!Array.isArray(materialIds)) {
    throw new MaterialDomainError('VALIDATION_ERROR', {
      materialIds: 'INVALID_MATERIAL_IDS',
    });
  }

  const orderedUniqueIds: string[] = [];
  const seen = new Set<string>();
  for (const rawId of materialIds) {
    const trimmed = typeof rawId === 'string' ? rawId.trim() : '';
    if (!trimmed) {
      throw new MaterialDomainError('VALIDATION_ERROR', {
        materialIds: 'INVALID_MATERIAL_IDS',
      });
    }
    if (!seen.has(trimmed)) {
      seen.add(trimmed);
      orderedUniqueIds.push(trimmed);
    }
  }

  if (orderedUniqueIds.length === 0) {
    return [];
  }

  const records = await repo.findMaterialsByIds(orderedUniqueIds);
  const byId = new Map(records.map((record) => [record.id, record]));

  const result: MaterialAttachmentBridgeDTO[] = [];
  for (const id of orderedUniqueIds) {
    const material = byId.get(id);
    if (!material) {
      throw new MaterialDomainError('NOT_FOUND', {
        materialIds: 'MATERIAL_NOT_FOUND',
      });
    }
    if (material.ownerTutorId !== normalizedTutorId) {
      throw new MaterialDomainError('FORBIDDEN', {
        materialIds: 'CROSS_TUTOR_MATERIAL_FORBIDDEN',
      });
    }
    if (material.attachment && material.attachment.status !== 'VERIFIED') {
      throw new MaterialDomainError('FILE_UNVERIFIED', {
        materialIds: 'ATTACHMENT_UNVERIFIED',
      });
    }

    result.push({
      id: material.id,
      ownerTutorId: material.ownerTutorId,
      title: material.title,
      description: material.description ?? null,
      materialType: material.materialType,
      mimeType: material.attachment?.detectedMimeType ?? material.mimeType ?? null,
      fileName: material.attachment?.fileName ?? material.fileName ?? null,
      fileSize: material.attachment?.sizeBytes ?? material.fileSize ?? null,
      attachmentId: material.attachment?.id ?? null,
      flashcardSet: mapFlashcardSet(material),
      audioMetadata: mapAudioMetadata(material),
    });
  }

  return result;
}
