import 'server-only';

import { prisma } from '@/lib/db/prisma';
import type { UserDTO } from '@/modules/accounts/contracts/auth-contract';
import { verifyTutorOwnedMaterials } from '@/modules/materials/public-api';
import type {
  AssignmentAttachedMaterialDTO,
  AssignmentExtensionDTO,
  AssignmentRosterStatsDTO,
  AssignmentStatus,
  CreateAssignmentInput,
  CreateQuickClassAssignmentInput,
  ExamQuestionAuthorDTO,
  GrantAssignmentExtensionInput,
  PublishAssignmentGradesInput,
  StudentAssignmentDetailDTO,
  StudentAssignmentListItemDTO,
  TutorAssignmentDetailDTO,
  TutorAssignmentStudentStatusRowDTO,
  TutorAssignmentSummaryDTO,
  TutorClassAssignmentItemDTO,
  UpdateAssignmentInput,
} from '../contracts/assessment-contract';
import { roundScore } from '../lib/auto-grader';
import { canAssessment } from '../lib/authorization';
import { AssessmentDomainError, toSafeAssessmentDomainError } from '../lib/errors';
import {
  buildStudentAssignmentDetailDTO,
  buildStudentAssignmentListItemDTO,
  toAssessmentAttachmentDTO,
  toDecimalNumber,
  toIsoString,
  toNullableDecimalNumber,
} from '../mappers/assessment-dto-mapper';
import * as repo from '../repositories/assessment-repository';
import {
  CreateAssignmentSchema,
  CreateQuickClassAssignmentSchema,
  GrantAssignmentExtensionSchema,
  parseAssessmentOrThrow,
  PublishAssignmentGradesSchema,
  UpdateAssignmentSchema,
} from '../validators/assessment-validators';
import { requireStudentActor, requireTutorActor } from './actor-context';
import { bindAttachmentsToOwner } from './attachment-service';
import {
  mapExamQuestionRecordToAuthorDTO,
  normalizeUpsertQuestionsToSnapshot,
  verifyQuestionMaterialReferences,
} from './exam-service';

function computeEffectiveTotalPoints(
  questions: ExamQuestionAuthorDTO[],
  maxPointsOverride: number | null | undefined,
): number {
  if (maxPointsOverride !== null && maxPointsOverride !== undefined) {
    return roundScore(maxPointsOverride);
  }
  if (questions.length > 0) {
    return roundScore(questions.reduce((acc, q) => acc + q.points, 0));
  }
  return 100;
}

async function buildMaterialSnapshotsForTutor(
  tutorId: string,
  materialIds: string[],
): Promise<AssignmentAttachedMaterialDTO[]> {
  if (materialIds.length === 0) return [];
  try {
    const verified = await verifyTutorOwnedMaterials(tutorId, materialIds);
    return verified.map((mat) => ({
      materialId: mat.id,
      title: mat.title,
      materialType: mat.materialType,
      mimeType: mat.mimeType,
      downloadUrl:
        mat.attachmentId || mat.fileName ? `/api/v1/materials/${mat.id}/download` : null,
    }));
  } catch (error) {
    throw toSafeAssessmentDomainError(error);
  }
}

async function ensureMaterialSharesForAssignmentTargets(
  params: {
    ownerTutorId: string;
    classId: string;
    targetScope: 'CLASS' | 'INDIVIDUAL_STUDENTS';
    targetStudentProfileIds: string[];
    materialIds: string[];
  },
  tx: repo.TxClient,
) {
  if (params.materialIds.length === 0) return;
  const anyTx = tx as any;
  if (!anyTx.materialShare?.findFirst || !anyTx.materialShare?.create) {
    return;
  }

  const uniqueMaterials = Array.from(new Set(params.materialIds.filter(Boolean)));
  for (const materialId of uniqueMaterials) {
    if (params.targetScope === 'CLASS') {
      const existing = await anyTx.materialShare.findFirst({
        where: {
          materialId,
          targetType: 'CLASS',
          targetClassId: params.classId,
          revokedAt: null,
        },
      });
      if (!existing) {
        await anyTx.materialShare.create({
          data: {
            materialId,
            ownerTutorId: params.ownerTutorId,
            targetType: 'CLASS',
            targetClassId: params.classId,
            targetStudentProfileId: null,
            createdById: params.ownerTutorId,
          },
        });
      }
    } else {
      for (const studentProfileId of params.targetStudentProfileIds) {
        const existing = await anyTx.materialShare.findFirst({
          where: {
            materialId,
            targetType: 'STUDENT',
            targetStudentProfileId: studentProfileId,
            revokedAt: null,
          },
        });
        if (!existing) {
          await anyTx.materialShare.create({
            data: {
              materialId,
              ownerTutorId: params.ownerTutorId,
              targetType: 'STUDENT',
              targetClassId: null,
              targetStudentProfileId: studentProfileId,
              createdById: params.ownerTutorId,
            },
          });
        }
      }
    }
  }
}

function extractQuestionsFromAssignment(assignment: any): ExamQuestionAuthorDTO[] {
  if (
    assignment.currentVersion?.questionsSnapshot &&
    Array.isArray(assignment.currentVersion.questionsSnapshot)
  ) {
    return assignment.currentVersion.questionsSnapshot as ExamQuestionAuthorDTO[];
  }
  if (assignment.draftQuestions && Array.isArray(assignment.draftQuestions)) {
    return assignment.draftQuestions as ExamQuestionAuthorDTO[];
  }
  return [];
}

