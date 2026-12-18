import 'server-only';

import { prisma } from '@/lib/db/prisma';
import type { UserDTO } from '@/modules/accounts/contracts/auth-contract';
import {
  FILE_UPLOAD_LIMITS,
  TUTOR_MATERIAL_ALLOWED_MIME_TYPES,
  type AttachmentDTO,
} from '@/modules/files/contracts/file-contract';
import { verifyUploadedFile } from '@/modules/files/server/file-verifier';
import {
  buildPrivateObjectKey,
  getPrivateStorageProvider,
} from '@/modules/files/server/storage-provider';
import { getActiveParentLinksForParentUser } from '@/modules/parents/public-api';
import type {
  AudioMetadataDTO,
  CreateFolderInput,
  CreateMaterialInput,
  FlashcardSetDTO,
  ListMaterialsFilter,
  MaterialDetailDTO,
  MaterialFolderDTO,
  MaterialShareDTO,
  MaterialSummaryDTO,
  MaterialViewLogDTO,
  ShareMaterialInput,
  StudentMaterialDetailDTO,
  UpdateFolderInput,
  UpdateMaterialInput,
} from '../contracts/material-contract';
import { canMaterial } from '../lib/authorization';
import { MaterialDomainError } from '../lib/errors';
import * as repo from '../repositories/material-repository';
import {
  CreateFolderSchema,
  CreateMaterialSchema,
  parseOrThrow,
  ShareMaterialSchema,
  UpdateFolderSchema,
  UpdateMaterialSchema,
} from '../validators/material-validators';
import {
  requireAuthenticatedActor,
  requireStudentActor,
  requireTutorActor,
} from './actor-context';

// ================= HELPERS & MAPPERS =================

export function mapFlashcardSet(m: any): FlashcardSetDTO | null {
  if (!m.flashcardSet) return null;
  return {
    id: m.flashcardSet.id,
    materialId: m.id,
    title: m.flashcardSet.title,
    description: m.flashcardSet.description ?? null,
    cards: (m.flashcardSet.cards ?? []).map((c: any) => ({
      id: c.id,
      term: c.term,
      definition: c.definition,
      phonetic: c.phonetic ?? null,
      example: c.example ?? null,
      audioUrl: c.audioUrl ?? null,
      orderIndex: c.orderIndex,
    })),
  };
}

export function mapAudioMetadata(m: any): AudioMetadataDTO | null {
  if (!m.metadata || typeof m.metadata !== 'object') return null;
  const meta = m.metadata as Record<string, any>;
  if (meta.durationSeconds !== undefined || meta.transcripts || meta.loopPoints !== undefined) {
    return {
      durationSeconds: meta.durationSeconds,
      transcripts: meta.transcripts,
      loopPoints: meta.loopPoints ?? null,
    };
  }
  return null;
}

function toAttachmentDTO(materialId: string, att: any): AttachmentDTO {
  return {
    id: att.id,
    fileName: att.fileName,
    detectedMimeType: att.detectedMimeType,
    sizeBytes: att.sizeBytes,
    checksumSha256: att.checksumSha256,
    status: att.status,
    downloadUrl: `/api/v1/materials/${materialId}/download`,
    createdAt: att.createdAt instanceof Date ? att.createdAt.toISOString() : String(att.createdAt),
  };
}

function toMaterialSummaryDTO(m: any): MaterialSummaryDTO {
  const hasFile = Boolean(m.attachment || m.fileUrl);
  const downloadUrl = hasFile ? `/api/v1/materials/${m.id}/download` : null;
  const previewUrl = hasFile ? `/api/v1/materials/${m.id}/download?disposition=inline` : null;

  return {
    id: m.id,
    title: m.title,
    description: m.description ?? null,
    materialType: m.materialType,
    subjectCode: m.subjectCode,
    gradeLevel: m.gradeLevel,
    proficiencyLevel: m.proficiencyLevel,
    tags: m.tags ?? [],
    attachmentId: m.attachment?.id ?? null,
    fileUrl: m.fileUrl ?? downloadUrl,
    downloadUrl,
    previewUrl,
    fileName: m.attachment?.fileName ?? m.fileName ?? null,
    fileSize: m.attachment?.sizeBytes ?? m.fileSize ?? null,
    mimeType: m.attachment?.detectedMimeType ?? m.mimeType ?? null,
    isFavorite: Boolean(m.isFavorite),
    folderId: m.folderId ?? null,
    folderName: m.folder?.name ?? null,
    shareCount: m._count?.shares ?? 0,
    viewCount: m.viewCount ?? m._count?.viewLogs ?? 0,
    createdAt: m.createdAt instanceof Date ? m.createdAt.toISOString() : String(m.createdAt),
    updatedAt: m.updatedAt instanceof Date ? m.updatedAt.toISOString() : String(m.updatedAt),
  };
}

