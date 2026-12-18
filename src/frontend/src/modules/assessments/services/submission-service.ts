import 'server-only';

import crypto from 'node:crypto';
import { prisma } from '@/lib/db/prisma';
import type { UserDTO } from '@/modules/accounts/contracts/auth-contract';
import { FILE_UPLOAD_LIMITS } from '@/modules/files/contracts/file-contract';
import type {
  ExamQuestionAuthorDTO,
  GradeSubmissionInput,
  GradingStatus,
  StudentAnswerPayload,
  StudentAssignmentDetailDTO,
  SubmissionAnswerTutorDTO,
  SubmissionAttemptSummaryDTO,
  SubmitAssignmentWorkInput,
  TutorOfflineSubmissionInput,
  TutorSubmissionDetailDTO,
} from '../contracts/assessment-contract';
import { autoGradeSubmission, roundScore } from '../lib/auto-grader';
import { canAssessment } from '../lib/authorization';
import { AssessmentDomainError } from '../lib/errors';
import {
  toAssessmentAttachmentDTO,
  toDecimalNumber,
  toIsoString,
  toNullableDecimalNumber,
} from '../mappers/assessment-dto-mapper';
import * as repo from '../repositories/assessment-repository';
import {
  GradeSubmissionSchema,
  parseAssessmentOrThrow,
  SubmitAssignmentWorkSchema,
  TutorOfflineSubmissionSchema,
} from '../validators/assessment-validators';
import { requireStudentActor, requireTutorActor } from './actor-context';
import { getStudentAssignmentDetail } from './assignment-service';
import { bindAttachmentsToOwner } from './attachment-service';

const IDEMPOTENCY_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days per docs/DATABASE.md §4

function canonicalizeValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonicalizeValue);
  }
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => a.localeCompare(b));
    const sortedObj: Record<string, unknown> = {};
    for (const [k, v] of entries) {
      sortedObj[k] = canonicalizeValue(v);
    }
    return sortedObj;
  }
  return value;
}

export function computeSubmissionRequestHash(
  assignmentId: string,
  payload: {
    answers: StudentAnswerPayload[];
    submissionNote?: string | null;
    attachmentIds: string[];
  },
): string {
  const canonical = JSON.stringify(
    canonicalizeValue({
      assignmentId,
      answers: payload.answers,
      submissionNote: payload.submissionNote ?? null,
      attachmentIds: payload.attachmentIds,
    }),
  );
  return crypto.createHash('sha256').update(canonical, 'utf8').digest('hex');
}

export async function buildTutorSubmissionDetailDTO(
  submissionId: string,
): Promise<TutorSubmissionDetailDTO> {
  const sub = await repo.findSubmissionByIdFull(submissionId);
  if (!sub) {
    throw new AssessmentDomainError('SUBMISSION_NOT_FOUND');
  }

  const historyRows = await repo.findSubmissionsForEnrollmentHistory(
    sub.assignmentId,
    sub.enrollmentId,
  );

  const attemptHistory: SubmissionAttemptSummaryDTO[] = historyRows.map((row) => ({
    submissionId: row.id,
    attemptNumber: row.attemptNumber,
    isLatest: row.isLatest,
    source: row.source,
    timingStatus: row.timingStatus as 'ON_TIME' | 'LATE',
    gradingStatus: row.gradingStatus,
    submittedAt: toIsoString(row.submittedAt),
    totalScore: toNullableDecimalNumber(row.totalScore),
  }));

  const answers: SubmissionAnswerTutorDTO[] = (sub.answers ?? []).map((ans) => ({
    questionId: ans.questionId,
    answerPayload: ans.answerPayload as unknown as StudentAnswerPayload,
    isCorrect: ans.isCorrect,
    autoGraded: ans.autoGraded,
    awardedScore: toNullableDecimalNumber(ans.awardedScore),
    maxPoints: toDecimalNumber(ans.maxPoints),
    feedback: ans.feedback ?? null,
  }));

  const isGradePublished = Boolean(
    sub.assignment.gradesPublishedAt &&
      sub.gradePublishedAt &&
      sub.totalScore !== null &&
      sub.totalScore !== undefined,
  );

  return {
    submissionId: sub.id,
    assignmentId: sub.assignmentId,
    versionId: sub.versionId,
    enrollmentId: sub.enrollmentId,
    studentProfileId: sub.studentProfileId,
    studentName: sub.studentProfile.fullName,
    hasAccount: Boolean(sub.studentProfile.userId),
    attemptNumber: sub.attemptNumber,
    isLatest: sub.isLatest,
    source: sub.source,
    enteredByUserId: sub.enteredByUserId,
    timingStatus: sub.timingStatus as 'ON_TIME' | 'LATE',
    gradingStatus: sub.gradingStatus,
    submittedAt: toIsoString(sub.submittedAt),
    submissionNote: sub.submissionNote ?? null,
    attachments: (sub.attachments ?? []).map(toAssessmentAttachmentDTO),
    answers,
    totalScore: toNullableDecimalNumber(sub.totalScore),
    maxPoints: toDecimalNumber(sub.maxPoints),
    overallFeedback: sub.overallFeedback ?? null,
    gradedAt: sub.gradedAt ? toIsoString(sub.gradedAt) : null,
    isGradePublished,
    attemptHistory,
  };
}