function computeRosterAndStats(assignment: any): {
  rosterStatuses: TutorAssignmentStudentStatusRowDTO[];
  stats: AssignmentRosterStatsDTO;
} {
  const activeEnrollments: any[] = assignment.class?.enrollments ?? [];
  const targetSet = new Set<string>(
    (assignment.targets ?? []).map((t: any) => t.studentProfileId as string),
  );

  const scopedEnrollments =
    assignment.targetScope === 'INDIVIDUAL_STUDENTS'
      ? activeEnrollments.filter((e) => targetSet.has(e.studentProfileId))
      : activeEnrollments;

  const extensionByProfileId = new Map<string, any>();
  for (const ext of assignment.extensions ?? []) {
    extensionByProfileId.set(ext.studentProfileId, ext);
  }

  const submissionsByEnrollmentId = new Map<string, any[]>();
  for (const sub of assignment.submissions ?? []) {
    const list = submissionsByEnrollmentId.get(sub.enrollmentId) ?? [];
    list.push(sub);
    submissionsByEnrollmentId.set(sub.enrollmentId, list);
  }

  let notSubmittedCount = 0;
  let submittedOnTimeCount = 0;
  let submittedLateCount = 0;
  let ungradedCount = 0;
  let gradedCount = 0;
  let returnedForRevisionCount = 0;
  let gradesPublishedCount = 0;
  let publishedScoreSum = 0;

  const rosterStatuses: TutorAssignmentStudentStatusRowDTO[] = scopedEnrollments.map((enr) => {
    const profile = enr.studentProfile;
    const ext = extensionByProfileId.get(enr.studentProfileId);
    const effectiveDueDate: Date = ext ? ext.extendedDueAt : assignment.dueAt;
    const subs = submissionsByEnrollmentId.get(enr.id) ?? [];
    const latest = subs.find((s) => s.isLatest) ?? subs[0] ?? null;

    if (!latest) {
      notSubmittedCount += 1;
      return {
        enrollmentId: enr.id,
        studentProfileId: enr.studentProfileId,
        studentName: profile?.fullName ?? 'Student',
        hasAccount: Boolean(profile?.userId),
        effectiveDueAt: toIsoString(effectiveDueDate),
        hasExtension: Boolean(ext),
        timingStatus: 'NOT_SUBMITTED',
        gradingStatus: 'UNGRADED',
        latestSubmissionId: null,
        attemptCount: 0,
        submittedAt: null,
        source: null,
        totalScore: null,
        isGradePublished: false,
      };
    }

    if (latest.timingStatus === 'LATE') {
      submittedLateCount += 1;
    } else {
      submittedOnTimeCount += 1;
    }

    if (latest.gradingStatus === 'RETURNED_FOR_REVISION') {
      returnedForRevisionCount += 1;
    } else if (
      latest.gradingStatus === 'GRADED' ||
      latest.gradingStatus === 'AUTO_GRADED'
    ) {
      gradedCount += 1;
    } else {
      ungradedCount += 1;
    }

    const numericScore = toNullableDecimalNumber(latest.totalScore);
    const isGradePublished = Boolean(
      assignment.gradesPublishedAt &&
        latest.gradePublishedAt &&
        numericScore !== null,
    );

    if (isGradePublished && numericScore !== null) {
      gradesPublishedCount += 1;
      publishedScoreSum += numericScore;
    }

    return {
      enrollmentId: enr.id,
      studentProfileId: enr.studentProfileId,
      studentName: profile?.fullName ?? 'Student',
      hasAccount: Boolean(profile?.userId),
      effectiveDueAt: toIsoString(effectiveDueDate),
      hasExtension: Boolean(ext),
      timingStatus: latest.timingStatus,
      gradingStatus: latest.gradingStatus,
      latestSubmissionId: latest.id,
      attemptCount: subs.length,
      submittedAt: toIsoString(latest.submittedAt),
      source: latest.source,
      totalScore: numericScore,
      isGradePublished,
    };
  });

  const stats: AssignmentRosterStatsDTO = {
    assignedCount: scopedEnrollments.length,
    notSubmittedCount,
    submittedOnTimeCount,
    submittedLateCount,
    ungradedCount,
    gradedCount,
    returnedForRevisionCount,
    gradesPublishedCount,
    averagePublishedScore:
      gradesPublishedCount > 0 ? roundScore(publishedScoreSum / gradesPublishedCount) : null,
  };

  return { rosterStatuses, stats };
}

function toTutorAssignmentSummaryDTO(assignment: any): TutorAssignmentSummaryDTO {
  const { stats } = computeRosterAndStats(assignment);
  const questions = extractQuestionsFromAssignment(assignment);
  const totalPoints = assignment.currentVersion
    ? toDecimalNumber(assignment.currentVersion.totalPoints)
    : computeEffectiveTotalPoints(
        questions,
        toNullableDecimalNumber(assignment.maxPointsOverride),
      );

  const versionNumber =
    assignment.currentVersion?.versionNumber ??
    assignment.versions?.[0]?.versionNumber ??
    0;

  return {
    id: assignment.id,
    classId: assignment.classId,
    className: assignment.class?.name ?? '',
    sourceExamId: assignment.sourceExamId ?? null,
    currentVersionId: assignment.currentVersionId ?? null,
    versionNumber,
    title: assignment.title,
    subjectCode: assignment.subjectCode,
    status: assignment.status,
    targetScope: assignment.targetScope,
    openAt: assignment.openAt ? toIsoString(assignment.openAt) : null,
    dueAt: toIsoString(assignment.dueAt),
    scheduledPublishAt: assignment.scheduledPublishAt
      ? toIsoString(assignment.scheduledPublishAt)
      : null,
    publishedAt: assignment.publishedAt ? toIsoString(assignment.publishedAt) : null,
    latePolicy: assignment.latePolicy,
    allowResubmission: Boolean(assignment.allowResubmission),
    totalPoints,
    gradesPublishedAt: assignment.gradesPublishedAt
      ? toIsoString(assignment.gradesPublishedAt)
      : null,
    publishAnswerKey: Boolean(assignment.publishAnswerKey),
    stats,
    createdAt: toIsoString(assignment.createdAt),
    updatedAt: toIsoString(assignment.updatedAt),
  };
}

export async function toTutorAssignmentDetailDTO(
  assignment: any,
  actorId: string,
): Promise<TutorAssignmentDetailDTO> {
  const summary = toTutorAssignmentSummaryDTO(assignment);
  const { rosterStatuses } = computeRosterAndStats(assignment);
  const questions = extractQuestionsFromAssignment(assignment);

  let attachedMaterials: AssignmentAttachedMaterialDTO[] = [];
  if (
    assignment.currentVersion?.attachedMaterialSnapshots &&
    Array.isArray(assignment.currentVersion.attachedMaterialSnapshots)
  ) {
    attachedMaterials =
      assignment.currentVersion.attachedMaterialSnapshots as AssignmentAttachedMaterialDTO[];
  } else if (Array.isArray(assignment.draftMaterialIds) && assignment.draftMaterialIds.length > 0) {
    attachedMaterials = await buildMaterialSnapshotsForTutor(
      actorId,
      assignment.draftMaterialIds,
    ).catch(() => []);
  }

  let attachments = (assignment.currentVersion?.attachments ?? []).map(
    toAssessmentAttachmentDTO,
  );
  if (
    attachments.length === 0 &&
    Array.isArray(assignment.draftAttachmentIds) &&
    assignment.draftAttachmentIds.length > 0
  ) {
    const stagings = await repo.findAssessmentUploadStagingsByIds(
      assignment.draftAttachmentIds,
    );
    attachments = stagings
      .filter((s) => s.uploadedById === actorId)
      .map(toAssessmentAttachmentDTO);
  }

  const extensions: AssignmentExtensionDTO[] = (assignment.extensions ?? []).map((ext: any) => ({
    id: ext.id,
    assignmentId: ext.assignmentId,
    studentProfileId: ext.studentProfileId,
    studentName: ext.studentProfile?.fullName ?? 'Student',
    extendedDueAt: toIsoString(ext.extendedDueAt),
    reason: ext.reason ?? null,
    updatedAt: toIsoString(ext.updatedAt),
  }));

  return {
    ...summary,
    instructions: assignment.instructions ?? null,
    targetStudentProfileIds: (assignment.targets ?? []).map(
      (t: any) => t.studentProfileId as string,
    ),
    questions,
    attachments,
    attachedMaterials,
    extensions,
    rosterStatuses,
  };
}