function toStudentMaterialSummaryDTO(m: any): MaterialSummaryDTO {
  const hasFile = Boolean(m.attachment || m.fileUrl);
  const downloadUrl = hasFile ? `/api/v1/materials/${m.id}/download` : null;
  const previewUrl = hasFile ? `/api/v1/materials/${m.id}/download?disposition=inline` : null;

  return {
    id: m.id,
    title: m.title,
    description: m.description ?? null,
    materialType: m.materialType,
    subjectCode: m.subjectCode,
    gradeLevel: m.gradeLevel,
    proficiencyLevel: m.proficiencyLevel,
    tags: m.tags ?? [],
    attachmentId: null,
    fileUrl: downloadUrl,
    downloadUrl,
    previewUrl,
    fileName: m.attachment?.fileName ?? m.fileName ?? null,
    fileSize: m.attachment?.sizeBytes ?? m.fileSize ?? null,
    mimeType: m.attachment?.detectedMimeType ?? m.mimeType ?? null,
    isFavorite: false,
    folderId: null,
    folderName: null,
    shareCount: 0,
    viewCount: 0,
    createdAt: m.createdAt instanceof Date ? m.createdAt.toISOString() : String(m.createdAt),
    updatedAt: m.updatedAt instanceof Date ? m.updatedAt.toISOString() : String(m.updatedAt),
  };
}

function toMaterialDetailDTO(m: any): MaterialDetailDTO {
  const summary = toMaterialSummaryDTO(m);
  const shares: MaterialShareDTO[] = (m.shares ?? []).map((s: any) => ({
    id: s.id,
    materialId: s.materialId,
    targetType: s.targetType,
    targetId: s.targetClassId ?? s.targetStudentProfileId ?? '',
    targetName: s.targetClass?.name ?? s.targetStudentProfile?.fullName ?? 'Unknown',
    sharedAt: s.sharedAt instanceof Date ? s.sharedAt.toISOString() : String(s.sharedAt),
    revokedAt: s.revokedAt
      ? s.revokedAt instanceof Date
        ? s.revokedAt.toISOString()
        : String(s.revokedAt)
      : null,
  }));

  const viewLogs: MaterialViewLogDTO[] = (m.viewLogs ?? []).map((v: any) => ({
    id: v.id,
    materialId: v.materialId,
    viewerUserId: v.viewerUserId,
    viewerName: v.viewerUser?.name ?? v.viewerUser?.email ?? 'Student',
    studentProfileId: v.studentProfileId ?? null,
    viewedAt: v.viewedAt instanceof Date ? v.viewedAt.toISOString() : String(v.viewedAt),
  }));

  return {
    ...summary,
    shares,
    viewLogs,
    flashcardSet: mapFlashcardSet(m),
    audioMetadata: mapAudioMetadata(m),
    attachment: m.attachment ? toAttachmentDTO(m.id, m.attachment) : null,
  };
}