export async function getTutorSubmissionDetail(
  submissionId: string,
  actorOverride?: UserDTO,
): Promise<TutorSubmissionDetailDTO | null> {
  const actor = actorOverride ?? (await requireTutorActor());
  const sub = await repo.findSubmissionByIdFull(submissionId);
  if (!sub) {
    return null;
  }

  if (
    !canAssessment(actor, 'submission:read:tutor', {
      ownerTutorId: sub.assignment.ownerTutorId,
    })
  ) {
    throw new AssessmentDomainError('FORBIDDEN');
  }

  return buildTutorSubmissionDetailDTO(submissionId);
}

export async function listTutorSubmissionsForAssignment(
  assignmentId: string,
  actorOverride?: UserDTO,
): Promise<TutorSubmissionDetailDTO[]> {
  const actor = actorOverride ?? (await requireTutorActor());
  const assignment = await repo.findAssignmentByIdFull(assignmentId, actor.id);
  if (!assignment) {
    throw new AssessmentDomainError('ASSIGNMENT_NOT_FOUND');
  }

  if (
    !canAssessment(actor, 'submission:list:tutor', {
      ownerTutorId: assignment.ownerTutorId,
    })
  ) {
    throw new AssessmentDomainError('FORBIDDEN');
  }

  const latestIds = assignment.submissions
    .filter((s) => s.isLatest)
    .map((s) => s.id);

  const details: TutorSubmissionDetailDTO[] = [];
  for (const id of latestIds) {
    details.push(await buildTutorSubmissionDetailDTO(id));
  }
  return details;
}

// ============================================================================
// STUDENT ONLINE SUBMISSION WITH IDEMPOTENCY (04-019..022, 04-031)
// ============================================================================