// ============================================================================
// TUTOR ASSIGNMENT SERVICES
// ============================================================================

export async function listTutorAssignments(
  filters?: { classId?: string; status?: AssignmentStatus | 'ALL' },
  actorOverride?: UserDTO,
): Promise<TutorAssignmentSummaryDTO[]> {
  const actor = actorOverride ?? (await requireTutorActor());
  if (!canAssessment(actor, 'assignment:list:tutor')) {
    throw new AssessmentDomainError('FORBIDDEN');
  }

  await repo.activateDueScheduledAssignments({ ownerTutorId: actor.id });
  const assignments = await repo.findAssignmentsByTutor(actor.id, filters);
  return assignments.map(toTutorAssignmentSummaryDTO);
}

export function formatQuickAssignmentTitle(dueAt: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const day = pad(dueAt.getDate());
  const month = pad(dueAt.getMonth() + 1);
  const year = dueAt.getFullYear();
  const hours = pad(dueAt.getHours());
  const minutes = pad(dueAt.getMinutes());
  return `Bài tập ${day}/${month}/${year} ${hours}:${minutes}`;
}

export async function listClassAssignmentsForTutor(
  classId: string,
  actorOverride?: UserDTO,
): Promise<TutorClassAssignmentItemDTO[]> {
  const actor = actorOverride ?? (await requireTutorActor());
  if (!canAssessment(actor, 'assignment:list:tutor')) {
    throw new AssessmentDomainError('FORBIDDEN');
  }

  const normalizedClassId = typeof classId === 'string' ? classId.trim() : '';
  if (!normalizedClassId) {
    throw new AssessmentDomainError('VALIDATION_ERROR', {
      classId: 'CLASS_ID_REQUIRED',
    });
  }

  const ownedClass = await repo.findTutorClassWithActiveEnrollments(
    normalizedClassId,
    actor.id,
  );
  if (!ownedClass) {
    const existingClass = await prisma.class.findFirst({
      where: { id: normalizedClassId },
      select: { id: true, ownerTutorId: true },
    });
    if (existingClass && existingClass.ownerTutorId !== actor.id) {
      throw new AssessmentDomainError('FORBIDDEN');
    }
    throw new AssessmentDomainError('CLASS_NOT_FOUND');
  }

  await repo.activateDueScheduledAssignments({ ownerTutorId: actor.id });
  const assignments = await repo.findAssignmentsByTutor(actor.id, {
    classId: normalizedClassId,
  });

  return assignments.map((assignment) => {
    const { stats } = computeRosterAndStats(assignment);
    const versionAttachments = assignment.currentVersion?.attachments ?? [];
    return {
      id: assignment.id,
      classId: assignment.classId,
      title: assignment.title,
      status: assignment.status,
      dueAt: toIsoString(assignment.dueAt),
      openAt: assignment.openAt ? toIsoString(assignment.openAt) : null,
      createdAt: toIsoString(assignment.createdAt),
      publishedAt: assignment.publishedAt ? toIsoString(assignment.publishedAt) : null,
      submissionCount: stats.submittedOnTimeCount + stats.submittedLateCount,
      assignedCount: stats.assignedCount,
      attachments: versionAttachments.map((att: any) => ({
        id: att.id,
        fileName: att.fileName,
        detectedMimeType: att.detectedMimeType,
        sizeBytes: att.sizeBytes,
        downloadUrl: `/api/v1/assessments/attachments/${att.id}/download`,
      })),
    };
  });
}

export async function createQuickClassAssignment(
  input: CreateQuickClassAssignmentInput,
  actorOverride?: UserDTO,
): Promise<TutorAssignmentDetailDTO> {
  const actor = actorOverride ?? (await requireTutorActor());
  if (!canAssessment(actor, 'assignment:create')) {
    throw new AssessmentDomainError('FORBIDDEN');
  }

  const validated = parseAssessmentOrThrow(CreateQuickClassAssignmentSchema, input);

  const ownedClass = await repo.findTutorClassWithActiveEnrollments(
    validated.classId,
    actor.id,
  );
  if (!ownedClass) {
    const existingClass = await prisma.class.findFirst({
      where: { id: validated.classId },
      select: { id: true, ownerTutorId: true },
    });
    if (existingClass && existingClass.ownerTutorId !== actor.id) {
      throw new AssessmentDomainError('FORBIDDEN');
    }
    throw new AssessmentDomainError('CLASS_NOT_FOUND');
  }
  if (ownedClass.status === 'ARCHIVED') {
    throw new AssessmentDomainError('CLASS_ARCHIVED');
  }

  const uniqueAttachmentIds = Array.from(new Set(validated.attachmentIds));
  const now = new Date();
  const dueAt = new Date(validated.dueAt);
  const openAt = validated.openAt ? new Date(validated.openAt) : null;
  const generatedTitle = formatQuickAssignmentTitle(dueAt);

  const createdAssignmentId = await prisma.$transaction(async (tx) => {
    const assignment = await repo.createAssignmentRecord(
      {
        ownerTutorId: actor.id,
        classId: ownedClass.id,
        sourceExamId: null,
        title: generatedTitle,
        instructions: null,
        subjectCode: ownedClass.subject,
        status: 'PUBLISHED',
        targetScope: 'CLASS',
        targetStudentProfileIds: [],
        openAt,
        dueAt,
        scheduledPublishAt: null,
        publishedAt: now,
        latePolicy: 'ALLOW_LATE',
        allowResubmission: true,
        maxPointsOverride: null,
        draftQuestions: [],
        draftAttachmentIds: [],
        draftMaterialIds: [],
      },
      tx,
    );

    const version = await repo.createAssignmentVersionRecord(
      {
        assignmentId: assignment.id,
        versionNumber: 1,
        title: generatedTitle,
        instructions: null,
        questionsSnapshot: [],
        attachedMaterialSnapshots: [],
        totalPoints: 100,
        publishedAt: now,
      },
      tx,
    );

    await bindAttachmentsToOwner(
      {
        actorUserId: actor.id,
        attachmentIds: uniqueAttachmentIds,
        ownerType: 'ASSIGNMENT_VERSION',
        ownerId: version.id,
        allowedPurposes: ['ASSIGNMENT'],
      },
      tx,
    );

    await repo.updateAssignmentCurrentVersion(
      assignment.id,
      {
        currentVersionId: version.id,
        status: 'PUBLISHED',
        publishedAt: now,
      },
      tx,
    );

    return assignment.id;
  });

  const hydrated = await repo.findAssignmentByIdFull(createdAssignmentId, actor.id);
  if (!hydrated) {
    throw new AssessmentDomainError('INTERNAL_ERROR');
  }
  return toTutorAssignmentDetailDTO(hydrated, actor.id);
}