export function toStudentMaterialDetailDTO(m: any): StudentMaterialDetailDTO {
  const hasFile = Boolean(m.attachment || m.fileUrl);
  const downloadUrl = hasFile ? `/api/v1/materials/${m.id}/download` : null;
  const previewUrl = hasFile ? `/api/v1/materials/${m.id}/download?disposition=inline` : null;

  return {
    id: m.id,
    title: m.title,
    description: m.description ?? null,
    materialType: m.materialType,
    subjectCode: m.subjectCode,
    gradeLevel: m.gradeLevel,
    proficiencyLevel: m.proficiencyLevel,
    tags: m.tags ?? [],
    fileName: m.attachment?.fileName ?? m.fileName ?? null,
    fileSize: m.attachment?.sizeBytes ?? m.fileSize ?? null,
    mimeType: m.attachment?.detectedMimeType ?? m.mimeType ?? null,
    downloadUrl,
    previewUrl,
    flashcardSet: mapFlashcardSet(m),
    audioMetadata: mapAudioMetadata(m),
    createdAt: m.createdAt instanceof Date ? m.createdAt.toISOString() : String(m.createdAt),
    updatedAt: m.updatedAt instanceof Date ? m.updatedAt.toISOString() : String(m.updatedAt),
  };
}

// ================= MATERIAL SERVICES =================

export async function listTutorMaterials(
  filters?: ListMaterialsFilter,
  actorOverride?: UserDTO,
): Promise<{ items: MaterialSummaryDTO[]; totalCount: number }> {
  const actor = actorOverride ?? (await requireTutorActor());
  if (!canMaterial(actor, 'material:list:tutor')) {
    throw new MaterialDomainError('FORBIDDEN');
  }

  const { items, totalCount } = await repo.findMaterialsByTutor(actor.id, filters);
  return {
    items: items.map(toMaterialSummaryDTO),
    totalCount,
  };
}

export async function getTutorMaterialDetail(
  materialId: string,
  actorOverride?: UserDTO,
): Promise<MaterialDetailDTO | null> {
  const actor = actorOverride ?? (await requireTutorActor());
  const material = await repo.findMaterialById(materialId, actor.id);
  if (!material) {
    return null;
  }

  if (!canMaterial(actor, 'material:read:tutor', { ownerTutorId: material.ownerTutorId })) {
    throw new MaterialDomainError('FORBIDDEN');
  }

  return toMaterialDetailDTO(material);
}

export async function createMaterial(
  input: CreateMaterialInput,
  actorOverride?: UserDTO,
): Promise<MaterialSummaryDTO> {
  const actor = actorOverride ?? (await requireTutorActor());
  if (!canMaterial(actor, 'material:create')) {
    throw new MaterialDomainError('FORBIDDEN');
  }

  const validated = parseOrThrow(CreateMaterialSchema, input);

  if (validated.folderId) {
    const folder = await repo.findFolderById(validated.folderId, actor.id);
    if (!folder) {
      throw new MaterialDomainError('FOLDER_NOT_FOUND', { folderId: 'FOLDER_NOT_FOUND' });
    }
  }

  if (validated.attachmentId) {
    const att = await repo.findAttachmentById(validated.attachmentId);
    if (!att || att.uploadedById !== actor.id) {
      throw new MaterialDomainError('ATTACHMENT_NOT_FOUND', {
        attachmentId: 'ATTACHMENT_NOT_FOUND',
      });
    }
  }

  const created = await repo.createMaterial(actor.id, validated as CreateMaterialInput);
  return toMaterialSummaryDTO(created);
}

export interface UploadTutorMaterialParams {
  fileBuffer: Buffer | Uint8Array;
  fileName?: string | null;
  declaredMimeType?: string | null;
  metadataInput: CreateMaterialInput;
}

