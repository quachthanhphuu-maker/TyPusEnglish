import 'server-only';

import { prisma } from '@/lib/db/prisma';
import type { Prisma } from '@prisma/client';
import type { AttachmentScanStatus } from '@/modules/files/contracts/file-contract';
import type {
  CreateFlashcardSetInput,
  CreateFolderInput,
  CreateLessonPlanInput,
  CreateMaterialInput,
  ListMaterialsFilter,
  MaterialShareTargetType,
  ProficiencyLevel,
  SubjectCode,
  UpdateFolderInput,
  UpdateLessonPlanInput,
  UpdateMaterialInput,
} from '../contracts/material-contract';

// ================= FOLDER OPERATIONS =================

export async function findFoldersByTutor(ownerTutorId: string) {
  return prisma.materialFolder.findMany({
    where: { ownerTutorId },
    orderBy: [{ orderIndex: 'asc' }, { createdAt: 'asc' }],
    include: {
      _count: {
        select: { materials: true },
      },
    },
  });
}

export async function findFolderById(folderId: string, ownerTutorId?: string) {
  return prisma.materialFolder.findFirst({
    where: {
      id: folderId,
      ...(ownerTutorId ? { ownerTutorId } : {}),
    },
    include: {
      _count: {
        select: { materials: true },
      },
    },
  });
}

export async function createFolder(
  ownerTutorId: string,
  input: CreateFolderInput,
) {
  return prisma.materialFolder.create({
    data: {
      ownerTutorId,
      name: input.name,
      parentId: input.parentId ?? null,
    },
    include: {
      _count: {
        select: { materials: true },
      },
    },
  });
}

export async function updateFolder(
  folderId: string,
  ownerTutorId: string,
  input: UpdateFolderInput,
) {
  return prisma.materialFolder.update({
    where: {
      id: folderId,
      ownerTutorId,
    },
    data: {
      name: input.name,
      ...(input.parentId !== undefined ? { parentId: input.parentId } : {}),
    },
    include: {
      _count: {
        select: { materials: true },
      },
    },
  });
}

export async function deleteFolder(folderId: string, ownerTutorId: string) {
  return prisma.materialFolder.delete({
    where: {
      id: folderId,
      ownerTutorId,
    },
  });
}

// ================= MATERIAL & ATTACHMENT OPERATIONS =================

function buildMaterialWhereClause(
  ownerTutorId: string,
  filters?: ListMaterialsFilter,
): Prisma.MaterialWhereInput {
  const where: Prisma.MaterialWhereInput = {
    ownerTutorId,
  };

  if (filters?.folderId !== undefined) {
    where.folderId = filters.folderId;
  }

  if (filters?.materialType && filters.materialType !== 'ALL') {
    where.materialType = filters.materialType as Prisma.EnumMaterialTypeFilter['equals'];
  }

  if (filters?.subjectCode && filters.subjectCode !== 'ALL') {
    where.subjectCode = filters.subjectCode as Prisma.EnumSubjectCodeFilter['equals'];
  }

  if (filters?.proficiencyLevel && filters.proficiencyLevel !== 'ALL') {
    where.proficiencyLevel = filters.proficiencyLevel as Prisma.EnumProficiencyLevelFilter['equals'];
  }

  if (filters?.gradeLevel && filters.gradeLevel !== 'ALL') {
    where.gradeLevel = filters.gradeLevel;
  }

  if (filters?.isFavorite !== undefined) {
    where.isFavorite = filters.isFavorite;
  }

  if (filters?.search && filters.search.trim().length > 0) {
    const search = filters.search.trim();
    where.OR = [
      { title: { contains: search, mode: 'insensitive' } },
      { titleEn: { contains: search, mode: 'insensitive' } },
      { description: { contains: search, mode: 'insensitive' } },
    ];
  }

  if (filters?.tag && filters.tag.trim().length > 0) {
    where.tags = { has: filters.tag.trim() };
  }

  return where;
}

export async function findMaterialsByTutor(
  ownerTutorId: string,
  filters?: ListMaterialsFilter,
) {
  const where = buildMaterialWhereClause(ownerTutorId, filters);
  const limit = Math.min(Math.max(filters?.limit ?? 50, 1), 100);

  const [items, totalCount] = await Promise.all([
    prisma.material.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: limit,
      include: {
        folder: {
          select: { id: true, name: true },
        },
        attachment: true,
        _count: {
          select: {
            shares: { where: { revokedAt: null } },
            viewLogs: true,
          },
        },
      },
    }),
    prisma.material.count({ where }),
  ]);

  return { items, totalCount };
}

