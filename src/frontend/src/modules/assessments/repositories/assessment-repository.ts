import 'server-only';

import { prisma } from '@/lib/db/prisma';
import type { Prisma } from '@prisma/client';
import type { AttachmentScanStatus } from '@/modules/files/contracts/file-contract';
import type {
  AssignmentAttachedMaterialDTO,
  AssignmentStatus,
  AssignmentTargetScope,
  ExamQuestionAuthorDTO,
  ExamStatus,
  GradingStatus,
  LateSubmissionPolicy,
  ListExamsFilter,
  ProficiencyLevel,
  QuestionType,
  StudentAnswerPayload,
  SubjectCode,
  SubmissionSource,
  UpsertExamQuestionInput,
} from '../contracts/assessment-contract';

export type TxClient = Prisma.TransactionClient | typeof prisma;

// ============================================================================
// QUESTION BANK / EXAMS REPOSITORY
// ============================================================================

export async function findExamsByTutor(
  ownerTutorId: string,
  filters?: ListExamsFilter,
) {
  const where: Prisma.ExamWhereInput = {
    ownerTutorId,
  };

  if (filters?.status && filters.status !== 'ALL') {
    where.status = filters.status as ExamStatus;
  } else if (!filters?.status) {
    where.status = 'ACTIVE';
  }

  if (filters?.subjectCode && filters.subjectCode !== 'ALL') {
    where.subjectCode = filters.subjectCode as SubjectCode;
  }

  if (filters?.proficiencyLevel && filters.proficiencyLevel !== 'ALL') {
    where.proficiencyLevel = filters.proficiencyLevel as ProficiencyLevel;
  }

  if (filters?.questionType) {
    where.questions = {
      some: {
        questionType: filters.questionType as QuestionType,
      },
    };
  }

  if (filters?.search && filters.search.trim()) {
    const q = filters.search.trim();
    where.OR = [
      { title: { contains: q, mode: 'insensitive' } },
      { description: { contains: q, mode: 'insensitive' } },
    ];
  }

  const limit = Math.min(Math.max(filters?.limit ?? 50, 1), 100);

  return prisma.exam.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    take: limit,
    include: {
      questions: {
        orderBy: { position: 'asc' },
        include: {
          options: {
            orderBy: { position: 'asc' },
          },
        },
      },
    },
  });
}

export async function findExamById(examId: string, ownerTutorId?: string) {
  return prisma.exam.findFirst({
    where: {
      id: examId,
      ...(ownerTutorId ? { ownerTutorId } : {}),
    },
    include: {
      questions: {
        orderBy: { position: 'asc' },
        include: {
          options: {
            orderBy: { position: 'asc' },
          },
        },
      },
    },
  });
}

export async function createExamWithQuestions(
  ownerTutorId: string,
  data: {
    title: string;
    description?: string | null;
    subjectCode: SubjectCode;
    gradeLevel: string;
    proficiencyLevel: ProficiencyLevel;
    tags: string[];
    questions: UpsertExamQuestionInput[];
  },
) {
  return prisma.exam.create({
    data: {
      ownerTutorId,
      title: data.title,
      description: data.description ?? null,
      subjectCode: data.subjectCode,
      gradeLevel: data.gradeLevel,
      proficiencyLevel: data.proficiencyLevel,
      tags: data.tags,
      status: 'ACTIVE',
      questions: {
        create: data.questions.map((q, qIdx) => ({
          position: q.position ?? qIdx,
          questionType: q.questionType,
          prompt: q.prompt,
          points: q.points,
          explanation: q.explanation ?? null,
          rubric: q.rubric ?? null,
          metadata: (q.metadata as unknown as Prisma.InputJsonValue | undefined) ?? undefined,
          options: {
            create: (q.options ?? []).map((opt, optIdx) => ({
              position: opt.position ?? optIdx,
              text: opt.text,
              imageUrl: opt.imageUrl ?? null,
              isCorrect: opt.isCorrect,
            })),
          },
        })),
      },
    },
    include: {
      questions: {
        orderBy: { position: 'asc' },
        include: {
          options: {
            orderBy: { position: 'asc' },
          },
        },
      },
    },
  });
}