export async function uploadTutorMaterial(
  params: UploadTutorMaterialParams,
  actorOverride?: UserDTO,
): Promise<MaterialSummaryDTO> {
  const actor = actorOverride ?? (await requireTutorActor());
  if (!canMaterial(actor, 'material:create')) {
    throw new MaterialDomainError('FORBIDDEN');
  }

  const validated = parseOrThrow(CreateMaterialSchema, params.metadataInput);

  if (validated.folderId) {
    const folder = await repo.findFolderById(validated.folderId, actor.id);
    if (!folder) {
      throw new MaterialDomainError('FOLDER_NOT_FOUND', { folderId: 'FOLDER_NOT_FOUND' });
    }
  }

  const verified = verifyUploadedFile({
    buffer: params.fileBuffer,
    declaredMimeType: params.declaredMimeType,
    fileName: params.fileName,
    maxBytes: FILE_UPLOAD_LIMITS.TUTOR_MATERIAL_MAX_BYTES,
    allowedMimeTypes: TUTOR_MATERIAL_ALLOWED_MIME_TYPES,
  });

  const dailyWindowStart = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const usage = await repo.getUserUploadUsageBytes(actor.id, dailyWindowStart);
  if (
    usage.dailyBytes + verified.sizeBytes > FILE_UPLOAD_LIMITS.USER_DAILY_UPLOAD_QUOTA_BYTES ||
    usage.totalBytes + verified.sizeBytes > FILE_UPLOAD_LIMITS.USER_TOTAL_STORAGE_QUOTA_BYTES
  ) {
    throw new MaterialDomainError('STORAGE_QUOTA_EXCEEDED');
  }

  const storage = getPrivateStorageProvider();
  const objectKey = buildPrivateObjectKey('materials', actor.id, verified.sanitizedFileName);

  await storage.putObject({
    objectKey,
    body: params.fileBuffer,
    contentType: verified.detectedMimeType,
  });

  try {
    const created = await repo.createMaterialWithAttachment(
      actor.id,
      validated as CreateMaterialInput,
      {
        objectKey,
        fileName: verified.sanitizedFileName,
        detectedMimeType: verified.detectedMimeType,
        sizeBytes: verified.sizeBytes,
        checksumSha256: verified.checksumSha256,
        status: 'VERIFIED',
      },
    );
    return toMaterialSummaryDTO(created);
  } catch (error) {
    await storage.deleteObject(objectKey).catch(() => undefined);
    throw error;
  }
}

export interface DownloadedMaterialPayload {
  buffer: Buffer;
  fileName: string;
  detectedMimeType: string;
  sizeBytes: number;
}

export async function downloadMaterialAttachment(
  materialId: string,
  actorOverride?: UserDTO,
): Promise<DownloadedMaterialPayload> {
  const actor = actorOverride ?? (await requireAuthenticatedActor());
  const material = await repo.findMaterialById(materialId);
  if (!material) {
    throw new MaterialDomainError('FORBIDDEN');
  }

  let hasActiveShare =
    material.ownerTutorId === actor.id
      ? false
      : await repo.checkUserHasMaterialAccess(actor.id, materialId);

  if (!hasActiveShare && actor.roles.includes('parent')) {
    const activeLinks = await getActiveParentLinksForParentUser(actor.id);
    if (activeLinks.length > 0) {
      const classIds = Array.from(new Set(activeLinks.map((l) => l.classId)));
      const profileIds = Array.from(new Set(activeLinks.map((l) => l.studentProfileId)));
      const parentShare = await prisma.materialShare.findFirst({
        where: {
          materialId,
          revokedAt: null,
          OR: [
            { targetClassId: { in: classIds } },
            { targetStudentProfileId: { in: profileIds } },
          ],
        },
        select: { id: true },
      });
      hasActiveShare = Boolean(parentShare);
    }
  }

  if (
    !canMaterial(actor, 'material:download', {
      ownerTutorId: material.ownerTutorId,
      hasActiveShare,
    })
  ) {
    throw new MaterialDomainError('FORBIDDEN');
  }

  if (!material.attachment) {
    throw new MaterialDomainError('ATTACHMENT_NOT_FOUND');
  }

  if (material.attachment.status !== 'VERIFIED') {
    throw new MaterialDomainError('FILE_UNVERIFIED');
  }

  const storage = getPrivateStorageProvider();
  const buffer = await storage.readObject(material.attachment.objectKey);

  return {
    buffer,
    fileName: material.attachment.fileName,
    detectedMimeType: material.attachment.detectedMimeType,
    sizeBytes: buffer.byteLength,
  };
}