export async function getTutorAssignmentDetail(
  assignmentId: string,
  actorOverride?: UserDTO,
): Promise<TutorAssignmentDetailDTO | null> {
  const actor = actorOverride ?? (await requireTutorActor());
  await repo.activateDueScheduledAssignments({
    ownerTutorId: actor.id,
    assignmentId,
  });

  const assignment = await repo.findAssignmentByIdFull(assignmentId, actor.id);
  if (!assignment) {
    return null;
  }

  if (!canAssessment(actor, 'assignment:read:tutor', { ownerTutorId: assignment.ownerTutorId })) {
    throw new AssessmentDomainError('FORBIDDEN');
  }

  return toTutorAssignmentDetailDTO(assignment, actor.id);
}

export async function createTutorAssignment(
  input: CreateAssignmentInput,
  actorOverride?: UserDTO,
): Promise<TutorAssignmentDetailDTO> {
  const actor = actorOverride ?? (await requireTutorActor());
  if (!canAssessment(actor, 'assignment:create')) {
    throw new AssessmentDomainError('FORBIDDEN');
  }

  const validated = parseAssessmentOrThrow(CreateAssignmentSchema, input);

  const ownedClass = await repo.findTutorClassWithActiveEnrollments(validated.classId, actor.id);
  if (!ownedClass) {
    throw new AssessmentDomainError('CLASS_NOT_FOUND');
  }
  if (ownedClass.status === 'ARCHIVED') {
    throw new AssessmentDomainError('CLASS_ARCHIVED');
  }

  const activeProfileSet = new Set(ownedClass.enrollments.map((e) => e.studentProfileId));
  const uniqueTargetIds = Array.from(new Set(validated.targetStudentProfileIds ?? []));
  if (validated.targetScope === 'INDIVIDUAL_STUDENTS') {
    for (const profileId of uniqueTargetIds) {
      if (!activeProfileSet.has(profileId)) {
        throw new AssessmentDomainError('ENROLLMENT_INACTIVE', {
          targetStudentProfileIds: 'STUDENT_NOT_ACTIVELY_ENROLLED_IN_CLASS',
        });
      }
    }
  }

  let questionsSnapshot: ExamQuestionAuthorDTO[] = [];
  if (validated.sourceExamId) {
    const exam = await repo.findExamById(validated.sourceExamId, actor.id);
    if (!exam) {
      throw new AssessmentDomainError('EXAM_NOT_FOUND');
    }
    if (exam.status === 'ARCHIVED') {
      throw new AssessmentDomainError('EXAM_ARCHIVED');
    }
    questionsSnapshot = structuredClone(exam.questions.map(mapExamQuestionRecordToAuthorDTO));
  }

  if (validated.customQuestions && validated.customQuestions.length > 0) {
    await verifyQuestionMaterialReferences(actor.id, validated.customQuestions);
    questionsSnapshot = normalizeUpsertQuestionsToSnapshot(validated.customQuestions);
  }

  const uniqueMaterialIds = Array.from(new Set(validated.attachedMaterialIds ?? []));
  const materialSnapshots = await buildMaterialSnapshotsForTutor(actor.id, uniqueMaterialIds);
  const uniqueAttachmentIds = Array.from(new Set(validated.attachmentIds ?? []));

  const now = new Date();
  const openAt = validated.openAt ? new Date(validated.openAt) : null;
  const dueAt = new Date(validated.dueAt);
  const scheduledPublishAt = validated.scheduledPublishAt
    ? new Date(validated.scheduledPublishAt)
    : null;

  let initialStatus: AssignmentStatus = 'DRAFT';
  if (validated.publishNow || (scheduledPublishAt && scheduledPublishAt <= now)) {
    initialStatus = 'PUBLISHED';
  } else if (scheduledPublishAt && scheduledPublishAt > now) {
    initialStatus = 'SCHEDULED';
  }

  const shouldCreateVersionNow =
    initialStatus === 'PUBLISHED' || initialStatus === 'SCHEDULED';

  const allReferencedMaterialIds = [
    ...uniqueMaterialIds,
    ...questionsSnapshot
      .map((q) => q.metadata?.materialId)
      .filter((id): id is string => Boolean(id)),
  ];

  const createdAssignmentId = await prisma.$transaction(async (tx) => {
    const assignment = await repo.createAssignmentRecord(
      {
        ownerTutorId: actor.id,
        classId: ownedClass.id,
        sourceExamId: validated.sourceExamId ?? null,
        title: validated.title,
        instructions: validated.instructions ?? null,
        subjectCode: ownedClass.subject,
        status: initialStatus,
        targetScope: validated.targetScope,
        targetStudentProfileIds: uniqueTargetIds,
        openAt,
        dueAt,
        scheduledPublishAt,
        publishedAt: initialStatus === 'PUBLISHED' ? now : null,
        latePolicy: validated.latePolicy,
        allowResubmission: validated.allowResubmission,
        maxPointsOverride: validated.maxPointsOverride ?? null,
        draftQuestions: questionsSnapshot,
        draftAttachmentIds: shouldCreateVersionNow ? [] : uniqueAttachmentIds,
        draftMaterialIds: uniqueMaterialIds,
      },
      tx,
    );

    if (shouldCreateVersionNow) {
      const totalPoints = computeEffectiveTotalPoints(
        questionsSnapshot,
        validated.maxPointsOverride,
      );
      const version = await repo.createAssignmentVersionRecord(
        {
          assignmentId: assignment.id,
          versionNumber: 1,
          title: validated.title,
          instructions: validated.instructions ?? null,
          questionsSnapshot,
          attachedMaterialSnapshots: materialSnapshots,
          totalPoints,
          publishedAt: initialStatus === 'PUBLISHED' ? now : scheduledPublishAt ?? now,
        },
        tx,
      );

      if (uniqueAttachmentIds.length > 0) {
        await bindAttachmentsToOwner(
          {
            actorUserId: actor.id,
            attachmentIds: uniqueAttachmentIds,
            ownerType: 'ASSIGNMENT_VERSION',
            ownerId: version.id,
            allowedPurposes: ['ASSIGNMENT'],
          },
          tx,
        );
      }

      await ensureMaterialSharesForAssignmentTargets(
        {
          ownerTutorId: actor.id,
          classId: ownedClass.id,
          targetScope: validated.targetScope,
          targetStudentProfileIds: uniqueTargetIds,
          materialIds: allReferencedMaterialIds,
        },
        tx,
      );

      await repo.updateAssignmentCurrentVersion(
        assignment.id,
        {
          currentVersionId: version.id,
          status: initialStatus,
          publishedAt: initialStatus === 'PUBLISHED' ? now : null,
        },
        tx,
      );
    }

    return assignment.id;
  });

  const hydrated = await repo.findAssignmentByIdFull(createdAssignmentId, actor.id);
  if (!hydrated) {
    throw new AssessmentDomainError('INTERNAL_ERROR');
  }
  return toTutorAssignmentDetailDTO(hydrated, actor.id);
}