export async function updateExamWithQuestions(
  examId: string,
  ownerTutorId: string,
  data: {
    title?: string;
    description?: string | null;
    subjectCode?: SubjectCode;
    gradeLevel?: string;
    proficiencyLevel?: ProficiencyLevel;
    tags?: string[];
    questions?: UpsertExamQuestionInput[];
  },
) {
  return prisma.$transaction(async (tx) => {
    if (data.questions !== undefined) {
      await tx.examQuestion.deleteMany({
        where: { examId },
      });
    }

    return tx.exam.update({
      where: {
        id: examId,
        ownerTutorId,
      },
      data: {
        ...(data.title !== undefined ? { title: data.title } : {}),
        ...(data.description !== undefined ? { description: data.description } : {}),
        ...(data.subjectCode !== undefined ? { subjectCode: data.subjectCode } : {}),
        ...(data.gradeLevel !== undefined ? { gradeLevel: data.gradeLevel } : {}),
        ...(data.proficiencyLevel !== undefined
          ? { proficiencyLevel: data.proficiencyLevel }
          : {}),
        ...(data.tags !== undefined ? { tags: data.tags } : {}),
        ...(data.questions !== undefined
          ? {
              questions: {
                create: data.questions.map((q, qIdx) => ({
                  position: q.position ?? qIdx,
                  questionType: q.questionType,
                  prompt: q.prompt,
                  points: q.points,
                  explanation: q.explanation ?? null,
                  rubric: q.rubric ?? null,
                  metadata:
                    (q.metadata as unknown as Prisma.InputJsonValue | undefined) ?? undefined,
                  options: {
                    create: (q.options ?? []).map((opt, optIdx) => ({
                      position: opt.position ?? optIdx,
                      text: opt.text,
                      imageUrl: opt.imageUrl ?? null,
                      isCorrect: opt.isCorrect,
                    })),
                  },
                })),
              },
            }
          : {}),
      },
      include: {
        questions: {
          orderBy: { position: 'asc' },
          include: {
            options: {
              orderBy: { position: 'asc' },
            },
          },
        },
      },
    });
  });
}

export async function archiveExam(examId: string, ownerTutorId: string) {
  return prisma.exam.update({
    where: {
      id: examId,
      ownerTutorId,
    },
    data: {
      status: 'ARCHIVED',
      archivedAt: new Date(),
    },
    include: {
      questions: {
        orderBy: { position: 'asc' },
        include: {
          options: {
            orderBy: { position: 'asc' },
          },
        },
      },
    },
  });
}

// ============================================================================
// CLASSES & ENROLLMENTS ACCESS QUERIES
// ============================================================================

export async function findTutorClassWithActiveEnrollments(
  classId: string,
  ownerTutorId: string,
) {
  return prisma.class.findFirst({
    where: {
      id: classId,
      ownerTutorId,
    },
    include: {
      enrollments: {
        where: { status: 'ACTIVE' },
        include: {
          studentProfile: true,
        },
      },
    },
  });
}

export async function findActiveStudentEnrollmentsByUser(studentUserId: string) {
  return prisma.enrollment.findMany({
    where: {
      status: 'ACTIVE',
      class: { status: 'ACTIVE' },
      studentProfile: {
        userId: studentUserId,
        status: 'ACTIVE',
      },
    },
    include: {
      class: {
        include: {
          ownerTutor: {
            select: { id: true, name: true, username: true },
          },
        },
      },
      studentProfile: true,
    },
  });
}

export async function findActiveEnrollmentByClassAndProfile(
  classId: string,
  studentProfileId: string,
) {
  return prisma.enrollment.findFirst({
    where: {
      classId,
      studentProfileId,
      status: 'ACTIVE',
      class: { status: 'ACTIVE' },
      studentProfile: { status: 'ACTIVE' },
    },
    include: {
      studentProfile: true,
      class: true,
    },
  });
}

// ============================================================================
// UPLOAD STAGING & ATTACHMENTS REPOSITORY
// ============================================================================