export async function updateMaterial(
  materialId: string,
  input: UpdateMaterialInput,
  actorOverride?: UserDTO,
): Promise<MaterialSummaryDTO> {
  const actor = actorOverride ?? (await requireTutorActor());
  const existing = await repo.findMaterialById(materialId, actor.id);
  if (!existing) {
    throw new MaterialDomainError('NOT_FOUND');
  }

  if (!canMaterial(actor, 'material:update', { ownerTutorId: existing.ownerTutorId })) {
    throw new MaterialDomainError('FORBIDDEN');
  }

  const validated = parseOrThrow(UpdateMaterialSchema, input);

  if (validated.folderId) {
    const folder = await repo.findFolderById(validated.folderId, actor.id);
    if (!folder) {
      throw new MaterialDomainError('FOLDER_NOT_FOUND', { folderId: 'FOLDER_NOT_FOUND' });
    }
  }

  if (validated.attachmentId) {
    const att = await repo.findAttachmentById(validated.attachmentId);
    if (!att || att.uploadedById !== actor.id || (att.materialId && att.materialId !== materialId)) {
      throw new MaterialDomainError('ATTACHMENT_NOT_FOUND', {
        attachmentId: 'ATTACHMENT_NOT_FOUND',
      });
    }
  }

  const updated = await repo.updateMaterial(materialId, actor.id, validated as UpdateMaterialInput);
  return toMaterialSummaryDTO(updated);
}

export async function deleteMaterial(
  materialId: string,
  actorOverride?: UserDTO,
): Promise<{ id: string }> {
  const actor = actorOverride ?? (await requireTutorActor());
  const existing = await repo.findMaterialById(materialId, actor.id);
  if (!existing) {
    throw new MaterialDomainError('NOT_FOUND');
  }

  if (!canMaterial(actor, 'material:delete', { ownerTutorId: existing.ownerTutorId })) {
    throw new MaterialDomainError('FORBIDDEN');
  }

  const objectKeyToDelete = existing.attachment?.objectKey ?? null;
  await repo.deleteMaterial(materialId, actor.id);

  if (objectKeyToDelete) {
    await getPrivateStorageProvider()
      .deleteObject(objectKeyToDelete)
      .catch(() => undefined);
  }

  return { id: materialId };
}

export async function duplicateMaterial(
  materialId: string,
  actorOverride?: UserDTO,
): Promise<MaterialSummaryDTO> {
  const actor = actorOverride ?? (await requireTutorActor());
  const existing = await repo.findMaterialById(materialId, actor.id);
  if (!existing) {
    throw new MaterialDomainError('NOT_FOUND');
  }

  if (!canMaterial(actor, 'material:duplicate', { ownerTutorId: existing.ownerTutorId })) {
    throw new MaterialDomainError('FORBIDDEN');
  }

  const copyTitle = `${existing.title} (Copy)`;
  let duplicated = await repo.createMaterial(actor.id, {
    title: copyTitle,
    description: existing.description,
    materialType: existing.materialType,
    subjectCode: existing.subjectCode,
    gradeLevel: existing.gradeLevel,
    proficiencyLevel: existing.proficiencyLevel,
    tags: existing.tags,
    fileUrl: existing.attachment ? null : existing.fileUrl,
    fileName: existing.fileName,
    fileSize: existing.fileSize,
    mimeType: existing.mimeType,
    folderId: existing.folderId,
    isFavorite: false,
    metadata: existing.metadata as Record<string, unknown> | null,
  });

  if (existing.attachment && existing.attachment.status === 'VERIFIED') {
    try {
      const storage = getPrivateStorageProvider();
      const sourceBuffer = await storage.readObject(existing.attachment.objectKey);
      const copyObjectKey = buildPrivateObjectKey(
        'materials',
        actor.id,
        existing.attachment.fileName,
      );
      await storage.putObject({
        objectKey: copyObjectKey,
        body: sourceBuffer,
        contentType: existing.attachment.detectedMimeType,
      });
      const copiedAttachment = await repo.createAttachmentForMaterial({
        uploadedById: actor.id,
        materialId: duplicated.id,
        objectKey: copyObjectKey,
        fileName: existing.attachment.fileName,
        detectedMimeType: existing.attachment.detectedMimeType,
        sizeBytes: existing.attachment.sizeBytes,
        checksumSha256: existing.attachment.checksumSha256,
        status: 'VERIFIED',
      });
      duplicated = {
        ...duplicated,
        fileUrl: `/api/v1/materials/${duplicated.id}/download`,
        attachment: copiedAttachment,
      };
    } catch {
      // Metadata copy still succeeds even if storage payload is absent in mock environments
    }
  }

  // Duplicate flashcard set if attached
  if (existing.flashcardSet) {
    await repo.createFlashcardSet(actor.id, {
      materialId: duplicated.id,
      title: `${existing.flashcardSet.title} (Copy)`,
      description: existing.flashcardSet.description,
      cards: existing.flashcardSet.cards.map((c) => ({
        term: c.term,
        definition: c.definition,
        phonetic: c.phonetic,
        example: c.example,
        audioUrl: c.audioUrl,
        orderIndex: c.orderIndex,
      })),
    });
  }

  return toMaterialSummaryDTO(duplicated);
}