export async function updateTutorAssignment(
  assignmentId: string,
  input: UpdateAssignmentInput,
  actorOverride?: UserDTO,
): Promise<TutorAssignmentDetailDTO> {
  const actor = actorOverride ?? (await requireTutorActor());
  const existing = await repo.findAssignmentByIdFull(assignmentId, actor.id);
  if (!existing) {
    throw new AssessmentDomainError('ASSIGNMENT_NOT_FOUND');
  }
  if (existing.status === 'ARCHIVED') {
    throw new AssessmentDomainError('ASSIGNMENT_ARCHIVED');
  }

  if (
    !canAssessment(actor, 'assignment:update', {
      ownerTutorId: existing.ownerTutorId,
      assignmentStatus: existing.status,
    })
  ) {
    throw new AssessmentDomainError('FORBIDDEN');
  }

  const validated = parseAssessmentOrThrow(UpdateAssignmentSchema, input);

  // Publishing fixes question content and scoring rules per EXM-01
  if (
    existing.status === 'PUBLISHED' &&
    (validated.customQuestions !== undefined ||
      validated.sourceExamId !== undefined ||
      validated.maxPointsOverride !== undefined)
  ) {
    throw new AssessmentDomainError('ASSIGNMENT_ALREADY_PUBLISHED');
  }

  const nextOpenAt =
    validated.openAt !== undefined
      ? validated.openAt
        ? new Date(validated.openAt)
        : null
      : existing.openAt;
  const nextDueAt = validated.dueAt ? new Date(validated.dueAt) : existing.dueAt;

  if (nextOpenAt && nextOpenAt > nextDueAt) {
    throw new AssessmentDomainError('VALIDATION_ERROR', {
      openAt: 'OPEN_AT_MUST_PRECEDE_DUE_AT',
    });
  }

  const nextTargetScope = validated.targetScope ?? existing.targetScope;
  let nextTargetProfileIds =
    validated.targetStudentProfileIds ??
    existing.targets.map((t) => t.studentProfileId);

  if (nextTargetScope === 'INDIVIDUAL_STUDENTS') {
    if (nextTargetProfileIds.length === 0) {
      throw new AssessmentDomainError('VALIDATION_ERROR', {
        targetStudentProfileIds: 'TARGET_STUDENTS_REQUIRED',
      });
    }
    const activeProfileSet = new Set(
      (existing.class?.enrollments ?? []).map((e) => e.studentProfileId),
    );
    nextTargetProfileIds = Array.from(new Set(nextTargetProfileIds));
    for (const profileId of nextTargetProfileIds) {
      if (!activeProfileSet.has(profileId)) {
        throw new AssessmentDomainError('ENROLLMENT_INACTIVE', {
          targetStudentProfileIds: 'STUDENT_NOT_ACTIVELY_ENROLLED_IN_CLASS',
        });
      }
    }
  } else {
    nextTargetProfileIds = [];
  }

  let nextQuestions = extractQuestionsFromAssignment(existing);
  if (validated.sourceExamId !== undefined) {
    if (validated.sourceExamId) {
      const exam = await repo.findExamById(validated.sourceExamId, actor.id);
      if (!exam) throw new AssessmentDomainError('EXAM_NOT_FOUND');
      if (exam.status === 'ARCHIVED') throw new AssessmentDomainError('EXAM_ARCHIVED');
      nextQuestions = structuredClone(exam.questions.map(mapExamQuestionRecordToAuthorDTO));
    } else {
      nextQuestions = [];
    }
  }
  if (validated.customQuestions !== undefined) {
    await verifyQuestionMaterialReferences(actor.id, validated.customQuestions);
    nextQuestions = normalizeUpsertQuestionsToSnapshot(validated.customQuestions);
  }

  const nextMaterialIds =
    validated.attachedMaterialIds !== undefined
      ? Array.from(new Set(validated.attachedMaterialIds))
      : existing.draftMaterialIds;

  if (validated.attachedMaterialIds !== undefined) {
    await buildMaterialSnapshotsForTutor(actor.id, nextMaterialIds);
  }

  const nextScheduledAt =
    validated.scheduledPublishAt !== undefined
      ? validated.scheduledPublishAt
        ? new Date(validated.scheduledPublishAt)
        : null
      : existing.scheduledPublishAt;

  await prisma.$transaction(async (tx) => {
    if (validated.targetScope !== undefined || validated.targetStudentProfileIds !== undefined) {
      await tx.assignmentTarget.deleteMany({
        where: { assignmentId: existing.id },
      });
      if (nextTargetScope === 'INDIVIDUAL_STUDENTS' && nextTargetProfileIds.length > 0) {
        await tx.assignmentTarget.createMany({
          data: nextTargetProfileIds.map((studentProfileId) => ({
            assignmentId: existing.id,
            studentProfileId,
          })),
        });
      }
    }

    await tx.assignment.update({
      where: {
        id: existing.id,
        ownerTutorId: actor.id,
      },
      data: {
        ...(validated.title !== undefined ? { title: validated.title } : {}),
        ...(validated.instructions !== undefined ? { instructions: validated.instructions } : {}),
        ...(validated.sourceExamId !== undefined ? { sourceExamId: validated.sourceExamId } : {}),
        targetScope: nextTargetScope,
        openAt: nextOpenAt,
        dueAt: nextDueAt,
        scheduledPublishAt: nextScheduledAt,
        ...(validated.latePolicy !== undefined ? { latePolicy: validated.latePolicy } : {}),
        ...(validated.allowResubmission !== undefined
          ? { allowResubmission: validated.allowResubmission }
          : {}),
        ...(validated.maxPointsOverride !== undefined
          ? { maxPointsOverride: validated.maxPointsOverride }
          : {}),
        ...(existing.status !== 'PUBLISHED'
          ? {
              draftQuestions: nextQuestions as any,
              draftMaterialIds: nextMaterialIds,
              ...(validated.attachmentIds !== undefined
                ? { draftAttachmentIds: Array.from(new Set(validated.attachmentIds)) }
                : {}),
            }
          : {}),
      },
    });
  });

  const hydrated = await repo.findAssignmentByIdFull(existing.id, actor.id);
  if (!hydrated) {
    throw new AssessmentDomainError('INTERNAL_ERROR');
  }
  return toTutorAssignmentDetailDTO(hydrated, actor.id);
}