export async function submitStudentWork(
  assignmentId: string,
  input: SubmitAssignmentWorkInput,
  actorOverride?: UserDTO,
): Promise<StudentAssignmentDetailDTO> {
  const actor = actorOverride ?? (await requireStudentActor());
  if (!canAssessment(actor, 'assignment:list:student')) {
    throw new AssessmentDomainError('FORBIDDEN');
  }

  const validated = parseAssessmentOrThrow(SubmitAssignmentWorkSchema, input);

  if (validated.attachmentIds.length > FILE_UPLOAD_LIMITS.SUBMISSION_MAX_FILES) {
    throw new AssessmentDomainError('TOO_MANY_FILES', {
      attachmentIds: 'MAX_5_FILES_PER_SUBMISSION',
    });
  }

  await repo.activateDueScheduledAssignments({ assignmentId });
  const assignment = await repo.findAssignmentByIdFull(assignmentId);
  if (!assignment || !assignment.currentVersion) {
    throw new AssessmentDomainError('FORBIDDEN');
  }
  if (assignment.status === 'ARCHIVED') {
    throw new AssessmentDomainError('ASSIGNMENT_ARCHIVED');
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
    !canAssessment(actor, 'assignment:submit:student', {
      ownerTutorId: assignment.ownerTutorId,
      assignmentStatus: assignment.status,
      hasActiveEnrollment: true,
      isTargetedStudent: isTargeted,
    })
  ) {
    throw new AssessmentDomainError('FORBIDDEN');
  }

  const operation = `SUBMIT_ASSIGNMENT:${assignment.id}`;
  const requestHash = computeSubmissionRequestHash(assignment.id, {
    answers: validated.answers,
    submissionNote: validated.submissionNote ?? null,
    attachmentIds: validated.attachmentIds,
  });

  // Fast-path idempotency check before checking deadline/resubmission so exact replays always return deterministically
  const preExistingIdem = await repo.findIdempotencyRecord(
    actor.id,
    operation,
    validated.idempotencyKey,
  );
  if (preExistingIdem) {
    if (preExistingIdem.requestHash !== requestHash) {
      throw new AssessmentDomainError('IDEMPOTENCY_KEY_REUSED_DIFFERENT_PAYLOAD');
    }
    const replayedView = await getStudentAssignmentDetail(assignment.id, actor);
    if (!replayedView) {
      throw new AssessmentDomainError('INTERNAL_ERROR');
    }
    return replayedView;
  }

  const now = new Date();
  if (assignment.openAt && now < assignment.openAt) {
    throw new AssessmentDomainError('ASSIGNMENT_NOT_OPEN');
  }

  const ext = assignment.extensions.find(
    (e) => e.studentProfileId === classEnrollment.studentProfileId,
  );
  const effectiveDueAt = ext ? ext.extendedDueAt : assignment.dueAt;
  const isLate = now > effectiveDueAt;

  if (isLate && assignment.latePolicy === 'REJECT_LATE') {
    throw new AssessmentDomainError('DEADLINE_PASSED_LATE_REJECTED');
  }

  const myExistingSubs = assignment.submissions.filter(
    (s) => s.enrollmentId === classEnrollment.id,
  );
  const latestExisting =
    myExistingSubs.find((s) => s.isLatest) ?? myExistingSubs[0] ?? null;

  if (latestExisting) {
    const canResubmit =
      assignment.allowResubmission ||
      latestExisting.gradingStatus === 'RETURNED_FOR_REVISION';
    if (!canResubmit) {
      throw new AssessmentDomainError('RESUBMISSION_NOT_ALLOWED');
    }
  }

  const nextAttemptNumber =
    myExistingSubs.reduce((max, s) => Math.max(max, s.attemptNumber), 0) + 1;

  const questionsSnapshot =
    (assignment.currentVersion.questionsSnapshot as unknown as ExamQuestionAuthorDTO[]) ?? [];
  const maxPoints = toDecimalNumber(assignment.currentVersion.totalPoints);

  const autoSummary = autoGradeSubmission(
    questionsSnapshot,
    validated.answers,
    maxPoints,
  );

  const speakingAttachmentIds = validated.answers
    .map((a) => a.speakingAttachmentId)
    .filter((id): id is string => Boolean(id && id.trim()));

  await prisma.$transaction(async (tx) => {
    const txIdem = await repo.findIdempotencyRecord(
      actor.id,
      operation,
      validated.idempotencyKey,
      tx,
    );
    if (txIdem) {
      if (txIdem.requestHash !== requestHash) {
        throw new AssessmentDomainError('IDEMPOTENCY_KEY_REUSED_DIFFERENT_PAYLOAD');
      }
      return;
    }

    const createdSub = await repo.createSubmissionWithAnswers(
      {
        assignmentId: assignment.id,
        versionId: assignment.currentVersion!.id,
        enrollmentId: classEnrollment.id,
        studentProfileId: classEnrollment.studentProfileId,
        attemptNumber: nextAttemptNumber,
        source: 'STUDENT',
        enteredByUserId: actor.id,
        timingStatus: isLate ? 'LATE' : 'ON_TIME',
        gradingStatus: autoSummary.gradingStatus,
        submittedAt: now,
        submissionNote: validated.submissionNote ?? null,
        totalScore: autoSummary.totalScore,
        maxPoints,
        gradedAt: autoSummary.gradingStatus === 'AUTO_GRADED' ? now : null,
        answers: autoSummary.questionResults.map((r) => ({
          questionId: r.questionId,
          answerPayload: r.answerPayload,
          isCorrect: r.isCorrect,
          autoGraded: r.autoGraded,
          awardedScore: r.awardedScore,
          maxPoints: r.maxPoints,
        })),
      },
      tx,
    );

    if (validated.attachmentIds.length > 0) {
      await bindAttachmentsToOwner(
        {
          actorUserId: actor.id,
          attachmentIds: validated.attachmentIds,
          ownerType: 'SUBMISSION',
          ownerId: createdSub.id,
          allowedPurposes: ['SUBMISSION'],
        },
        tx,
      );
    }

    if (speakingAttachmentIds.length > 0) {
      await bindAttachmentsToOwner(
        {
          actorUserId: actor.id,
          attachmentIds: speakingAttachmentIds,
          ownerType: 'SUBMISSION',
          ownerId: createdSub.id,
          allowedPurposes: ['SPEAKING'],
        },
        tx,
      );
    }

    await repo.createIdempotencyRecord(
      {
        actorUserId: actor.id,
        operation,
        idempotencyKey: validated.idempotencyKey,
        requestHash,
        resultRef: createdSub.id,
        expiresAt: new Date(now.getTime() + IDEMPOTENCY_TTL_MS),
      },
      tx,
    );

    if (typeof (tx as any).outboxEvent?.create === 'function') {
      await tx.outboxEvent.create({
        data: {
          topic: 'SUBMISSION_CREATED',
          aggregateType: 'Submission',
          aggregateId: createdSub.id,
          payload: {
            submissionId: createdSub.id,
            assignmentId: assignment.id,
            assignmentTitle: assignment.currentVersion?.title ?? assignment.title,
            ownerTutorId: assignment.ownerTutorId,
            classId: assignment.classId,
            enrollmentId: classEnrollment.id,
            studentProfileId: classEnrollment.studentProfileId,
            studentName: actor.name ?? actor.username ?? 'Student',
          },
        },
      });
    }
  });

  const detail = await getStudentAssignmentDetail(assignment.id, actor);
  if (!detail) {
    throw new AssessmentDomainError('INTERNAL_ERROR');
  }
  return detail;
}