export async function toggleMaterialFavorite(
  materialId: string,
  actorOverride?: UserDTO,
): Promise<{ id: string; isFavorite: boolean }> {
  const actor = actorOverride ?? (await requireTutorActor());
  const existing = await repo.findMaterialById(materialId, actor.id);
  if (!existing) {
    throw new MaterialDomainError('NOT_FOUND');
  }

  if (!canMaterial(actor, 'material:star', { ownerTutorId: existing.ownerTutorId })) {
    throw new MaterialDomainError('FORBIDDEN');
  }

  const result = await repo.toggleMaterialFavorite(materialId, actor.id);
  if (!result) {
    throw new MaterialDomainError('NOT_FOUND');
  }

  return result;
}

// ================= FOLDER SERVICES =================

export async function listMaterialFolders(
  actorOverride?: UserDTO,
): Promise<MaterialFolderDTO[]> {
  const actor = actorOverride ?? (await requireTutorActor());
  if (!canMaterial(actor, 'folder:list')) {
    throw new MaterialDomainError('FORBIDDEN');
  }

  const allFolders = await repo.findFoldersByTutor(actor.id);

  const folderMap = new Map<string, MaterialFolderDTO>();
  for (const f of allFolders) {
    folderMap.set(f.id, {
      id: f.id,
      name: f.name,
      parentId: f.parentId,
      materialCount: f._count?.materials ?? 0,
      subfolders: [],
      createdAt: f.createdAt.toISOString(),
      updatedAt: f.updatedAt.toISOString(),
    });
  }

  const rootFolders: MaterialFolderDTO[] = [];
  for (const f of allFolders) {
    const dto = folderMap.get(f.id)!;
    if (f.parentId && folderMap.has(f.parentId)) {
      folderMap.get(f.parentId)!.subfolders!.push(dto);
    } else {
      rootFolders.push(dto);
    }
  }

  return rootFolders;
}

export async function createFolder(
  input: CreateFolderInput,
  actorOverride?: UserDTO,
): Promise<MaterialFolderDTO> {
  const actor = actorOverride ?? (await requireTutorActor());
  if (!canMaterial(actor, 'folder:create')) {
    throw new MaterialDomainError('FORBIDDEN');
  }

  const validated = parseOrThrow(CreateFolderSchema, input);

  if (validated.parentId) {
    const parent = await repo.findFolderById(validated.parentId, actor.id);
    if (!parent) {
      throw new MaterialDomainError('FOLDER_NOT_FOUND', { parentId: 'FOLDER_NOT_FOUND' });
    }
  }

  const created = await repo.createFolder(actor.id, validated);
  return {
    id: created.id,
    name: created.name,
    parentId: created.parentId,
    materialCount: created._count?.materials ?? 0,
    subfolders: [],
    createdAt: created.createdAt.toISOString(),
    updatedAt: created.updatedAt.toISOString(),
  };
}