export async function publishTutorAssignment(
  assignmentId: string,
  actorOverride?: UserDTO,
): Promise<TutorAssignmentDetailDTO> {
  const actor = actorOverride ?? (await requireTutorActor());
  const existing = await repo.findAssignmentByIdFull(assignmentId, actor.id);
  if (!existing) {
    throw new AssessmentDomainError('ASSIGNMENT_NOT_FOUND');
  }
  if (existing.status === 'ARCHIVED') {
    throw new AssessmentDomainError('ASSIGNMENT_ARCHIVED');
  }
  if (existing.status === 'PUBLISHED') {
    throw new AssessmentDomainError('ASSIGNMENT_ALREADY_PUBLISHED');
  }
  if (existing.class?.status === 'ARCHIVED') {
    throw new AssessmentDomainError('CLASS_ARCHIVED');
  }

  if (
    !canAssessment(actor, 'assignment:publish', {
      ownerTutorId: existing.ownerTutorId,
      assignmentStatus: existing.status,
    })
  ) {
    throw new AssessmentDomainError('FORBIDDEN');
  }

  const now = new Date();
  let questionsSnapshot = extractQuestionsFromAssignment(existing);
  if (questionsSnapshot.length === 0 && existing.sourceExamId) {
    const exam = await repo.findExamById(existing.sourceExamId, actor.id);
    if (!exam) throw new AssessmentDomainError('EXAM_NOT_FOUND');
    if (exam.status === 'ARCHIVED') throw new AssessmentDomainError('EXAM_ARCHIVED');
    questionsSnapshot = structuredClone(exam.questions.map(mapExamQuestionRecordToAuthorDTO));
  }

  const materialIds = existing.draftMaterialIds ?? [];
  const materialSnapshots = await buildMaterialSnapshotsForTutor(actor.id, materialIds);
  const allReferencedMaterialIds = [
    ...materialIds,
    ...questionsSnapshot
      .map((q) => q.metadata?.materialId)
      .filter((id): id is string => Boolean(id)),
  ];

  await prisma.$transaction(async (tx) => {
    // If already had a pre-built scheduled version and no submissions yet, we can either promote it or create next version
    if (existing.currentVersionId && existing.status === 'SCHEDULED') {
      await ensureMaterialSharesForAssignmentTargets(
        {
          ownerTutorId: actor.id,
          classId: existing.classId,
          targetScope: existing.targetScope,
          targetStudentProfileIds: existing.targets.map((t) => t.studentProfileId),
          materialIds: allReferencedMaterialIds,
        },
        tx,
      );
      await repo.updateAssignmentCurrentVersion(
        existing.id,
        {
          currentVersionId: existing.currentVersionId,
          status: 'PUBLISHED',
          publishedAt: now,
        },
        tx,
      );
      return;
    }

    const nextVersionNumber = (existing.versions?.[0]?.versionNumber ?? 0) + 1;
    const totalPoints = computeEffectiveTotalPoints(
      questionsSnapshot,
      toNullableDecimalNumber(existing.maxPointsOverride),
    );

    const version = await repo.createAssignmentVersionRecord(
      {
        assignmentId: existing.id,
        versionNumber: nextVersionNumber,
        title: existing.title,
        instructions: existing.instructions ?? null,
        questionsSnapshot,
        attachedMaterialSnapshots: materialSnapshots,
        totalPoints,
        publishedAt: now,
      },
      tx,
    );

    if ((existing.draftAttachmentIds ?? []).length > 0) {
      await bindAttachmentsToOwner(
        {
          actorUserId: actor.id,
          attachmentIds: existing.draftAttachmentIds,
          ownerType: 'ASSIGNMENT_VERSION',
          ownerId: version.id,
          allowedPurposes: ['ASSIGNMENT'],
        },
        tx,
      );
    }

    await ensureMaterialSharesForAssignmentTargets(
      {
        ownerTutorId: actor.id,
        classId: existing.classId,
        targetScope: existing.targetScope,
        targetStudentProfileIds: existing.targets.map((t) => t.studentProfileId),
        materialIds: allReferencedMaterialIds,
      },
      tx,
    );

    await tx.assignment.update({
      where: { id: existing.id },
      data: {
        currentVersionId: version.id,
        status: 'PUBLISHED',
        publishedAt: now,
        draftAttachmentIds: [],
      },
    });

    if (typeof (tx as any).outboxEvent?.create === 'function') {
      await tx.outboxEvent.create({
        data: {
          topic: 'ASSIGNMENT_PUBLISHED',
          aggregateType: 'Assignment',
          aggregateId: existing.id,
          payload: {
            assignmentId: existing.id,
            versionId: version.id,
            ownerTutorId: actor.id,
            classId: existing.classId,
            title: version.title,
            dueAt: existing.dueAt.toISOString(),
            targetScope: existing.targetScope,
            targetStudentProfileIds: existing.targets.map(
              (t) => t.studentProfileId,
            ),
          },
        },
      });
    }
  });

  const hydrated = await repo.findAssignmentByIdFull(existing.id, actor.id);
  if (!hydrated) {
    throw new AssessmentDomainError('INTERNAL_ERROR');
  }
  return toTutorAssignmentDetailDTO(hydrated, actor.id);
}

export async function duplicateTutorAssignment(
  assignmentId: string,
  actorOverride?: UserDTO,
): Promise<TutorAssignmentDetailDTO> {
  const actor = actorOverride ?? (await requireTutorActor());
  const existing = await repo.findAssignmentByIdFull(assignmentId, actor.id);
  if (!existing) {
    throw new AssessmentDomainError('ASSIGNMENT_NOT_FOUND');
  }
  if (existing.class?.status === 'ARCHIVED') {
    throw new AssessmentDomainError('CLASS_ARCHIVED');
  }
  if (!canAssessment(actor, 'assignment:duplicate', { ownerTutorId: existing.ownerTutorId })) {
    throw new AssessmentDomainError('FORBIDDEN');
  }

  const questionsSnapshot = structuredClone(extractQuestionsFromAssignment(existing));
  const targetStudentIds = existing.targets.map((t) => t.studentProfileId);
  const existingAttachmentIds = (existing.currentVersion?.attachments ?? []).map((a) => a.id);

  const created = await repo.createAssignmentRecord({
    ownerTutorId: actor.id,
    classId: existing.classId,
    sourceExamId: existing.sourceExamId,
    title: `${existing.title} (Copy)`,
    instructions: existing.instructions,
    subjectCode: existing.subjectCode,
    status: 'DRAFT',
    targetScope: existing.targetScope,
    targetStudentProfileIds: targetStudentIds,
    openAt: existing.openAt,
    dueAt: existing.dueAt,
    scheduledPublishAt: null,
    publishedAt: null,
    latePolicy: existing.latePolicy,
    allowResubmission: existing.allowResubmission,
    maxPointsOverride: toNullableDecimalNumber(existing.maxPointsOverride),
    draftQuestions: questionsSnapshot,
    draftAttachmentIds:
      existingAttachmentIds.length > 0 ? existingAttachmentIds : existing.draftAttachmentIds,
    draftMaterialIds: existing.draftMaterialIds,
  });

  const hydrated = await repo.findAssignmentByIdFull(created.id, actor.id);
  if (!hydrated) {
    throw new AssessmentDomainError('INTERNAL_ERROR');
  }
  return toTutorAssignmentDetailDTO(hydrated, actor.id);
}