export async function getUserCombinedStorageUsageBytes(
  userId: string,
  dailyWindowStart: Date,
): Promise<{ totalBytes: number; dailyBytes: number }> {
  const [attachments, stagings] = await Promise.all([
    prisma.attachment.findMany({
      where: { uploadedById: userId },
      select: { sizeBytes: true, createdAt: true },
    }),
    prisma.assessmentUploadStaging.findMany({
      where: { uploadedById: userId },
      select: { sizeBytes: true, createdAt: true },
    }),
  ]);

  let totalBytes = 0;
  let dailyBytes = 0;
  for (const row of [...attachments, ...stagings]) {
    totalBytes += row.sizeBytes;
    if (row.createdAt >= dailyWindowStart) {
      dailyBytes += row.sizeBytes;
    }
  }

  return { totalBytes, dailyBytes };
}

export async function createAssessmentUploadStaging(data: {
  uploadedById: string;
  purpose: 'ASSIGNMENT' | 'SUBMISSION' | 'SPEAKING';
  objectKey: string;
  fileName: string;
  detectedMimeType: string;
  sizeBytes: number;
  checksumSha256: string;
  status?: AttachmentScanStatus;
  expiresAt: Date;
}) {
  return prisma.assessmentUploadStaging.create({
    data: {
      uploadedById: data.uploadedById,
      purpose: data.purpose,
      objectKey: data.objectKey,
      fileName: data.fileName,
      detectedMimeType: data.detectedMimeType,
      sizeBytes: data.sizeBytes,
      checksumSha256: data.checksumSha256,
      status: data.status ?? 'VERIFIED',
      expiresAt: data.expiresAt,
    },
  });
}

export async function findAssessmentUploadStagingById(id: string, db: TxClient = prisma) {
  return db.assessmentUploadStaging.findUnique({
    where: { id },
  });
}

export async function findAssessmentUploadStagingsByIds(
  ids: string[],
  db: TxClient = prisma,
) {
  if (ids.length === 0) return [];
  return db.assessmentUploadStaging.findMany({
    where: { id: { in: ids } },
  });
}

export async function deleteAssessmentUploadStaging(id: string, db: TxClient = prisma) {
  return db.assessmentUploadStaging.delete({
    where: { id },
  });
}

export async function findAttachmentsByIds(ids: string[], db: TxClient = prisma) {
  if (ids.length === 0) return [];
  return db.attachment.findMany({
    where: { id: { in: ids } },
  });
}

export async function findAssessmentAttachmentWithAccessContext(attachmentId: string) {
  return prisma.attachment.findUnique({
    where: { id: attachmentId },
    include: {
      assignmentVersion: {
        include: {
          assignment: {
            include: {
              targets: true,
              class: true,
            },
          },
        },
      },
      submission: {
        include: {
          assignment: true,
          enrollment: {
            include: {
              class: true,
              studentProfile: true,
            },
          },
        },
      },
    },
  });
}

export async function createLinkedAttachment(
  data: {
    id?: string;
    uploadedById: string;
    assignmentVersionId?: string | null;
    submissionId?: string | null;
    objectKey: string;
    fileName: string;
    detectedMimeType: string;
    sizeBytes: number;
    checksumSha256: string;
    status?: AttachmentScanStatus;
  },
  db: TxClient = prisma,
) {
  return db.attachment.create({
    data: {
      ...(data.id ? { id: data.id } : {}),
      uploadedById: data.uploadedById,
      materialId: null,
      assignmentVersionId: data.assignmentVersionId ?? null,
      submissionId: data.submissionId ?? null,
      objectKey: data.objectKey,
      fileName: data.fileName,
      detectedMimeType: data.detectedMimeType,
      sizeBytes: data.sizeBytes,
      checksumSha256: data.checksumSha256,
      status: data.status ?? 'VERIFIED',
    },
  });
}

// ============================================================================
// ASSIGNMENTS, VERSIONS, TARGETS & EXTENSIONS REPOSITORY
// ============================================================================