export async function updateFolder(
  folderId: string,
  input: UpdateFolderInput,
  actorOverride?: UserDTO,
): Promise<MaterialFolderDTO> {
  const actor = actorOverride ?? (await requireTutorActor());
  const existing = await repo.findFolderById(folderId, actor.id);
  if (!existing) {
    throw new MaterialDomainError('FOLDER_NOT_FOUND');
  }

  if (!canMaterial(actor, 'folder:update', { ownerTutorId: existing.ownerTutorId })) {
    throw new MaterialDomainError('FORBIDDEN');
  }

  const validated = parseOrThrow(UpdateFolderSchema, input);

  if (validated.parentId) {
    if (validated.parentId === folderId) {
      throw new MaterialDomainError('VALIDATION_ERROR', { parentId: 'CANNOT_BE_OWN_PARENT' });
    }
    const parent = await repo.findFolderById(validated.parentId, actor.id);
    if (!parent) {
      throw new MaterialDomainError('FOLDER_NOT_FOUND', { parentId: 'FOLDER_NOT_FOUND' });
    }
  }

  const updated = await repo.updateFolder(folderId, actor.id, validated);
  return {
    id: updated.id,
    name: updated.name,
    parentId: updated.parentId,
    materialCount: updated._count?.materials ?? 0,
    subfolders: [],
    createdAt: updated.createdAt.toISOString(),
    updatedAt: updated.updatedAt.toISOString(),
  };
}

export async function deleteFolder(
  folderId: string,
  actorOverride?: UserDTO,
): Promise<{ id: string }> {
  const actor = actorOverride ?? (await requireTutorActor());
  const existing = await repo.findFolderById(folderId, actor.id);
  if (!existing) {
    throw new MaterialDomainError('FOLDER_NOT_FOUND');
  }

  if (!canMaterial(actor, 'folder:delete', { ownerTutorId: existing.ownerTutorId })) {
    throw new MaterialDomainError('FORBIDDEN');
  }

  await repo.deleteFolder(folderId, actor.id);
  return { id: folderId };
}

// ================= SHARING SERVICES =================

export async function shareMaterial(
  input: ShareMaterialInput,
  actorOverride?: UserDTO,
): Promise<MaterialShareDTO> {
  const actor = actorOverride ?? (await requireTutorActor());
  const validated = parseOrThrow(ShareMaterialSchema, input);

  const material = await repo.findMaterialById(validated.materialId, actor.id);
  if (!material) {
    throw new MaterialDomainError('NOT_FOUND');
  }

  if (!canMaterial(actor, 'material:share', { ownerTutorId: material.ownerTutorId })) {
    throw new MaterialDomainError('FORBIDDEN');
  }

  if (validated.targetType === 'CLASS') {
    const classRecord = await prisma.class.findFirst({
      where: { id: validated.targetId, ownerTutorId: actor.id },
    });
    if (!classRecord || ('status' in classRecord && (classRecord as any).status === 'ARCHIVED')) {
      throw new MaterialDomainError('VALIDATION_ERROR', { targetId: 'CLASS_NOT_FOUND' });
    }
  } else {
    const profileRecord = await prisma.studentProfile.findFirst({
      where: { id: validated.targetId, ownerTutorId: actor.id },
    });
    if (
      !profileRecord ||
      ('status' in profileRecord && (profileRecord as any).status === 'ARCHIVED')
    ) {
      throw new MaterialDomainError('VALIDATION_ERROR', {
        targetId: 'STUDENT_PROFILE_NOT_FOUND',
      });
    }
  }

  const existingShare = await repo.findActiveShare(
    validated.materialId,
    validated.targetType,
    validated.targetId,
  );
  if (existingShare) {
    throw new MaterialDomainError('ALREADY_SHARED');
  }

  const share = await repo.createMaterialShare({
    materialId: validated.materialId,
    ownerTutorId: actor.id,
    targetType: validated.targetType,
    targetClassId: validated.targetType === 'CLASS' ? validated.targetId : null,
    targetStudentProfileId: validated.targetType === 'STUDENT' ? validated.targetId : null,
    createdById: actor.id,
  });

  return {
    id: share.id,
    materialId: share.materialId,
    targetType: share.targetType,
    targetId: validated.targetId,
    targetName: share.targetClass?.name ?? share.targetStudentProfile?.fullName ?? 'Unknown',
    sharedAt: share.sharedAt.toISOString(),
    revokedAt: null,
  };
}