export async function findMaterialById(materialId: string, ownerTutorId?: string) {
  return prisma.material.findFirst({
    where: {
      id: materialId,
      ...(ownerTutorId ? { ownerTutorId } : {}),
    },
    include: {
      folder: {
        select: { id: true, name: true },
      },
      attachment: true,
      shares: {
        where: { revokedAt: null },
        include: {
          targetClass: { select: { id: true, name: true } },
          targetStudentProfile: { select: { id: true, fullName: true } },
        },
        orderBy: { sharedAt: 'desc' },
      },
      viewLogs: {
        include: {
          viewerUser: { select: { id: true, name: true, email: true } },
        },
        orderBy: { viewedAt: 'desc' },
        take: 50,
      },
      flashcardSet: {
        include: {
          cards: { orderBy: { orderIndex: 'asc' } },
        },
      },
      _count: {
        select: {
          shares: { where: { revokedAt: null } },
          viewLogs: true,
        },
      },
    },
  });
}

export async function findMaterialsByIds(materialIds: string[]) {
  if (materialIds.length === 0) return [];
  return prisma.material.findMany({
    where: {
      id: { in: materialIds },
    },
    include: {
      attachment: true,
      flashcardSet: {
        include: {
          cards: { orderBy: { orderIndex: 'asc' } },
        },
      },
    },
  });
}

export async function countTutorOwnedMaterials(
  ownerTutorId: string,
  materialIds: string[],
): Promise<number> {
  if (materialIds.length === 0) return 0;
  return prisma.material.count({
    where: {
      ownerTutorId,
      id: { in: materialIds },
    },
  });
}

export async function findAttachmentById(attachmentId: string) {
  return prisma.attachment.findUnique({
    where: { id: attachmentId },
  });
}

export async function getUserUploadUsageBytes(
  userId: string,
  dailyWindowStart: Date,
): Promise<{ totalBytes: number; dailyBytes: number }> {
  const rows = await prisma.attachment.findMany({
    where: { uploadedById: userId },
    select: { sizeBytes: true, createdAt: true },
  });

  let totalBytes = 0;
  let dailyBytes = 0;
  for (const row of rows) {
    totalBytes += row.sizeBytes;
    if (row.createdAt >= dailyWindowStart) {
      dailyBytes += row.sizeBytes;
    }
  }

  return { totalBytes, dailyBytes };
}

export async function createMaterial(
  ownerTutorId: string,
  input: CreateMaterialInput,
) {
  return prisma.material.create({
    data: {
      ownerTutorId,
      title: input.title,
      description: input.description ?? null,
      materialType: input.materialType,
      subjectCode: (input.subjectCode as SubjectCode) ?? 'ENGLISH',
      gradeLevel: input.gradeLevel ?? 'ALL',
      proficiencyLevel: (input.proficiencyLevel as ProficiencyLevel) ?? 'UNSPECIFIED',
      tags: input.tags ?? [],
      fileUrl: input.fileUrl ?? null,
      fileName: input.fileName ?? null,
      fileSize: input.fileSize ?? null,
      mimeType: input.mimeType ?? null,
      folderId: input.folderId ?? null,
      isFavorite: input.isFavorite ?? false,
      metadata: (input.metadata as Prisma.InputJsonValue | undefined) ?? undefined,
    },
    include: {
      folder: {
        select: { id: true, name: true },
      },
      attachment: true,
      _count: {
        select: {
          shares: { where: { revokedAt: null } },
          viewLogs: true,
        },
      },
    },
  });
}