const ASSIGNMENT_FULL_INCLUDE = {
  class: {
    include: {
      ownerTutor: { select: { id: true, name: true, username: true } },
      enrollments: {
        where: { status: 'ACTIVE' as const },
        include: {
          studentProfile: true,
        },
      },
    },
  },
  currentVersion: {
    include: {
      attachments: true,
    },
  },
  versions: {
    orderBy: { versionNumber: 'desc' as const },
    take: 1,
  },
  targets: true,
  extensions: {
    include: {
      studentProfile: {
        select: { id: true, fullName: true },
      },
    },
  },
  submissions: {
    orderBy: { attemptNumber: 'desc' as const },
    include: {
      answers: true,
      attachments: true,
      studentProfile: true,
    },
  },
} satisfies Prisma.AssignmentInclude;

export async function activateDueScheduledAssignments(
  filter: { ownerTutorId?: string; classIds?: string[]; assignmentId?: string },
  now: Date = new Date(),
) {
  const where: Prisma.AssignmentWhereInput = {
    status: 'SCHEDULED',
    scheduledPublishAt: { lte: now },
    ...(filter.ownerTutorId ? { ownerTutorId: filter.ownerTutorId } : {}),
    ...(filter.classIds ? { classId: { in: filter.classIds } } : {}),
    ...(filter.assignmentId ? { id: filter.assignmentId } : {}),
  };

  const dueScheduled = await prisma.assignment.findMany({
    where,
    select: { id: true, scheduledPublishAt: true },
  });

  for (const item of dueScheduled) {
    await prisma.assignment.update({
      where: { id: item.id },
      data: {
        status: 'PUBLISHED',
        publishedAt: item.scheduledPublishAt ?? now,
      },
    });
  }
}

export async function findAssignmentsByTutor(
  ownerTutorId: string,
  filters?: { classId?: string; status?: AssignmentStatus | 'ALL' },
) {
  const where: Prisma.AssignmentWhereInput = {
    ownerTutorId,
    ...(filters?.classId ? { classId: filters.classId } : {}),
    ...(filters?.status && filters.status !== 'ALL'
      ? { status: filters.status }
      : { status: { not: 'ARCHIVED' } }),
  };

  return prisma.assignment.findMany({
    where,
    orderBy: { dueAt: 'asc' },
    include: ASSIGNMENT_FULL_INCLUDE,
  });
}

export async function findAssignmentByIdFull(assignmentId: string, ownerTutorId?: string) {
  return prisma.assignment.findFirst({
    where: {
      id: assignmentId,
      ...(ownerTutorId ? { ownerTutorId } : {}),
    },
    include: ASSIGNMENT_FULL_INCLUDE,
  });
}

export async function findPublishedAssignmentsForClasses(classIds: string[]) {
  if (classIds.length === 0) return [];
  return prisma.assignment.findMany({
    where: {
      classId: { in: classIds },
      status: 'PUBLISHED',
    },
    orderBy: { dueAt: 'asc' },
    include: ASSIGNMENT_FULL_INCLUDE,
  });
}

export async function createAssignmentRecord(
  data: {
    ownerTutorId: string;
    classId: string;
    sourceExamId: string | null;
    title: string;
    instructions: string | null;
    subjectCode: SubjectCode;
    status: AssignmentStatus;
    targetScope: AssignmentTargetScope;
    targetStudentProfileIds: string[];
    openAt: Date | null;
    dueAt: Date;
    scheduledPublishAt: Date | null;
    publishedAt: Date | null;
    latePolicy: LateSubmissionPolicy;
    allowResubmission: boolean;
    maxPointsOverride: number | null;
    draftQuestions: ExamQuestionAuthorDTO[];
    draftAttachmentIds: string[];
    draftMaterialIds: string[];
  },
  db: TxClient = prisma,
) {
  return db.assignment.create({
    data: {
      ownerTutorId: data.ownerTutorId,
      classId: data.classId,
      sourceExamId: data.sourceExamId,
      title: data.title,
      instructions: data.instructions,
      subjectCode: data.subjectCode,
      status: data.status,
      targetScope: data.targetScope,
      openAt: data.openAt,
      dueAt: data.dueAt,
      scheduledPublishAt: data.scheduledPublishAt,
      publishedAt: data.publishedAt,
      latePolicy: data.latePolicy,
      allowResubmission: data.allowResubmission,
      maxPointsOverride: data.maxPointsOverride,
      draftQuestions: data.draftQuestions as unknown as Prisma.InputJsonValue,
      draftAttachmentIds: data.draftAttachmentIds,
      draftMaterialIds: data.draftMaterialIds,
      targets:
        data.targetScope === 'INDIVIDUAL_STUDENTS' && data.targetStudentProfileIds.length > 0
          ? {
              create: data.targetStudentProfileIds.map((studentProfileId) => ({
                studentProfileId,
              })),
            }
          : undefined,
    },
  });
}