export async function archiveTutorAssignment(
  assignmentId: string,
  actorOverride?: UserDTO,
): Promise<TutorAssignmentSummaryDTO> {
  const actor = actorOverride ?? (await requireTutorActor());
  const existing = await repo.findAssignmentByIdFull(assignmentId, actor.id);
  if (!existing) {
    throw new AssessmentDomainError('ASSIGNMENT_NOT_FOUND');
  }
  if (!canAssessment(actor, 'assignment:archive', { ownerTutorId: existing.ownerTutorId })) {
    throw new AssessmentDomainError('FORBIDDEN');
  }

  await prisma.assignment.update({
    where: { id: existing.id, ownerTutorId: actor.id },
    data: {
      status: 'ARCHIVED',
      archivedAt: new Date(),
    },
  });

  const hydrated = await repo.findAssignmentByIdFull(existing.id, actor.id);
  if (!hydrated) {
    throw new AssessmentDomainError('INTERNAL_ERROR');
  }
  return toTutorAssignmentSummaryDTO(hydrated);
}

export async function grantStudentAssignmentExtension(
  assignmentId: string,
  studentProfileId: string,
  input: GrantAssignmentExtensionInput,
  actorOverride?: UserDTO,
): Promise<AssignmentExtensionDTO> {
  const actor = actorOverride ?? (await requireTutorActor());
  const existing = await repo.findAssignmentByIdFull(assignmentId, actor.id);
  if (!existing) {
    throw new AssessmentDomainError('ASSIGNMENT_NOT_FOUND');
  }
  if (existing.status === 'ARCHIVED') {
    throw new AssessmentDomainError('ASSIGNMENT_ARCHIVED');
  }
  if (
    !canAssessment(actor, 'assignment:grant_extension', {
      ownerTutorId: existing.ownerTutorId,
      assignmentStatus: existing.status,
    })
  ) {
    throw new AssessmentDomainError('FORBIDDEN');
  }

  const validated = parseAssessmentOrThrow(GrantAssignmentExtensionSchema, input);
  const extendedDueAt = new Date(validated.extendedDueAt);
  if (existing.openAt && extendedDueAt < existing.openAt) {
    throw new AssessmentDomainError('VALIDATION_ERROR', {
      extendedDueAt: 'EXTENDED_DUE_MUST_FOLLOW_OPEN_AT',
    });
  }

  const enrollment = await repo.findActiveEnrollmentByClassAndProfile(
    existing.classId,
    studentProfileId,
  );
  if (!enrollment) {
    throw new AssessmentDomainError('STUDENT_PROFILE_NOT_FOUND');
  }

  const extension = await repo.upsertAssignmentExtension({
    assignmentId: existing.id,
    studentProfileId,
    extendedDueAt,
    reason: validated.reason ?? null,
    grantedById: actor.id,
  });

  return {
    id: extension.id,
    assignmentId: extension.assignmentId,
    studentProfileId: extension.studentProfileId,
    studentName: extension.studentProfile.fullName,
    extendedDueAt: toIsoString(extension.extendedDueAt),
    reason: extension.reason ?? null,
    updatedAt: toIsoString(extension.updatedAt),
  };
}

export async function publishAssignmentGrades(
  assignmentId: string,
  input: PublishAssignmentGradesInput,
  actorOverride?: UserDTO,
): Promise<TutorAssignmentDetailDTO> {
  const actor = actorOverride ?? (await requireTutorActor());
  const existing = await repo.findAssignmentByIdFull(assignmentId, actor.id);
  if (!existing) {
    throw new AssessmentDomainError('ASSIGNMENT_NOT_FOUND');
  }
  if (existing.status === 'ARCHIVED') {
    throw new AssessmentDomainError('ASSIGNMENT_ARCHIVED');
  }
  if (!existing.currentVersionId) {
    throw new AssessmentDomainError('ASSIGNMENT_NOT_OPEN');
  }

  if (
    !canAssessment(actor, 'assignment:publish_grades', {
      ownerTutorId: existing.ownerTutorId,
      assignmentStatus: existing.status,
    })
  ) {
    throw new AssessmentDomainError('FORBIDDEN');
  }

  const validated = parseAssessmentOrThrow(PublishAssignmentGradesSchema, input);
  const now = new Date();
  const scopedEnrollmentIds =
    validated.enrollmentIds && validated.enrollmentIds.length > 0
      ? new Set(validated.enrollmentIds)
      : null;

  const eligibleLatestSubmissionIds = existing.submissions
    .filter((sub) => {
      if (!sub.isLatest) return false;
      if (sub.totalScore === null || sub.totalScore === undefined) return false;
      if (
        sub.gradingStatus !== 'GRADED' &&
        sub.gradingStatus !== 'AUTO_GRADED'
      ) {
        return false;
      }
      if (scopedEnrollmentIds && !scopedEnrollmentIds.has(sub.enrollmentId)) {
        return false;
      }
      return true;
    })
    .map((sub) => sub.id);

  await prisma.$transaction(async (tx) => {
    if (eligibleLatestSubmissionIds.length > 0) {
      await tx.submission.updateMany({
        where: {
          id: { in: eligibleLatestSubmissionIds },
        },
        data: {
          gradePublishedAt: now,
        },
      });
    }

    await tx.assignment.update({
      where: { id: existing.id, ownerTutorId: actor.id },
      data: {
        gradesPublishedAt: existing.gradesPublishedAt ?? now,
        publishAnswerKey: validated.publishAnswerKey,
      },
    });

    await repo.recordAssessmentAuditEvent(
      {
        actorUserId: actor.id,
        action: 'PUBLISH_ASSIGNMENT_GRADES',
        targetType: 'ASSIGNMENT',
        targetId: existing.id,
        metadata: {
          publishAnswerKey: validated.publishAnswerKey,
          publishedSubmissionCount: eligibleLatestSubmissionIds.length,
        },
      },
      tx,
    );

    if (
      eligibleLatestSubmissionIds.length > 0 &&
      typeof (tx as any).outboxEvent?.create === 'function'
    ) {
      await tx.outboxEvent.create({
        data: {
          topic: 'GRADES_PUBLISHED',
          aggregateType: 'Assignment',
          aggregateId: existing.id,
          payload: {
            assignmentId: existing.id,
            ownerTutorId: actor.id,
            classId: existing.classId,
            title: existing.currentVersion?.title ?? existing.title,
            submissionIds: eligibleLatestSubmissionIds,
          },
        },
      });
    }
  });

  const hydrated = await repo.findAssignmentByIdFull(existing.id, actor.id);
  if (!hydrated) {
    throw new AssessmentDomainError('INTERNAL_ERROR');
  }
  return toTutorAssignmentDetailDTO(hydrated, actor.id);
}

// ============================================================================
// STUDENT ASSIGNMENT SERVICES (04-028, 04-031; 04-029 PARENT BLOCKED)
// ============================================================================