export async function createMaterialWithAttachment(
  ownerTutorId: string,
  materialInput: CreateMaterialInput,
  attachmentInput: {
    objectKey: string;
    fileName: string;
    detectedMimeType: string;
    sizeBytes: number;
    checksumSha256: string;
    status?: AttachmentScanStatus;
  },
) {
  return prisma.$transaction(async (tx) => {
    const createdMaterial = await tx.material.create({
      data: {
        ownerTutorId,
        title: materialInput.title,
        description: materialInput.description ?? null,
        materialType: materialInput.materialType,
        subjectCode: (materialInput.subjectCode as SubjectCode) ?? 'ENGLISH',
        gradeLevel: materialInput.gradeLevel ?? 'ALL',
        proficiencyLevel: (materialInput.proficiencyLevel as ProficiencyLevel) ?? 'UNSPECIFIED',
        tags: materialInput.tags ?? [],
        fileUrl: null,
        fileName: attachmentInput.fileName,
        fileSize: attachmentInput.sizeBytes,
        mimeType: attachmentInput.detectedMimeType,
        folderId: materialInput.folderId ?? null,
        isFavorite: materialInput.isFavorite ?? false,
        metadata: (materialInput.metadata as Prisma.InputJsonValue | undefined) ?? undefined,
      },
      include: {
        folder: {
          select: { id: true, name: true },
        },
        _count: {
          select: {
            shares: { where: { revokedAt: null } },
            viewLogs: true,
          },
        },
      },
    });

    const attachment = await tx.attachment.create({
      data: {
        uploadedById: ownerTutorId,
        materialId: createdMaterial.id,
        objectKey: attachmentInput.objectKey,
        fileName: attachmentInput.fileName,
        detectedMimeType: attachmentInput.detectedMimeType,
        sizeBytes: attachmentInput.sizeBytes,
        checksumSha256: attachmentInput.checksumSha256,
        status: attachmentInput.status ?? 'VERIFIED',
      },
    });

    const downloadPath = `/api/v1/materials/${createdMaterial.id}/download`;
    const updatedMaterial = await tx.material.update({
      where: {
        id: createdMaterial.id,
        ownerTutorId,
      },
      data: {
        fileUrl: downloadPath,
      },
      include: {
        folder: {
          select: { id: true, name: true },
        },
        _count: {
          select: {
            shares: { where: { revokedAt: null } },
            viewLogs: true,
          },
        },
      },
    });

    return {
      ...updatedMaterial,
      attachment,
    };
  });
}

export async function createAttachmentForMaterial(data: {
  uploadedById: string;
  materialId: string;
  objectKey: string;
  fileName: string;
  detectedMimeType: string;
  sizeBytes: number;
  checksumSha256: string;
  status?: AttachmentScanStatus;
}) {
  return prisma.attachment.create({
    data: {
      uploadedById: data.uploadedById,
      materialId: data.materialId,
      objectKey: data.objectKey,
      fileName: data.fileName,
      detectedMimeType: data.detectedMimeType,
      sizeBytes: data.sizeBytes,
      checksumSha256: data.checksumSha256,
      status: data.status ?? 'VERIFIED',
    },
  });
}

export async function updateMaterial(
  materialId: string,
  ownerTutorId: string,
  input: UpdateMaterialInput,
) {
  return prisma.material.update({
    where: {
      id: materialId,
      ownerTutorId,
    },
    data: {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.subjectCode !== undefined ? { subjectCode: input.subjectCode as SubjectCode } : {}),
      ...(input.gradeLevel !== undefined ? { gradeLevel: input.gradeLevel } : {}),
      ...(input.proficiencyLevel !== undefined
        ? { proficiencyLevel: input.proficiencyLevel as ProficiencyLevel }
        : {}),
      ...(input.tags !== undefined ? { tags: input.tags } : {}),
      ...(input.folderId !== undefined ? { folderId: input.folderId } : {}),
      ...(input.isFavorite !== undefined ? { isFavorite: input.isFavorite } : {}),
      ...(input.metadata !== undefined
        ? { metadata: (input.metadata as Prisma.InputJsonValue | null) ?? (null as any) }
        : {}),
    },
    include: {
      folder: {
        select: { id: true, name: true },
      },
      attachment: true,
      _count: {
        select: {
          shares: { where: { revokedAt: null } },
          viewLogs: true,
        },
      },
    },
  });
}

export async function deleteMaterial(materialId: string, ownerTutorId: string) {
  return prisma.material.delete({
    where: {
      id: materialId,
      ownerTutorId,
    },
  });
}

export async function toggleMaterialFavorite(materialId: string, ownerTutorId: string) {
  const current = await prisma.material.findFirst({
    where: { id: materialId, ownerTutorId },
    select: { isFavorite: true },
  });
  if (!current) return null;

  return prisma.material.update({
    where: { id: materialId, ownerTutorId },
    data: { isFavorite: !current.isFavorite },
    select: { id: true, isFavorite: true },
  });
}

export async function incrementMaterialViewCount(materialId: string) {
  return prisma.material.update({
    where: { id: materialId },
    data: { viewCount: { increment: 1 } },
  });
}

// ================= SHARING & ACCESS OPERATIONS =================

export async function findActiveShare(
  materialId: string,
  targetType: MaterialShareTargetType,
  targetId: string,
) {
  return prisma.materialShare.findFirst({
    where: {
      materialId,
      targetType,
      targetClassId: targetType === 'CLASS' ? targetId : null,
      targetStudentProfileId: targetType === 'STUDENT' ? targetId : null,
      revokedAt: null,
    },
  });
}