// ============================================================================
// TUTOR OFFLINE SUBMISSION ENTRY FOR ACCOUNTLESS / ENROLLED STUDENTS (04-032)
// ============================================================================

export async function tutorRecordOfflineSubmission(
  assignmentId: string,
  input: TutorOfflineSubmissionInput,
  actorOverride?: UserDTO,
): Promise<TutorSubmissionDetailDTO> {
  const actor = actorOverride ?? (await requireTutorActor());
  await repo.activateDueScheduledAssignments({
    ownerTutorId: actor.id,
    assignmentId,
  });

  const assignment = await repo.findAssignmentByIdFull(assignmentId, actor.id);
  if (!assignment) {
    throw new AssessmentDomainError('ASSIGNMENT_NOT_FOUND');
  }
  if (assignment.status === 'ARCHIVED') {
    throw new AssessmentDomainError('ASSIGNMENT_ARCHIVED');
  }
  if (!assignment.currentVersion) {
    throw new AssessmentDomainError('ASSIGNMENT_NOT_OPEN');
  }

  if (
    !canAssessment(actor, 'submission:record_offline', {
      ownerTutorId: assignment.ownerTutorId,
      assignmentStatus: assignment.status,
    })
  ) {
    throw new AssessmentDomainError('FORBIDDEN');
  }

  const validated = parseAssessmentOrThrow(TutorOfflineSubmissionSchema, input);

  if (validated.attachmentIds.length > FILE_UPLOAD_LIMITS.SUBMISSION_MAX_FILES) {
    throw new AssessmentDomainError('TOO_MANY_FILES', {
      attachmentIds: 'MAX_5_FILES_PER_SUBMISSION',
    });
  }

  const enrollment = await repo.findActiveEnrollmentByClassAndProfile(
    assignment.classId,
    validated.studentProfileId,
  );
  if (!enrollment) {
    throw new AssessmentDomainError('STUDENT_PROFILE_NOT_FOUND');
  }

  if (
    assignment.targetScope === 'INDIVIDUAL_STUDENTS' &&
    !assignment.targets.some((t) => t.studentProfileId === validated.studentProfileId)
  ) {
    throw new AssessmentDomainError('FORBIDDEN');
  }

  const now = new Date();
  const submittedAt = validated.submittedAt ? new Date(validated.submittedAt) : now;
  const ext = assignment.extensions.find(
    (e) => e.studentProfileId === validated.studentProfileId,
  );
  const effectiveDueAt = ext ? ext.extendedDueAt : assignment.dueAt;
  const timingStatus: 'ON_TIME' | 'LATE' =
    validated.timingOverride ?? (submittedAt > effectiveDueAt ? 'LATE' : 'ON_TIME');

  const existingForStudent = assignment.submissions.filter(
    (s) => s.enrollmentId === enrollment.id,
  );
  const nextAttemptNumber =
    existingForStudent.reduce((max, s) => Math.max(max, s.attemptNumber), 0) + 1;

  const questionsSnapshot =
    (assignment.currentVersion.questionsSnapshot as unknown as ExamQuestionAuthorDTO[]) ?? [];
  const questionById = new Map(questionsSnapshot.map((q) => [q.id, q]));
  const maxPoints = toDecimalNumber(assignment.currentVersion.totalPoints);

  if (
    validated.overallScore !== null &&
    validated.overallScore !== undefined &&
    validated.overallScore > maxPoints
  ) {
    throw new AssessmentDomainError('VALIDATION_ERROR', {
      overallScore: 'SCORE_EXCEEDS_MAX_POINTS',
    });
  }

  const answerPayloads: StudentAnswerPayload[] = validated.answers.map(
    (item) =>
      item.answerPayload ?? {
        questionId: item.questionId,
      },
  );
  const autoSummary = autoGradeSubmission(questionsSnapshot, answerPayloads, maxPoints);

  const manualOverrideMap = new Map(validated.answers.map((a) => [a.questionId, a]));
  for (const [qId, override] of Array.from(manualOverrideMap.entries())) {
    const q = questionById.get(qId);
    if (!q) {
      throw new AssessmentDomainError('QUESTION_NOT_FOUND', {
        answers: `UNKNOWN_QUESTION_${qId}`,
      });
    }
    if (
      override.awardedScore !== null &&
      override.awardedScore !== undefined &&
      override.awardedScore > q.points
    ) {
      throw new AssessmentDomainError('VALIDATION_ERROR', {
        answers: 'QUESTION_SCORE_EXCEEDS_MAX',
      });
    }
  }

  const mergedAnswers = autoSummary.questionResults.map((res) => {
    const override = manualOverrideMap.get(res.questionId);
    if (!override) return res;

    const hasExplicitScore = override.awardedScore !== undefined;
    const finalAwarded =
      override.awardedScore !== undefined
        ? override.awardedScore === null
          ? null
          : roundScore(override.awardedScore)
        : res.awardedScore;

    return {
      questionId: res.questionId,
      answerPayload: override.answerPayload ?? res.answerPayload,
      isCorrect:
        finalAwarded !== null ? Math.abs(finalAwarded - res.maxPoints) < 0.001 : res.isCorrect,
      autoGraded: hasExplicitScore ? false : res.autoGraded,
      awardedScore: finalAwarded,
      maxPoints: res.maxPoints,
      feedback: override.feedback ?? null,
    };
  });

  let finalTotalScore: number | null = null;
  let finalGradingStatus: GradingStatus = autoSummary.gradingStatus;

  if (validated.overallScore !== undefined && validated.overallScore !== null) {
    finalTotalScore = roundScore(validated.overallScore);
    finalGradingStatus = 'GRADED';
  } else if (
    mergedAnswers.length > 0 &&
    mergedAnswers.every((a) => a.awardedScore !== null)
  ) {
    const rawMaxSum = mergedAnswers.reduce((acc, a) => acc + a.maxPoints, 0);
    const rawEarnedSum = mergedAnswers.reduce((acc, a) => acc + (a.awardedScore ?? 0), 0);
    finalTotalScore =
      rawMaxSum > 0
        ? Math.min(
            maxPoints,
            Math.abs(maxPoints - rawMaxSum) < 0.001
              ? roundScore(rawEarnedSum)
              : roundScore((rawEarnedSum / rawMaxSum) * maxPoints),
          )
        : 0;
    finalGradingStatus = 'GRADED';
  } else if (mergedAnswers.some((a) => a.awardedScore !== null)) {
    finalGradingStatus = 'PARTIALLY_GRADED';
    finalTotalScore = null;
  } else {
    finalGradingStatus = 'UNGRADED';
    finalTotalScore = null;
  }

  const createdSubmissionId = await prisma.$transaction(async (tx) => {
    const createdSub = await repo.createSubmissionWithAnswers(
      {
        assignmentId: assignment.id,
        versionId: assignment.currentVersion!.id,
        enrollmentId: enrollment.id,
        studentProfileId: enrollment.studentProfileId,
        attemptNumber: nextAttemptNumber,
        source: 'TUTOR',
        enteredByUserId: actor.id,
        timingStatus,
        gradingStatus: finalGradingStatus,
        submittedAt,
        submissionNote: null,
        totalScore: finalTotalScore,
        maxPoints,
        overallFeedback: validated.overallFeedback ?? null,
        gradedAt: finalTotalScore !== null ? now : null,
        gradedById: finalTotalScore !== null ? actor.id : null,
        answers: mergedAnswers,
      },
      tx,
    );

    if (validated.attachmentIds.length > 0) {
      await bindAttachmentsToOwner(
        {
          actorUserId: actor.id,
          attachmentIds: validated.attachmentIds,
          ownerType: 'SUBMISSION',
          ownerId: createdSub.id,
          allowedPurposes: ['SUBMISSION', 'ASSIGNMENT'],
        },
        tx,
      );
    }

    await repo.recordAssessmentAuditEvent(
      {
        actorUserId: actor.id,
        action: 'OFFLINE_SUBMISSION_RECORDED',
        targetType: 'SUBMISSION',
        targetId: createdSub.id,
        metadata: {
          assignmentId: assignment.id,
          studentProfileId: enrollment.studentProfileId,
          gradingStatus: finalGradingStatus,
        },
      },
      tx,
    );

    return createdSub.id;
  });

  return buildTutorSubmissionDetailDTO(createdSubmissionId);
}