export async function listStudentAssignments(
  filters?: { classId?: string },
  actorOverride?: UserDTO,
): Promise<StudentAssignmentListItemDTO[]> {
  const actor = actorOverride ?? (await requireStudentActor());
  if (!canAssessment(actor, 'assignment:list:student')) {
    throw new AssessmentDomainError('FORBIDDEN');
  }

  const enrollments = await repo.findActiveStudentEnrollmentsByUser(actor.id);
  if (enrollments.length === 0) {
    return [];
  }

  const enrollmentByClassId = new Map(enrollments.map((e) => [e.classId, e]));
  const scopedClassIds = filters?.classId
    ? enrollmentByClassId.has(filters.classId)
      ? [filters.classId]
      : []
    : Array.from(enrollmentByClassId.keys());

  if (scopedClassIds.length === 0) {
    return [];
  }

  await repo.activateDueScheduledAssignments({ classIds: scopedClassIds });
  const publishedAssignments = await repo.findPublishedAssignmentsForClasses(scopedClassIds);

  const now = new Date();
  const result: StudentAssignmentListItemDTO[] = [];

  for (const assignment of publishedAssignments) {
    if (!assignment.currentVersion) continue;
    const enrollment = enrollmentByClassId.get(assignment.classId);
    if (!enrollment) continue;

    const isTargeted =
      assignment.targetScope === 'CLASS' ||
      assignment.targets.some((t) => t.studentProfileId === enrollment.studentProfileId);
    if (!isTargeted) continue;

    const ext = assignment.extensions.find(
      (e) => e.studentProfileId === enrollment.studentProfileId,
    );
    const mySubmissions = assignment.submissions.filter(
      (s) => s.enrollmentId === enrollment.id,
    );

    const tutorName =
      enrollment.class.ownerTutor?.name ??
      enrollment.class.ownerTutor?.username ??
      'Tutor';

    result.push(
      buildStudentAssignmentListItemDTO({
        assignment: {
          id: assignment.id,
          classId: assignment.classId,
          className: enrollment.class.name,
          tutorName,
          subjectCode: assignment.subjectCode,
          title: assignment.currentVersion.title,
          instructions: assignment.currentVersion.instructions,
          openAt: assignment.openAt,
          dueAt: assignment.dueAt,
          latePolicy: assignment.latePolicy,
          allowResubmission: assignment.allowResubmission,
          gradesPublishedAt: assignment.gradesPublishedAt,
          publishAnswerKey: assignment.publishAnswerKey,
        },
        version: {
          totalPoints: assignment.currentVersion.totalPoints,
          questionsSnapshot:
            (assignment.currentVersion.questionsSnapshot as unknown as ExamQuestionAuthorDTO[]) ??
            [],
          attachedMaterialSnapshots:
            (assignment.currentVersion
              .attachedMaterialSnapshots as unknown as AssignmentAttachedMaterialDTO[]) ?? [],
          attachments: assignment.currentVersion.attachments ?? [],
        },
        studentProfileId: enrollment.studentProfileId,
        extensionDueAt: ext?.extendedDueAt ?? null,
        submissionsDesc: mySubmissions.map((sub) => ({
          id: sub.id,
          attemptNumber: sub.attemptNumber,
          isLatest: sub.isLatest,
          source: sub.source,
          timingStatus: sub.timingStatus as 'ON_TIME' | 'LATE',
          gradingStatus: sub.gradingStatus,
          submittedAt: sub.submittedAt,
          submissionNote: sub.submissionNote,
          totalScore: sub.totalScore,
          overallFeedback: sub.overallFeedback,
          gradePublishedAt: sub.gradePublishedAt,
          attachments: sub.attachments ?? [],
          answers: (sub.answers ?? []).map((ans) => ({
            questionId: ans.questionId,
            answerPayload: ans.answerPayload as any,
            isCorrect: ans.isCorrect,
            awardedScore: ans.awardedScore,
            feedback: ans.feedback,
          })),
        })),
        now,
      }),
    );
  }

  return result;
}

export async function getStudentAssignmentDetail(
  assignmentId: string,
  actorOverride?: UserDTO,
): Promise<StudentAssignmentDetailDTO | null> {
  const actor = actorOverride ?? (await requireStudentActor());
  if (!canAssessment(actor, 'assignment:list:student')) {
    throw new AssessmentDomainError('FORBIDDEN');
  }

  await repo.activateDueScheduledAssignments({ assignmentId });
  const assignment = await repo.findAssignmentByIdFull(assignmentId);
  if (!assignment || !assignment.currentVersion) {
    throw new AssessmentDomainError('FORBIDDEN');
  }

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
    !classEnrollment ||
    !canAssessment(actor, 'assignment:read:student', {
      ownerTutorId: assignment.ownerTutorId,
      assignmentStatus: assignment.status,
      hasActiveEnrollment: true,
      isTargetedStudent: isTargeted,
    })
  ) {
    throw new AssessmentDomainError('FORBIDDEN');
  }

  const now = new Date();
  if (assignment.openAt && now < assignment.openAt) {
    throw new AssessmentDomainError('ASSIGNMENT_NOT_OPEN');
  }

  const ext = assignment.extensions.find(
    (e) => e.studentProfileId === classEnrollment.studentProfileId,
  );
  const mySubmissions = assignment.submissions.filter(
    (s) => s.enrollmentId === classEnrollment.id,
  );

  const tutorName =
    classEnrollment.class.ownerTutor?.name ??
    classEnrollment.class.ownerTutor?.username ??
    'Tutor';

  return buildStudentAssignmentDetailDTO({
    assignment: {
      id: assignment.id,
      classId: assignment.classId,
      className: classEnrollment.class.name,
      tutorName,
      subjectCode: assignment.subjectCode,
      title: assignment.currentVersion.title,
      instructions: assignment.currentVersion.instructions,
      openAt: assignment.openAt,
      dueAt: assignment.dueAt,
      latePolicy: assignment.latePolicy,
      allowResubmission: assignment.allowResubmission,
      gradesPublishedAt: assignment.gradesPublishedAt,
      publishAnswerKey: assignment.publishAnswerKey,
    },
    version: {
      totalPoints: assignment.currentVersion.totalPoints,
      questionsSnapshot:
        (assignment.currentVersion.questionsSnapshot as unknown as ExamQuestionAuthorDTO[]) ?? [],
      attachedMaterialSnapshots:
        (assignment.currentVersion
          .attachedMaterialSnapshots as unknown as AssignmentAttachedMaterialDTO[]) ?? [],
      attachments: assignment.currentVersion.attachments ?? [],
    },
    studentProfileId: classEnrollment.studentProfileId,
    extensionDueAt: ext?.extendedDueAt ?? null,
    submissionsDesc: mySubmissions.map((sub) => ({
      id: sub.id,
      attemptNumber: sub.attemptNumber,
      isLatest: sub.isLatest,
      source: sub.source,
      timingStatus: sub.timingStatus as 'ON_TIME' | 'LATE',
      gradingStatus: sub.gradingStatus,
      submittedAt: sub.submittedAt,
      submissionNote: sub.submissionNote,
      totalScore: sub.totalScore,
      overallFeedback: sub.overallFeedback,
      gradePublishedAt: sub.gradePublishedAt,
      attachments: sub.attachments ?? [],
      answers: (sub.answers ?? []).map((ans) => ({
        questionId: ans.questionId,
        answerPayload: ans.answerPayload as any,
        isCorrect: ans.isCorrect,
        awardedScore: ans.awardedScore,
        feedback: ans.feedback,
      })),
    })),
    now,
  });
}