export async function createMaterialShare(data: {
  materialId: string;
  ownerTutorId: string;
  targetType: MaterialShareTargetType;
  targetClassId?: string | null;
  targetStudentProfileId?: string | null;
  createdById: string;
}) {
  return prisma.materialShare.create({
    data: {
      materialId: data.materialId,
      ownerTutorId: data.ownerTutorId,
      targetType: data.targetType,
      targetClassId: data.targetClassId ?? null,
      targetStudentProfileId: data.targetStudentProfileId ?? null,
      createdById: data.createdById,
    },
    include: {
      targetClass: { select: { id: true, name: true } },
      targetStudentProfile: { select: { id: true, fullName: true } },
    },
  });
}

export async function findShareById(shareId: string) {
  return prisma.materialShare.findUnique({
    where: { id: shareId },
    include: {
      targetClass: { select: { id: true, name: true } },
      targetStudentProfile: { select: { id: true, fullName: true } },
      material: { select: { ownerTutorId: true } },
    },
  });
}

export async function revokeMaterialShare(shareId: string, ownerTutorId: string) {
  return prisma.materialShare.update({
    where: {
      id: shareId,
      ownerTutorId,
    },
    data: {
      revokedAt: new Date(),
    },
  });
}

export async function findSharesByMaterial(materialId: string) {
  return prisma.materialShare.findMany({
    where: {
      materialId,
      revokedAt: null,
    },
    include: {
      targetClass: { select: { id: true, name: true } },
      targetStudentProfile: { select: { id: true, fullName: true } },
    },
    orderBy: { sharedAt: 'desc' },
  });
}

async function resolveActiveStudentShareScope(studentUserId: string): Promise<{
  enrolledClassIds: string[];
  studentProfileIds: string[];
}> {
  const activeEnrollments = await prisma.enrollment.findMany({
    where: {
      status: 'ACTIVE',
      class: { status: 'ACTIVE' },
      studentProfile: {
        userId: studentUserId,
        status: 'ACTIVE',
      },
    },
    select: {
      classId: true,
      studentProfileId: true,
    },
  });

  const enrolledClassIds = Array.from(new Set(activeEnrollments.map((e) => e.classId)));
  const studentProfileIds = Array.from(new Set(activeEnrollments.map((e) => e.studentProfileId)));
  return { enrolledClassIds, studentProfileIds };
}

export async function findSharedMaterialsForStudent(
  studentUserId: string,
  filters?: { classId?: string; search?: string },
) {
  const { enrolledClassIds, studentProfileIds } =
    await resolveActiveStudentShareScope(studentUserId);

  if (enrolledClassIds.length === 0 && studentProfileIds.length === 0) {
    return [];
  }

  if (filters?.classId && !enrolledClassIds.includes(filters.classId)) {
    return [];
  }

  const orConditions: Prisma.MaterialShareWhereInput[] = filters?.classId
    ? [{ targetClassId: filters.classId }]
    : [
        ...(enrolledClassIds.length > 0
          ? [{ targetClassId: { in: enrolledClassIds } }]
          : []),
        ...(studentProfileIds.length > 0
          ? [{ targetStudentProfileId: { in: studentProfileIds } }]
          : []),
      ];

  if (orConditions.length === 0) {
    return [];
  }

  const shares = await prisma.materialShare.findMany({
    where: {
      revokedAt: null,
      OR: orConditions,
      ...(filters?.search
        ? {
            material: {
              OR: [
                { title: { contains: filters.search, mode: 'insensitive' } },
                { description: { contains: filters.search, mode: 'insensitive' } },
              ],
            },
          }
        : {}),
    },
    include: {
      material: {
        include: {
          folder: { select: { id: true, name: true } },
          attachment: true,
          _count: {
            select: {
              shares: { where: { revokedAt: null } },
              viewLogs: true,
            },
          },
        },
      },
    },
    orderBy: { sharedAt: 'desc' },
  });

  // Deduplicate materials in case shared via both class and profile
  const materialMap = new Map<string, (typeof shares)[0]['material']>();
  for (const s of shares) {
    if (s.material && !materialMap.has(s.material.id)) {
      materialMap.set(s.material.id, s.material);
    }
  }

  return Array.from(materialMap.values());
}