// ============================================================================
// MANUAL GRADING, FEEDBACK & RETURN FOR REVISION (04-023..026)
// ============================================================================

export async function gradeTutorSubmission(
  submissionId: string,
  input: GradeSubmissionInput,
  actorOverride?: UserDTO,
): Promise<TutorSubmissionDetailDTO> {
  const actor = actorOverride ?? (await requireTutorActor());
  const sub = await repo.findSubmissionByIdFull(submissionId);
  if (!sub) {
    throw new AssessmentDomainError('SUBMISSION_NOT_FOUND');
  }
  if (sub.assignment.status === 'ARCHIVED') {
    throw new AssessmentDomainError('ASSIGNMENT_ARCHIVED');
  }

  if (
    !canAssessment(actor, 'submission:grade', {
      ownerTutorId: sub.assignment.ownerTutorId,
      assignmentStatus: sub.assignment.status,
    })
  ) {
    throw new AssessmentDomainError('FORBIDDEN');
  }

  const validated = parseAssessmentOrThrow(GradeSubmissionSchema, input);
  const maxPoints = toDecimalNumber(sub.maxPoints);

  if (
    validated.overallScore !== null &&
    validated.overallScore !== undefined &&
    validated.overallScore > maxPoints
  ) {
    throw new AssessmentDomainError('VALIDATION_ERROR', {
      overallScore: 'SCORE_EXCEEDS_MAX_POINTS',
    });
  }

  const questionsSnapshot =
    (sub.version.questionsSnapshot as unknown as ExamQuestionAuthorDTO[]) ?? [];
  const questionById = new Map(questionsSnapshot.map((q) => [q.id, q]));

  for (const qGrade of validated.questionGrades ?? []) {
    const q = questionById.get(qGrade.questionId);
    if (!q) {
      throw new AssessmentDomainError('QUESTION_NOT_FOUND', {
        questionGrades: `UNKNOWN_QUESTION_${qGrade.questionId}`,
      });
    }
    if (
      qGrade.awardedScore !== null &&
      qGrade.awardedScore !== undefined &&
      qGrade.awardedScore > q.points
    ) {
      throw new AssessmentDomainError('VALIDATION_ERROR', {
        questionGrades: 'QUESTION_SCORE_EXCEEDS_MAX',
      });
    }
  }

  const now = new Date();

  await prisma.$transaction(async (tx) => {
    for (const qGrade of validated.questionGrades ?? []) {
      const q = questionById.get(qGrade.questionId)!;
      const existingAns = sub.answers.find((a) => a.questionId === qGrade.questionId);
      const roundedAwarded =
        qGrade.awardedScore === null ? null : roundScore(qGrade.awardedScore);
      const isCorrect =
        roundedAwarded !== null ? Math.abs(roundedAwarded - q.points) < 0.001 : null;

      if (existingAns) {
        await tx.submissionAnswer.update({
          where: { id: existingAns.id },
          data: {
            awardedScore: roundedAwarded,
            autoGraded: false,
            isCorrect,
            ...(qGrade.feedback !== undefined ? { feedback: qGrade.feedback } : {}),
          },
        });
      } else {
        await tx.submissionAnswer.create({
          data: {
            submissionId: sub.id,
            questionId: q.id,
            answerPayload: { questionId: q.id } as any,
            isCorrect,
            autoGraded: false,
            awardedScore: roundedAwarded,
            maxPoints: q.points,
            feedback: qGrade.feedback ?? null,
          },
        });
      }
    }

    const updatedAnswers = await tx.submissionAnswer.findMany({
      where: { submissionId: sub.id },
    });

    if (validated.action === 'RETURN_FOR_REVISION') {
      const nextScore =
        validated.overallScore !== undefined
          ? validated.overallScore === null
            ? null
            : roundScore(validated.overallScore)
          : toNullableDecimalNumber(sub.totalScore);

      await tx.submission.update({
        where: { id: sub.id },
        data: {
          gradingStatus: 'RETURNED_FOR_REVISION',
          totalScore: nextScore,
          ...(validated.overallFeedback !== undefined
            ? { overallFeedback: validated.overallFeedback }
            : {}),
          gradedAt: now,
          gradedById: actor.id,
          gradePublishedAt: null,
        },
      });
    } else {
      let computedTotalScore: number | null = null;
      let nextGradingStatus: GradingStatus = 'UNGRADED';

      if (validated.overallScore !== undefined && validated.overallScore !== null) {
        computedTotalScore = roundScore(validated.overallScore);
        nextGradingStatus = 'GRADED';
      } else if (questionsSnapshot.length > 0) {
        const answerByQId = new Map(updatedAnswers.map((a) => [a.questionId, a]));
        const allScored = questionsSnapshot.every((q) => {
          const a = answerByQId.get(q.id);
          return a && a.awardedScore !== null && a.awardedScore !== undefined;
        });

        if (allScored) {
          const rawQMaxSum = questionsSnapshot.reduce((acc, q) => acc + q.points, 0);
          const rawEarnedSum = questionsSnapshot.reduce(
            (acc, q) => acc + toDecimalNumber(answerByQId.get(q.id)?.awardedScore),
            0,
          );
          computedTotalScore =
            rawQMaxSum > 0
              ? Math.min(
                  maxPoints,
                  Math.abs(maxPoints - rawQMaxSum) < 0.001
                    ? roundScore(rawEarnedSum)
                    : roundScore((rawEarnedSum / rawQMaxSum) * maxPoints),
                )
              : 0;
          nextGradingStatus = 'GRADED';
        } else if (
          updatedAnswers.some(
            (a) => a.awardedScore !== null && a.awardedScore !== undefined,
          )
        ) {
          nextGradingStatus = 'PARTIALLY_GRADED';
          computedTotalScore = null;
        }
      } else if (validated.overallScore === undefined) {
        computedTotalScore = toNullableDecimalNumber(sub.totalScore);
        nextGradingStatus = computedTotalScore !== null ? 'GRADED' : 'UNGRADED';
      }

      await tx.submission.update({
        where: { id: sub.id },
        data: {
          gradingStatus: nextGradingStatus,
          totalScore: computedTotalScore,
          ...(validated.overallFeedback !== undefined
            ? { overallFeedback: validated.overallFeedback }
            : {}),
          gradedAt: computedTotalScore !== null ? now : sub.gradedAt,
          gradedById: computedTotalScore !== null ? actor.id : sub.gradedById,
        },
      });
    }

    await repo.recordAssessmentAuditEvent(
      {
        actorUserId: actor.id,
        action:
          validated.action === 'RETURN_FOR_REVISION'
            ? 'RETURN_SUBMISSION_FOR_REVISION'
            : 'GRADE_SUBMISSION',
        targetType: 'SUBMISSION',
        targetId: sub.id,
        metadata: {
          assignmentId: sub.assignmentId,
          action: validated.action,
        },
      },
      tx,
    );
  });

  return buildTutorSubmissionDetailDTO(sub.id);
}