export async function createAssignmentVersionRecord(
  data: {
    assignmentId: string;
    versionNumber: number;
    title: string;
    instructions: string | null;
    questionsSnapshot: ExamQuestionAuthorDTO[];
    attachedMaterialSnapshots: AssignmentAttachedMaterialDTO[];
    totalPoints: number;
    publishedAt: Date;
  },
  db: TxClient = prisma,
) {
  return db.assignmentVersion.create({
    data: {
      assignmentId: data.assignmentId,
      versionNumber: data.versionNumber,
      title: data.title,
      instructions: data.instructions,
      questionsSnapshot: data.questionsSnapshot as unknown as Prisma.InputJsonValue,
      attachedMaterialSnapshots:
        data.attachedMaterialSnapshots as unknown as Prisma.InputJsonValue,
      totalPoints: data.totalPoints,
      publishedAt: data.publishedAt,
    },
  });
}

export async function updateAssignmentCurrentVersion(
  assignmentId: string,
  data: {
    currentVersionId: string;
    status: AssignmentStatus;
    publishedAt: Date | null;
  },
  db: TxClient = prisma,
) {
  return db.assignment.update({
    where: { id: assignmentId },
    data: {
      currentVersionId: data.currentVersionId,
      status: data.status,
      publishedAt: data.publishedAt,
    },
  });
}

export async function upsertAssignmentExtension(data: {
  assignmentId: string;
  studentProfileId: string;
  extendedDueAt: Date;
  reason: string | null;
  grantedById: string;
}) {
  return prisma.assignmentExtension.upsert({
    where: {
      assignmentId_studentProfileId: {
        assignmentId: data.assignmentId,
        studentProfileId: data.studentProfileId,
      },
    },
    create: {
      assignmentId: data.assignmentId,
      studentProfileId: data.studentProfileId,
      extendedDueAt: data.extendedDueAt,
      reason: data.reason,
      grantedById: data.grantedById,
    },
    update: {
      extendedDueAt: data.extendedDueAt,
      reason: data.reason,
      grantedById: data.grantedById,
    },
    include: {
      studentProfile: {
        select: { id: true, fullName: true },
      },
    },
  });
}

// ============================================================================
// IDEMPOTENCY, SUBMISSIONS & GRADING REPOSITORY
// ============================================================================

export async function findIdempotencyRecord(
  actorUserId: string,
  operation: string,
  idempotencyKey: string,
  db: TxClient = prisma,
) {
  return db.idempotencyRecord.findUnique({
    where: {
      actorUserId_operation_idempotencyKey: {
        actorUserId,
        operation,
        idempotencyKey,
      },
    },
  });
}

export async function createIdempotencyRecord(
  data: {
    actorUserId: string;
    operation: string;
    idempotencyKey: string;
    requestHash: string;
    resultRef: string;
    expiresAt: Date;
  },
  db: TxClient = prisma,
) {
  return db.idempotencyRecord.create({
    data,
  });
}

export async function findSubmissionByIdFull(submissionId: string) {
  return prisma.submission.findUnique({
    where: { id: submissionId },
    include: {
      assignment: {
        include: {
          class: true,
        },
      },
      version: true,
      enrollment: {
        include: {
          studentProfile: true,
        },
      },
      studentProfile: true,
      answers: true,
      attachments: true,
    },
  });
}

export async function findSubmissionsForEnrollmentHistory(
  assignmentId: string,
  enrollmentId: string,
) {
  return prisma.submission.findMany({
    where: {
      assignmentId,
      enrollmentId,
    },
    orderBy: { attemptNumber: 'desc' },
  });
}