export async function revokeMaterialShare(
  shareId: string,
  actorOverride?: UserDTO,
): Promise<{ id: string }> {
  const actor = actorOverride ?? (await requireTutorActor());
  const share = await repo.findShareById(shareId);
  if (!share || !share.material) {
    throw new MaterialDomainError('SHARE_NOT_FOUND');
  }

  if (!canMaterial(actor, 'material:revoke_share', { ownerTutorId: share.material.ownerTutorId })) {
    throw new MaterialDomainError('FORBIDDEN');
  }

  await repo.revokeMaterialShare(shareId, actor.id);
  return { id: shareId };
}

// ================= VIEW LOGGING SERVICES =================

export async function logMaterialView(
  materialId: string,
  actorOverride?: UserDTO,
): Promise<{ logged: boolean }> {
  const actor = actorOverride ?? (await requireAuthenticatedActor());
  const material = await repo.findMaterialById(materialId);
  if (!material) {
    throw new MaterialDomainError('FORBIDDEN');
  }

  let hasActiveShare =
    material.ownerTutorId === actor.id
      ? false
      : await repo.checkUserHasMaterialAccess(actor.id, materialId);

  if (!hasActiveShare && actor.roles.includes('parent')) {
    const activeLinks = await getActiveParentLinksForParentUser(actor.id);
    if (activeLinks.length > 0) {
      const classIds = Array.from(new Set(activeLinks.map((l) => l.classId)));
      const profileIds = Array.from(new Set(activeLinks.map((l) => l.studentProfileId)));
      const parentShare = await prisma.materialShare.findFirst({
        where: {
          materialId,
          revokedAt: null,
          OR: [
            { targetClassId: { in: classIds } },
            { targetStudentProfileId: { in: profileIds } },
          ],
        },
        select: { id: true },
      });
      hasActiveShare = Boolean(parentShare);
    }
  }

  if (
    !canMaterial(actor, 'material:view_log', {
      ownerTutorId: material.ownerTutorId,
      hasActiveShare,
    })
  ) {
    throw new MaterialDomainError('FORBIDDEN');
  }

  const profile = await prisma.studentProfile.findFirst({
    where: { userId: actor.id, ownerTutorId: material.ownerTutorId },
    select: { id: true },
  });

  await Promise.all([
    repo.createViewLog({
      materialId,
      viewerUserId: actor.id,
      studentProfileId: profile?.id ?? null,
    }),
    repo.incrementMaterialViewCount(materialId),
  ]);

  return { logged: true };
}

// ================= STUDENT SERVICES (03-017 PARENT BLOCKED) =================

export async function listStudentSharedMaterials(
  filters?: { classId?: string; search?: string },
  actorOverride?: UserDTO,
): Promise<MaterialSummaryDTO[]> {
  const actor = actorOverride ?? (await requireStudentActor());
  if (!canMaterial(actor, 'material:list:student')) {
    throw new MaterialDomainError('FORBIDDEN');
  }

  const materials = await repo.findSharedMaterialsForStudent(actor.id, filters);
  return materials.map(toStudentMaterialSummaryDTO);
}

export async function getStudentMaterialDetail(
  materialId: string,
  actorOverride?: UserDTO,
): Promise<StudentMaterialDetailDTO | null> {
  const actor = actorOverride ?? (await requireStudentActor());
  if (!canMaterial(actor, 'material:list:student')) {
    throw new MaterialDomainError('FORBIDDEN');
  }

  const hasActiveShare = await repo.checkUserHasMaterialAccess(actor.id, materialId);
  const material = await repo.findMaterialById(materialId);
  if (!material) {
    throw new MaterialDomainError('FORBIDDEN');
  }

  if (
    !canMaterial(actor, 'material:read:student', {
      ownerTutorId: material.ownerTutorId,
      hasActiveShare,
    })
  ) {
    throw new MaterialDomainError('FORBIDDEN');
  }

  return toStudentMaterialDetailDTO(material);
}