// ============================================================================
// DASHBOARD BRIDGES FOR API-CLIENT
// ============================================================================

export async function listTutorPendingSubmissionReviews(actorOverride?: UserDTO) {
  const actor = actorOverride ?? (await requireTutorActor());
  const rows = await repo.findTutorPendingReviewSubmissions(actor.id);
  return rows.map((row) => ({
    id: row.id,
    studentName: row.studentProfile.fullName,
    className: row.assignment.class.name,
    ...(row.assignment.class.nameEn ? { classNameEn: row.assignment.class.nameEn } : {}),
    assignmentTitle: row.assignment.title,
    submittedAt: toIsoString(row.submittedAt),
    status: 'UNGRADED' as const,
  }));
}

export async function listStudentPublishedResultItems(actorOverride?: UserDTO) {
  const actor = actorOverride ?? (await requireStudentActor());
  const rows = await repo.findStudentPublishedResults(actor.id);
  return rows.map((row) => ({
    id: row.id,
    className: row.assignment.class.name,
    ...(row.assignment.class.nameEn ? { classNameEn: row.assignment.class.nameEn } : {}),
    assignmentTitle: row.assignment.title,
    score: toDecimalNumber(row.totalScore),
    publishedAt: toIsoString(row.gradePublishedAt!),
    feedback: row.overallFeedback ?? '',
  }));
}