export async function checkUserHasMaterialAccess(
  userId: string,
  materialId: string,
): Promise<boolean> {
  const material = await prisma.material.findUnique({
    where: { id: materialId },
    select: { ownerTutorId: true },
  });
  if (!material) return false;
  if (material.ownerTutorId === userId) return true;

  const { enrolledClassIds, studentProfileIds } =
    await resolveActiveStudentShareScope(userId);

  if (enrolledClassIds.length === 0 && studentProfileIds.length === 0) {
    return false;
  }

  const orConditions: Prisma.MaterialShareWhereInput[] = [
    ...(enrolledClassIds.length > 0 ? [{ targetClassId: { in: enrolledClassIds } }] : []),
    ...(studentProfileIds.length > 0
      ? [{ targetStudentProfileId: { in: studentProfileIds } }]
      : []),
  ];

  const share = await prisma.materialShare.findFirst({
    where: {
      materialId,
      revokedAt: null,
      OR: orConditions,
    },
  });

  return Boolean(share);
}

// ================= VIEW LOG OPERATIONS =================

export async function createViewLog(data: {
  materialId: string;
  viewerUserId: string;
  studentProfileId?: string | null;
  viewDurationSeconds?: number | null;
}) {
  return prisma.materialViewLog.create({
    data: {
      materialId: data.materialId,
      viewerUserId: data.viewerUserId,
      studentProfileId: data.studentProfileId ?? null,
      viewDurationSeconds: data.viewDurationSeconds ?? null,
    },
  });
}

// ================= FLASHCARD OPERATIONS =================

export async function createFlashcardSet(
  ownerTutorId: string,
  input: CreateFlashcardSetInput,
) {
  return prisma.flashcardSet.create({
    data: {
      ownerTutorId,
      materialId: input.materialId ?? null,
      title: input.title,
      description: input.description ?? null,
      cards: {
        create: input.cards.map((c, index) => ({
          term: c.term,
          definition: c.definition,
          phonetic: c.phonetic ?? null,
          example: c.example ?? null,
          audioUrl: c.audioUrl ?? null,
          orderIndex: c.orderIndex ?? index,
        })),
      },
    },
    include: {
      cards: {
        orderBy: { orderIndex: 'asc' },
      },
    },
  });
}

export async function findFlashcardSetByMaterialId(materialId: string) {
  return prisma.flashcardSet.findUnique({
    where: { materialId },
    include: {
      cards: { orderBy: { orderIndex: 'asc' } },
    },
  });
}

// ================= LESSON PLAN OPERATIONS =================

export async function findLessonPlansByTutor(ownerTutorId: string) {
  return prisma.lessonPlan.findMany({
    where: { ownerTutorId },
    orderBy: { createdAt: 'desc' },
  });
}

export async function findLessonPlanById(planId: string, ownerTutorId?: string) {
  return prisma.lessonPlan.findFirst({
    where: {
      id: planId,
      ...(ownerTutorId ? { ownerTutorId } : {}),
    },
  });
}

export async function createLessonPlan(
  ownerTutorId: string,
  input: CreateLessonPlanInput,
) {
  return prisma.lessonPlan.create({
    data: {
      ownerTutorId,
      classId: input.classId ?? null,
      title: input.title,
      topic: input.topic ?? null,
      subjectCode: (input.subjectCode as SubjectCode) ?? 'ENGLISH',
      gradeLevel: input.gradeLevel ?? 'ALL',
      durationMinutes: input.durationMinutes ?? 60,
      objectives: input.objectives ?? [],
      timelineStages:
        (input.timelineStages as unknown as Prisma.InputJsonValue | undefined) ?? (null as any),
      attachedMaterialIds: input.attachedMaterialIds ?? [],
      notes: input.notes ?? null,
    },
  });
}

export async function updateLessonPlan(
  planId: string,
  ownerTutorId: string,
  input: UpdateLessonPlanInput,
) {
  return prisma.lessonPlan.update({
    where: {
      id: planId,
      ownerTutorId,
    },
    data: {
      ...(input.classId !== undefined ? { classId: input.classId } : {}),
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.topic !== undefined ? { topic: input.topic } : {}),
      ...(input.subjectCode !== undefined ? { subjectCode: input.subjectCode as SubjectCode } : {}),
      ...(input.gradeLevel !== undefined ? { gradeLevel: input.gradeLevel } : {}),
      ...(input.durationMinutes !== undefined ? { durationMinutes: input.durationMinutes } : {}),
      ...(input.objectives !== undefined ? { objectives: input.objectives } : {}),
      ...(input.timelineStages !== undefined
        ? {
            timelineStages:
              (input.timelineStages as unknown as Prisma.InputJsonValue | null) ?? (null as any),
          }
        : {}),
      ...(input.attachedMaterialIds !== undefined
        ? { attachedMaterialIds: input.attachedMaterialIds }
        : {}),
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
    },
  });
}