export async function findTutorPendingReviewSubmissions(ownerTutorId: string) {
  return prisma.submission.findMany({
    where: {
      isLatest: true,
      gradingStatus: { in: ['UNGRADED', 'PARTIALLY_GRADED'] },
      assignment: {
        ownerTutorId,
        status: 'PUBLISHED',
      },
    },
    orderBy: { submittedAt: 'desc' },
    include: {
      assignment: {
        include: {
          class: { select: { id: true, name: true, nameEn: true } },
        },
      },
      studentProfile: { select: { id: true, fullName: true } },
    },
    take: 50,
  });
}

export async function findStudentPublishedResults(studentUserId: string) {
  return prisma.submission.findMany({
    where: {
      isLatest: true,
      gradePublishedAt: { not: null },
      totalScore: { not: null },
      assignment: {
        gradesPublishedAt: { not: null },
      },
      enrollment: {
        status: 'ACTIVE',
        class: { status: 'ACTIVE' },
        studentProfile: {
          userId: studentUserId,
          status: 'ACTIVE',
        },
      },
    },
    orderBy: { gradePublishedAt: 'desc' },
    include: {
      assignment: {
        include: {
          class: { select: { id: true, name: true, nameEn: true } },
        },
      },
    },
    take: 50,
  });
}

export async function createSubmissionWithAnswers(
  data: {
    assignmentId: string;
    versionId: string;
    enrollmentId: string;
    studentProfileId: string;
    attemptNumber: number;
    source: SubmissionSource;
    enteredByUserId: string;
    timingStatus: 'ON_TIME' | 'LATE';
    gradingStatus: GradingStatus;
    submittedAt: Date;
    submissionNote: string | null;
    totalScore: number | null;
    maxPoints: number;
    overallFeedback?: string | null;
    gradedAt?: Date | null;
    gradedById?: string | null;
    answers: Array<{
      questionId: string;
      answerPayload: StudentAnswerPayload;
      isCorrect: boolean | null;
      autoGraded: boolean;
      awardedScore: number | null;
      maxPoints: number;
      feedback?: string | null;
    }>;
  },
  db: TxClient = prisma,
) {
  await db.submission.updateMany({
    where: {
      assignmentId: data.assignmentId,
      enrollmentId: data.enrollmentId,
      isLatest: true,
    },
    data: {
      isLatest: false,
    },
  });

  return db.submission.create({
    data: {
      assignmentId: data.assignmentId,
      versionId: data.versionId,
      enrollmentId: data.enrollmentId,
      studentProfileId: data.studentProfileId,
      attemptNumber: data.attemptNumber,
      isLatest: true,
      source: data.source,
      enteredByUserId: data.enteredByUserId,
      timingStatus: data.timingStatus,
      gradingStatus: data.gradingStatus,
      submittedAt: data.submittedAt,
      submissionNote: data.submissionNote,
      totalScore: data.totalScore,
      maxPoints: data.maxPoints,
      overallFeedback: data.overallFeedback ?? null,
      gradedAt: data.gradedAt ?? null,
      gradedById: data.gradedById ?? null,
      answers: {
        create: data.answers.map((ans) => ({
          questionId: ans.questionId,
          answerPayload: ans.answerPayload as unknown as Prisma.InputJsonValue,
          isCorrect: ans.isCorrect,
          autoGraded: ans.autoGraded,
          awardedScore: ans.awardedScore,
          maxPoints: ans.maxPoints,
          feedback: ans.feedback ?? null,
        })),
      },
    },
    include: {
      answers: true,
      attachments: true,
    },
  });
}

export async function recordAssessmentAuditEvent(
  data: {
    actorUserId: string;
    action: string;
    targetType: string;
    targetId: string;
    metadata?: Record<string, unknown>;
  },
  db: TxClient = prisma,
) {
  return db.auditEvent.create({
    data: {
      actorUserId: data.actorUserId,
      module: 'ASSESSMENTS',
      action: data.action,
      targetType: data.targetType,
      targetId: data.targetId,
      metadata: (data.metadata as unknown as Prisma.InputJsonValue | undefined) ?? undefined,
    },
  });
}
