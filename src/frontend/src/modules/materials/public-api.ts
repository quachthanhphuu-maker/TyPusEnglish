import 'server-only';

import { prisma } from '@/lib/db/prisma';
import type {
  MaterialAttachmentBridgeDTO,
  StudentMaterialDetailDTO,
} from './contracts/material-contract';
import { MaterialDomainError } from './lib/errors';
import * as repo from './repositories/material-repository';
import {
  mapAudioMetadata,
  mapFlashcardSet,
  toStudentMaterialDetailDTO,
} from './services/material-service';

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

export interface LessonPlanBridgeDTO {
  id: string;
  ownerTutorId: string;
  title: string;
  subjectCode: string;
  gradeLevel: string;
  durationMinutes: number;
  attachedMaterialIds: string[];
}

/**
 * Server-only cross-module bridge for Wave 1 (Lessons — Task 05).
 * Verifies that `lessonPlanId` exists and is strictly owned by `tutorId`.
 */
export async function verifyTutorOwnedLessonPlan(
  tutorId: string,
  lessonPlanId: string,
): Promise<LessonPlanBridgeDTO> {
  const normalizedTutorId = typeof tutorId === 'string' ? tutorId.trim() : '';
  const normalizedPlanId = typeof lessonPlanId === 'string' ? lessonPlanId.trim() : '';

  if (!normalizedTutorId) {
    throw new MaterialDomainError('FORBIDDEN');
  }
  if (!normalizedPlanId) {
    throw new MaterialDomainError('VALIDATION_ERROR', {
      lessonPlanId: 'INVALID_LESSON_PLAN_ID',
    });
  }

  const plan = await repo.findLessonPlanById(normalizedPlanId);
  if (!plan) {
    throw new MaterialDomainError('NOT_FOUND', {
      lessonPlanId: 'LESSON_PLAN_NOT_FOUND',
    });
  }
  if (plan.ownerTutorId !== normalizedTutorId) {
    throw new MaterialDomainError('FORBIDDEN', {
      lessonPlanId: 'CROSS_TUTOR_LESSON_PLAN_FORBIDDEN',
    });
  }

  return {
    id: plan.id,
    ownerTutorId: plan.ownerTutorId,
    title: plan.title,
    subjectCode: plan.subjectCode,
    gradeLevel: plan.gradeLevel,
    durationMinutes: plan.durationMinutes,
    attachedMaterialIds: plan.attachedMaterialIds ?? [],
  };
}

export interface LearnerViewedVocabularyBridgeDTO {
  normalizedTerms: string[];
  viewActivityInstants: string[]; // ISO-8601
}

/**
 * Server-only read-only analytics bridge for Module 06 (Reports & Analytics — 06-014).
 * Collects unique lowercase flashcard terms viewed by `studentUserId` across
 * currently shared FLASHCARD_SET materials and timestamps for learning streaks.
 */
export async function getLearnerViewedVocabularyBridge(
  studentUserId: string,
  rangeStart?: Date,
  rangeEnd?: Date,
): Promise<LearnerViewedVocabularyBridgeDTO> {
  const normalizedUserId = typeof studentUserId === 'string' ? studentUserId.trim() : '';
  if (!normalizedUserId) {
    return { normalizedTerms: [], viewActivityInstants: [] };
  }

  const viewedAtFilter: { gte?: Date; lte?: Date } = {};
  if (rangeStart) viewedAtFilter.gte = rangeStart;
  if (rangeEnd) viewedAtFilter.lte = rangeEnd;

  const viewLogs = await prisma.materialViewLog.findMany({
    where: {
      viewerUserId: normalizedUserId,
      ...(Object.keys(viewedAtFilter).length > 0 ? { viewedAt: viewedAtFilter } : {}),
      material: {
        shares: {
          some: {
            revokedAt: null,
            OR: [
              {
                targetType: 'STUDENT',
                targetStudentProfile: {
                  userId: normalizedUserId,
                },
              },
              {
                targetType: 'CLASS',
                targetClass: {
                  enrollments: {
                    some: {
                      status: 'ACTIVE',
                      studentProfile: {
                        userId: normalizedUserId,
                      },
                    },
                  },
                },
              },
            ],
          },
        },
      },
    },
    select: {
      viewedAt: true,
      material: {
        select: {
          materialType: true,
          flashcardSet: {
            select: {
              cards: {
                select: {
                  term: true,
                },
              },
            },
          },
        },
      },
    },
    orderBy: {
      viewedAt: 'desc',
    },
  });

  const terms = new Set<string>();
  const instants: string[] = [];

  for (const log of viewLogs) {
    instants.push(log.viewedAt.toISOString());
    if (log.material.materialType === 'FLASHCARD_SET' && log.material.flashcardSet) {
      for (const card of log.material.flashcardSet.cards) {
        const clean = card.term.trim().toLowerCase();
        if (clean.length > 0) {
          terms.add(clean);
        }
      }
    }
  }

  return {
    normalizedTerms: Array.from(terms),
    viewActivityInstants: instants,
  };
}

/**
 * Server-only read-only bridge for Module 07 (Parents — 03-017, 07-016).
 * Returns allowlisted StudentMaterialDetailDTO[] actively shared with `classId`
 * or `studentProfileId` once caller has verified active Enrollment & ParentLink.
 */
export async function listSharedMaterialsForEnrollmentBridge(
  enrollmentId: string,
  studentProfileId: string,
  classId: string,
): Promise<StudentMaterialDetailDTO[]> {
  if (!enrollmentId || !studentProfileId || !classId) {
    return [];
  }

  const enrollment = await prisma.enrollment.findUnique({
    where: { id: enrollmentId },
    select: {
      status: true,
      classId: true,
      studentProfileId: true,
      class: { select: { status: true } },
    },
  });

  if (
    !enrollment ||
    enrollment.status !== 'ACTIVE' ||
    enrollment.class.status !== 'ACTIVE' ||
    enrollment.classId !== classId ||
    enrollment.studentProfileId !== studentProfileId
  ) {
    return [];
  }

  const shares = await prisma.materialShare.findMany({
    where: {
      revokedAt: null,
      OR: [
        { targetClassId: classId },
        { targetStudentProfileId: studentProfileId },
      ],
    },
    include: {
      material: {
        include: {
          folder: { select: { id: true, name: true } },
          attachment: true,
          flashcardSet: {
            include: {
              cards: {
                orderBy: { orderIndex: 'asc' },
              },
            },
          },
        },
      },
    },
    orderBy: { sharedAt: 'desc' },
  });

  const seen = new Set<string>();
  const result: StudentMaterialDetailDTO[] = [];
  for (const share of shares) {
    if (!share.material || seen.has(share.material.id)) continue;
    seen.add(share.material.id);
    result.push(toStudentMaterialDetailDTO(share.material));
  }

  return result;
}
