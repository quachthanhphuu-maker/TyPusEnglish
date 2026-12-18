import 'server-only';

import { prisma } from '@/lib/db/prisma';
import type {
  AssignmentAttachedMaterialDTO,
  ExamQuestionAuthorDTO,
  StudentAssignmentListItemDTO,
} from './contracts/assessment-contract';
import { AssessmentDomainError } from './lib/errors';
import { buildStudentAssignmentListItemDTO } from './mappers/assessment-dto-mapper';
import * as assessmentRepo from './repositories/assessment-repository';

export interface VerifiedClassAssignmentBridgeDTO {
  assignmentId: string;
  title: string;
  status: string;
  dueAt: string;
}

/**
 * Server-only cross-module bridge for Task 05 (Lessons — 05-016).
 * Verifies that every requested Assignment exists, is owned by `tutorId`,
 * belongs to `classId`, and is not ARCHIVED.
 */
export async function verifyTutorOwnedClassAssignments(
  tutorId: string,
  classId: string,
  assignmentIds: string[],
): Promise<VerifiedClassAssignmentBridgeDTO[]> {
  const normalizedTutorId = typeof tutorId === 'string' ? tutorId.trim() : '';
  const normalizedClassId = typeof classId === 'string' ? classId.trim() : '';

  if (!normalizedTutorId) {
    throw new AssessmentDomainError('FORBIDDEN');
  }
  if (!normalizedClassId) {
    throw new AssessmentDomainError('VALIDATION_ERROR', {
      classId: 'INVALID_CLASS_ID',
    });
  }
  if (!Array.isArray(assignmentIds)) {
    throw new AssessmentDomainError('VALIDATION_ERROR', {
      linkedAssignmentIds: 'INVALID_ASSIGNMENT_IDS',
    });
  }

  const orderedUniqueIds: string[] = [];
  const seen = new Set<string>();
  for (const rawId of assignmentIds) {
    const trimmed = typeof rawId === 'string' ? rawId.trim() : '';
    if (!trimmed) {
      throw new AssessmentDomainError('VALIDATION_ERROR', {
        linkedAssignmentIds: 'INVALID_ASSIGNMENT_IDS',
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

  const rows = await prisma.assignment.findMany({
    where: {
      id: { in: orderedUniqueIds },
    },
    select: {
      id: true,
      ownerTutorId: true,
      classId: true,
      title: true,
      status: true,
      dueAt: true,
    },
  });

  const byId = new Map(rows.map((row) => [row.id, row]));
  const result: VerifiedClassAssignmentBridgeDTO[] = [];

  for (const id of orderedUniqueIds) {
    const assignment = byId.get(id);
    if (!assignment) {
      throw new AssessmentDomainError('ASSIGNMENT_NOT_FOUND', {
        linkedAssignmentIds: 'ASSIGNMENT_NOT_FOUND',
      });
    }
    if (assignment.ownerTutorId !== normalizedTutorId) {
      throw new AssessmentDomainError('FORBIDDEN', {
        linkedAssignmentIds: 'CROSS_TUTOR_ASSIGNMENT_FORBIDDEN',
      });
    }
    if (assignment.classId !== normalizedClassId) {
      throw new AssessmentDomainError('VALIDATION_ERROR', {
        linkedAssignmentIds: 'ASSIGNMENT_CLASS_MISMATCH',
      });
    }
    if (assignment.status === 'ARCHIVED') {
      throw new AssessmentDomainError('ASSIGNMENT_ARCHIVED', {
        linkedAssignmentIds: 'ASSIGNMENT_ARCHIVED',
      });
    }

    result.push({
      assignmentId: assignment.id,
      title: assignment.title,
      status: assignment.status,
      dueAt: assignment.dueAt instanceof Date ? assignment.dueAt.toISOString() : String(assignment.dueAt),
    });
  }

  return result;
}

export type BridgeSkillCategory =
  | 'LISTENING'
  | 'SPEAKING'
  | 'READING'
  | 'WRITING'
  | 'GRAMMAR_VOCAB';

export interface BridgeSkillAggregateDTO {
  skill: BridgeSkillCategory;
  earnedPoints: number;
  maxPoints: number;
  questionCount: number;
}

export interface BridgePublishedGradeItemDTO {
  submissionId: string;
  assignmentId: string;
  assignmentTitle: string;
  classId: string;
  className: string;
  score: number;
  maxPoints: number;
  percentage: number;
  overallFeedback: string | null;
  submittedAt: string;
  publishedAt: string;
}

export interface BridgeSubmissionActivityItemDTO {
  submissionId: string;
  assignmentId: string;
  assignmentTitle: string;
  classId: string;
  className: string;
  submittedAt: string;
  gradePublishedAt: string | null;
  percentage: number | null;
}

export interface EnrollmentAssessmentAnalyticsBridgeDTO {
  enrollmentId: string;
  studentProfileId: string;
  studentUserId: string | null;
  classId: string;
  assignedCount: number;
  submittedOnTimeCount: number;
  submittedLateCount: number;
  missingHomeworkCount: number;
  pendingGradingCount: number;
  homeworkCompletionRatePercent: number;
  averagePublishedScorePercent: number | null;
  publishedGrades: BridgePublishedGradeItemDTO[];
  skillAggregates: BridgeSkillAggregateDTO[];
  completedFlashcardTerms: string[];
  submissionActivities: BridgeSubmissionActivityItemDTO[];
}

function roundBridge2(value: number): number {
  return Math.round(value * 100) / 100;
}

function mapQuestionTypeToSkill(questionType: unknown): BridgeSkillCategory {
  switch (questionType) {
    case 'LISTENING':
      return 'LISTENING';
    case 'SPEAKING':
      return 'SPEAKING';
    case 'READING_COMPREHENSION':
      return 'READING';
    case 'WRITING':
      return 'WRITING';
    default:
      return 'GRAMMAR_VOCAB';
  }
}

const ALL_BRIDGE_SKILLS: readonly BridgeSkillCategory[] = [
  'LISTENING',
  'SPEAKING',
  'READING',
  'WRITING',
  'GRAMMAR_VOCAB',
];

/**
 * Server-only read-only analytics bridge for Module 06 (Reports & Analytics).
 * Aggregates assignment completion, published scores (strictly excluding unpublished
 * or ungraded work), skill accuracy by QuestionType, and completed flashcard vocabulary.
 */
export async function getEnrollmentAssessmentAnalyticsBridge(params: {
  ownerTutorId?: string;
  studentUserId?: string;
  classId?: string;
  enrollmentIds?: string[];
  rangeStart?: Date;
  rangeEnd?: Date;
}): Promise<EnrollmentAssessmentAnalyticsBridgeDTO[]> {
  const enrollmentWhere: Record<string, unknown> = {
    status: 'ACTIVE',
  };

  if (params.classId) {
    enrollmentWhere.classId = params.classId;
  }
  if (params.enrollmentIds && params.enrollmentIds.length > 0) {
    enrollmentWhere.id = { in: params.enrollmentIds };
  }
  if (params.ownerTutorId) {
    enrollmentWhere.class = {
      ownerTutorId: params.ownerTutorId,
    };
  }
  if (params.studentUserId) {
    enrollmentWhere.studentProfile = {
      userId: params.studentUserId,
    };
  }

  const enrollments = await prisma.enrollment.findMany({
    where: enrollmentWhere,
    select: {
      id: true,
      classId: true,
      studentProfileId: true,
      class: {
        select: {
          id: true,
          name: true,
        },
      },
      studentProfile: {
        select: {
          userId: true,
        },
      },
    },
  });

  if (enrollments.length === 0) {
    return [];
  }

  const classIds = Array.from(new Set(enrollments.map((e) => e.classId)));
  const enrollmentIds = enrollments.map((e) => e.id);

  const assignments = await prisma.assignment.findMany({
    where: {
      classId: { in: classIds },
      status: 'PUBLISHED',
    },
    select: {
      id: true,
      classId: true,
      title: true,
      targetScope: true,
      dueAt: true,
      gradesPublishedAt: true,
      targets: {
        select: {
          studentProfileId: true,
        },
      },
      extensions: {
        select: {
          studentProfileId: true,
          extendedDueAt: true,
        },
      },
      submissions: {
        where: {
          isLatest: true,
          enrollmentId: { in: enrollmentIds },
        },
        select: {
          id: true,
          enrollmentId: true,
          timingStatus: true,
          gradingStatus: true,
          submittedAt: true,
          totalScore: true,
          maxPoints: true,
          overallFeedback: true,
          gradePublishedAt: true,
          version: {
            select: {
              questionsSnapshot: true,
            },
          },
          answers: {
            select: {
              questionId: true,
              answerPayload: true,
              awardedScore: true,
              maxPoints: true,
            },
          },
        },
      },
    },
    orderBy: {
      dueAt: 'asc',
    },
  });

  const nowMs = Date.now();
  const rangeStartMs = params.rangeStart ? params.rangeStart.getTime() : null;
  const rangeEndMs = params.rangeEnd ? params.rangeEnd.getTime() : null;
  const inRange = (date: Date | null | undefined): boolean => {
    if (!date) return false;
    const ms = date.getTime();
    if (rangeStartMs !== null && ms < rangeStartMs) return false;
    if (rangeEndMs !== null && ms > rangeEndMs) return false;
    return true;
  };

  return enrollments.map((enrollment) => {
    let assignedCount = 0;
    let submittedOnTimeCount = 0;
    let submittedLateCount = 0;
    let missingHomeworkCount = 0;
    let pendingGradingCount = 0;
    const publishedGrades: BridgePublishedGradeItemDTO[] = [];
    const submissionActivities: BridgeSubmissionActivityItemDTO[] = [];
    const vocabTermsSet = new Set<string>();
    const skillBuckets = new Map<
      BridgeSkillCategory,
      { earnedPoints: number; maxPoints: number; questionCount: number }
    >(
      ALL_BRIDGE_SKILLS.map((skill) => [
        skill,
        { earnedPoints: 0, maxPoints: 0, questionCount: 0 },
      ]),
    );

    for (const assignment of assignments) {
      if (assignment.classId !== enrollment.classId) {
        continue;
      }
      if (
        assignment.targetScope === 'INDIVIDUAL_STUDENTS' &&
        !assignment.targets.some((t) => t.studentProfileId === enrollment.studentProfileId)
      ) {
        continue;
      }

      const submission = assignment.submissions.find(
        (s) => s.enrollmentId === enrollment.id,
      );
      const extension = assignment.extensions.find(
        (ext) => ext.studentProfileId === enrollment.studentProfileId,
      );
      const effectiveDueAt = extension?.extendedDueAt ?? assignment.dueAt;

      const assignmentDueInRange =
        rangeStartMs === null && rangeEndMs === null ? true : inRange(effectiveDueAt);
      const submittedInRange =
        rangeStartMs === null && rangeEndMs === null
          ? Boolean(submission)
          : Boolean(submission && inRange(submission.submittedAt));
      const gradePublishedInRange =
        rangeStartMs === null && rangeEndMs === null
          ? Boolean(submission?.gradePublishedAt && assignment.gradesPublishedAt)
          : Boolean(
              submission?.gradePublishedAt &&
                assignment.gradesPublishedAt &&
                inRange(submission.gradePublishedAt),
            );

      if (assignmentDueInRange || submittedInRange || gradePublishedInRange) {
        assignedCount += 1;

        if (submission) {
          if (submission.timingStatus === 'LATE') {
            submittedLateCount += 1;
          } else {
            submittedOnTimeCount += 1;
          }

          if (
            submission.gradingStatus === 'UNGRADED' ||
            submission.gradingStatus === 'PARTIALLY_GRADED'
          ) {
            pendingGradingCount += 1;
          }

          const isGradePublished =
            assignment.gradesPublishedAt !== null &&
            submission.gradePublishedAt !== null &&
            submission.totalScore !== null &&
            Number(submission.maxPoints) > 0;

          const percentage = isGradePublished
            ? roundBridge2(
                (Number(submission.totalScore) / Number(submission.maxPoints)) * 100,
              )
            : null;

          if (submittedInRange || gradePublishedInRange) {
            submissionActivities.push({
              submissionId: submission.id,
              assignmentId: assignment.id,
              assignmentTitle: assignment.title,
              classId: enrollment.class.id,
              className: enrollment.class.name,
              submittedAt: submission.submittedAt.toISOString(),
              gradePublishedAt:
                isGradePublished && submission.gradePublishedAt
                  ? submission.gradePublishedAt.toISOString()
                  : null,
              percentage,
            });
          }

          const questions = Array.isArray(submission.version?.questionsSnapshot)
            ? (submission.version.questionsSnapshot as Array<Record<string, unknown>>)
            : [];
          const questionMap = new Map<string, Record<string, unknown>>();
          for (const q of questions) {
            if (q && typeof q.id === 'string') {
              questionMap.set(q.id, q);
            }
          }

          // Collect completed flashcard vocabulary items regardless of grade publish
          if (submittedInRange) {
            for (const answer of submission.answers) {
              const q = questionMap.get(answer.questionId);
              if (q?.questionType !== 'FLASHCARD') continue;
              const payload = answer.answerPayload as Record<string, unknown> | null;
              const completedIds = Array.isArray(payload?.flashcardCompletedIds)
                ? (payload.flashcardCompletedIds as unknown[]).filter(
                    (id): id is string => typeof id === 'string',
                  )
                : [];
              const meta = (q.metadata ?? null) as Record<string, unknown> | null;
              const flashcardItems = Array.isArray(meta?.flashcardItems)
                ? (meta.flashcardItems as Array<Record<string, unknown>>)
                : [];
              for (const item of flashcardItems) {
                if (
                  typeof item.id === 'string' &&
                  completedIds.includes(item.id) &&
                  typeof item.term === 'string' &&
                  item.term.trim().length > 0
                ) {
                  vocabTermsSet.add(item.term.trim().toLowerCase());
                }
              }
            }
          }

          // Published grade metrics & 4-skill + grammar/vocab breakdown
          if (isGradePublished && gradePublishedInRange && submission.gradePublishedAt) {
            const score = roundBridge2(Number(submission.totalScore));
            const maxPoints = roundBridge2(Number(submission.maxPoints));
            const pct = roundBridge2((score / maxPoints) * 100);

            publishedGrades.push({
              submissionId: submission.id,
              assignmentId: assignment.id,
              assignmentTitle: assignment.title,
              classId: enrollment.class.id,
              className: enrollment.class.name,
              score,
              maxPoints,
              percentage: pct,
              overallFeedback: submission.overallFeedback ?? null,
              submittedAt: submission.submittedAt.toISOString(),
              publishedAt: submission.gradePublishedAt.toISOString(),
            });

            for (const answer of submission.answers) {
              if (answer.awardedScore === null) continue;
              const q = questionMap.get(answer.questionId);
              const skill = mapQuestionTypeToSkill(q?.questionType);
              const bucket = skillBuckets.get(skill);
              if (!bucket) continue;
              bucket.earnedPoints = roundBridge2(
                bucket.earnedPoints + Number(answer.awardedScore),
              );
              bucket.maxPoints = roundBridge2(
                bucket.maxPoints + Number(answer.maxPoints),
              );
              bucket.questionCount += 1;
            }
          }
        } else if (effectiveDueAt.getTime() < nowMs) {
          missingHomeworkCount += 1;
        }
      }
    }

    const totalSubmitted = submittedOnTimeCount + submittedLateCount;
    const homeworkCompletionRatePercent =
      assignedCount > 0 ? roundBridge2((totalSubmitted / assignedCount) * 100) : 0;

    const averagePublishedScorePercent =
      publishedGrades.length > 0
        ? roundBridge2(
            publishedGrades.reduce((sum, item) => sum + item.percentage, 0) /
              publishedGrades.length,
          )
        : null;

    return {
      enrollmentId: enrollment.id,
      studentProfileId: enrollment.studentProfileId,
      studentUserId: enrollment.studentProfile.userId ?? null,
      classId: enrollment.classId,
      assignedCount,
      submittedOnTimeCount,
      submittedLateCount,
      missingHomeworkCount,
      pendingGradingCount,
      homeworkCompletionRatePercent,
      averagePublishedScorePercent,
      publishedGrades,
      skillAggregates: ALL_BRIDGE_SKILLS.map((skill) => {
        const b = skillBuckets.get(skill)!;
        return {
          skill,
          earnedPoints: b.earnedPoints,
          maxPoints: b.maxPoints,
          questionCount: b.questionCount,
        };
      }),
      completedFlashcardTerms: Array.from(vocabTermsSet),
      submissionActivities,
    };
  });
}

/**
 * Server-only read-only bridge for Module 07 (Parents — 04-029, 07-012..014).
 * Returns redacted StudentAssignmentListItemDTO[] for an active Enrollment;
 * grades, feedback, and answer keys stay strictly hidden before `gradesPublishedAt`.
 */
export async function listStudentAssignmentsForEnrollmentBridge(
  enrollmentId: string,
): Promise<StudentAssignmentListItemDTO[]> {
  const normalizedId = typeof enrollmentId === 'string' ? enrollmentId.trim() : '';
  if (!normalizedId) return [];

  const enrollment = await prisma.enrollment.findUnique({
    where: { id: normalizedId },
    select: {
      id: true,
      classId: true,
      studentProfileId: true,
      status: true,
      class: {
        select: {
          id: true,
          name: true,
          status: true,
          ownerTutor: {
            select: {
              name: true,
              username: true,
            },
          },
        },
      },
    },
  });

  if (
    !enrollment ||
    enrollment.status !== 'ACTIVE' ||
    enrollment.class.status !== 'ACTIVE'
  ) {
    return [];
  }

  await assessmentRepo.activateDueScheduledAssignments({
    classIds: [enrollment.classId],
  });
  const publishedAssignments =
    await assessmentRepo.findPublishedAssignmentsForClasses([enrollment.classId]);

  const now = new Date();
  const tutorName =
    enrollment.class.ownerTutor?.name ??
    enrollment.class.ownerTutor?.username ??
    'Tutor';

  const result: StudentAssignmentListItemDTO[] = [];
  for (const assignment of publishedAssignments) {
    if (!assignment.currentVersion) continue;
    const isTargeted =
      assignment.targetScope === 'CLASS' ||
      assignment.targets.some(
        (t: { studentProfileId: string }) =>
          t.studentProfileId === enrollment.studentProfileId,
      );
    if (!isTargeted) continue;

    const ext = assignment.extensions.find(
      (e: { studentProfileId: string }) =>
        e.studentProfileId === enrollment.studentProfileId,
    );
    const mySubmissions = assignment.submissions.filter(
      (s: { enrollmentId: string }) => s.enrollmentId === enrollment.id,
    );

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
            (assignment.currentVersion
              .questionsSnapshot as unknown as ExamQuestionAuthorDTO[]) ?? [],
          attachedMaterialSnapshots:
            (assignment.currentVersion
              .attachedMaterialSnapshots as unknown as AssignmentAttachedMaterialDTO[]) ??
            [],
          attachments: assignment.currentVersion.attachments ?? [],
        },
        studentProfileId: enrollment.studentProfileId,
        extensionDueAt: ext?.extendedDueAt ?? null,
        submissionsDesc: mySubmissions.map((sub: any) => ({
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
          answers: (sub.answers ?? []).map((ans: any) => ({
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
