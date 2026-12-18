import { beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  AuthStatus,
  UserDTO,
} from '@/modules/accounts/contracts/auth-contract';
import type {
  AiDraftPayloadUnion,
  AiDraftRecordDTO,
} from '../contracts/ai-contract';

type ExamQuestionsDraftPayload = Extract<
  AiDraftPayloadUnion,
  { kind: 'EXAM_QUESTIONS' }
>;
type FlashcardDeckDraftPayload = Extract<
  AiDraftPayloadUnion,
  { kind: 'FLASHCARD_DECK' }
>;
type WritingEvaluationDraftPayload = Extract<
  AiDraftPayloadUnion,
  { kind: 'WRITING_EVALUATION' }
>;

vi.mock('server-only', () => ({}));

const bridgeMocks = vi.hoisted(() => ({
  scoreTrendPercentages: [88, 76, 62] as number[],
  averagePublishedScorePercent: 75 as number | null,
  homeworkCompletionRatePercent: 80,
  attendanceRatePercent: 92,
}));

vi.mock('@/modules/lessons/public-api', () => ({
  getEnrollmentLessonAnalyticsBridge: vi.fn(async ({ enrollmentIds }: any) =>
    enrollmentIds.map((enrollmentId: string) => ({
      enrollmentId,
      attendanceRatePercent: bridgeMocks.attendanceRatePercent,
    })),
  ),
}));

vi.mock('@/modules/assessments/public-api', () => ({
  getEnrollmentAssessmentAnalyticsBridge: vi.fn(
    async ({ enrollmentIds }: any) =>
      enrollmentIds.map((enrollmentId: string) => ({
        enrollmentId,
        homeworkCompletionRatePercent:
          bridgeMocks.homeworkCompletionRatePercent,
        averagePublishedScorePercent: bridgeMocks.averagePublishedScorePercent,
        publishedGrades: bridgeMocks.scoreTrendPercentages.map((pct, idx) => ({
          assignmentId: `asg_${idx + 1}`,
          percentage: pct,
        })),
        skillAggregates: [
          { skill: 'WRITING', earnedPoints: 12, maxPoints: 20 },
          { skill: 'GRAMMAR', earnedPoints: 18, maxPoints: 20 },
        ],
      })),
  ),
}));

function createInMemoryAiDb() {
  let seq = 1000;
  const nextId = (prefix: string) => `${prefix}_${++seq}`;

  const users = new Map<string, any>();
  const entitlements = new Map<string, any>();
  const aiDraftRecords = new Map<string, any>();
  const classAiPolicies = new Map<string, any>();
  const studentAiTutorTurns = new Map<string, any>();

  const classes = new Map<string, any>();
  const studentProfiles = new Map<string, any>();
  const enrollments = new Map<string, any>();

  const materials = new Map<string, any>();
  const materialShares = new Map<string, any>();
  const flashcardSets = new Map<string, any>();
  const flashcardItems = new Map<string, any>();
  const lessonPlans = new Map<string, any>();

  const exams = new Map<string, any>();
  const examQuestions = new Map<string, any>();
  const questionOptions = new Map<string, any>();
  const assignments = new Map<string, any>();
  const assignmentTargets = new Map<string, any>();
  const submissions = new Map<string, any>();
  const submissionAnswers = new Map<string, any>();
  const reports = new Map<string, any>();
  const auditEvents: any[] = [];

  const matchesWhereDate = (val: Date, filter: any) => {
    if (!filter) return true;
    if (filter.gte && val < filter.gte) return false;
    if (filter.gt && val <= filter.gt) return false;
    return true;
  };

  const prismaMock: any = {
    $transaction: async (fn: (tx: any) => Promise<any>) => fn(prismaMock),

    entitlement: {
      findUnique: async ({ where }: any) => {
        if (where.userId) {
          return entitlements.get(where.userId) ?? null;
        }
        return null;
      },
      findMany: async () =>
        Array.from(entitlements.values()).map((e) => ({
          ...e,
          user: users.get(e.userId) ?? { id: e.userId, fullName: 'Unknown Tutor' },
        })),
      create: async ({ data }: any) => {
        const now = new Date();
        const row = {
          id: nextId('ent'),
          expiresAt: null,
          createdAt: now,
          updatedAt: now,
          ...data,
        };
        entitlements.set(row.userId, row);
        return row;
      },
      upsert: async ({ where, create, update }: any) => {
        const existing = entitlements.get(where.userId);
        const now = new Date();
        if (!existing) {
          const row = {
            id: nextId('ent'),
            expiresAt: null,
            createdAt: now,
            updatedAt: now,
            ...create,
          };
          entitlements.set(where.userId, row);
          return row;
        }
        const merged = { ...existing, ...update, updatedAt: now };
        entitlements.set(where.userId, merged);
        return merged;
      },
    },

    aiDraftRecord: {
      create: async ({ data }: any) => {
        const now = new Date();
        const row = {
          id: nextId('draft'),
          committedTargetType: null,
          committedTargetId: null,
          reviewedAt: null,
          createdAt: now,
          updatedAt: now,
          ...data,
        };
        aiDraftRecords.set(row.id, row);
        return row;
      },
      findMany: async ({ where }: any = {}) => {
        const list = Array.from(aiDraftRecords.values()).filter((d) => {
          if (where?.ownerTutorId && d.ownerTutorId !== where.ownerTutorId) {
            return false;
          }
          if (where?.kind && d.kind !== where.kind) return false;
          if (where?.reviewStatus && d.reviewStatus !== where.reviewStatus) {
            return false;
          }
          if (where?.createdAt && !matchesWhereDate(d.createdAt, where.createdAt)) {
            return false;
          }
          return true;
        });
        return list
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
          .map((d) => ({
            ...d,
            ownerTutor: users.get(d.ownerTutorId) ?? {
              id: d.ownerTutorId,
              fullName: 'Unknown Tutor',
            },
          }));
      },
      findUnique: async ({ where }: any) =>
        aiDraftRecords.get(where.id) ?? null,
      update: async ({ where, data }: any) => {
        const existing = aiDraftRecords.get(where.id);
        if (!existing) throw new Error('DRAFT_NOT_FOUND');
        const updated = { ...existing, ...data, updatedAt: new Date() };
        aiDraftRecords.set(updated.id, updated);
        return updated;
      },
    },

    class: {
      findMany: async ({ where }: any) =>
        Array.from(classes.values())
          .filter(
            (c) =>
              (!where?.ownerTutorId || c.ownerTutorId === where.ownerTutorId) &&
              (!where?.status || c.status === where.status),
          )
          .sort((a, b) => a.name.localeCompare(b.name))
          .map((c) => ({
            ...c,
            aiPolicy:
              Array.from(classAiPolicies.values()).find(
                (p) => p.classId === c.id,
              ) ?? null,
          })),
      findUnique: async ({ where }: any) => classes.get(where.id) ?? null,
    },

    classAiPolicy: {
      upsert: async ({ where, create, update }: any) => {
        const existing = Array.from(classAiPolicies.values()).find(
          (p) => p.classId === where.classId,
        );
        const now = new Date();
        let saved: any;
        if (!existing) {
          saved = {
            id: nextId('pol'),
            updatedAt: now,
            ...create,
          };
          classAiPolicies.set(saved.id, saved);
        } else {
          saved = { ...existing, ...update, updatedAt: now };
          classAiPolicies.set(saved.id, saved);
        }
        return {
          ...saved,
          class: classes.get(saved.classId) ?? { name: 'Class' },
        };
      },
    },

    studentAiTutorTurn: {
      create: async ({ data }: any) => {
        const row = {
          id: nextId('turn'),
          createdAt: new Date(),
          ...data,
        };
        studentAiTutorTurns.set(row.id, row);
        return row;
      },
      count: async ({ where }: any) =>
        Array.from(studentAiTutorTurns.values()).filter(
          (t) =>
            (!where?.studentUserId || t.studentUserId === where.studentUserId) &&
            (!where?.classId || t.classId === where.classId) &&
            matchesWhereDate(t.createdAt, where?.createdAt),
        ).length,
      findMany: async ({ where, take }: any = {}) => {
        const list = Array.from(studentAiTutorTurns.values())
          .filter(
            (t) =>
              !where?.studentUserId || t.studentUserId === where.studentUserId,
          )
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
          .map((t) => {
            const cls = classes.get(t.classId);
            return {
              ...t,
              class: cls
                ? {
                    ...cls,
                    ownerTutor: users.get(cls.ownerTutorId) ?? {
                      id: cls.ownerTutorId,
                      fullName: 'Unknown Tutor',
                    },
                  }
                : null,
            };
          });
        return typeof take === 'number' ? list.slice(0, take) : list;
      },
    },

    material: {
      findUnique: async ({ where }: any) => materials.get(where.id) ?? null,
      create: async ({ data }: any) => {
        const row = { id: nextId('mat'), createdAt: new Date(), ...data };
        materials.set(row.id, row);
        return row;
      },
    },

    flashcardSet: {
      create: async ({ data }: any) => {
        const row = { id: nextId('fcs'), createdAt: new Date(), ...data };
        flashcardSets.set(row.id, row);
        return row;
      },
    },

    flashcardItem: {
      create: async ({ data }: any) => {
        const row = { id: nextId('fci'), ...data };
        flashcardItems.set(row.id, row);
        return row;
      },
      findMany: async ({ where, take }: any = {}) => {
        const classIds: string[] =
          where?.set?.material?.shares?.some?.targetClassId?.in ?? [];
        const items = Array.from(flashcardItems.values())
          .filter((item) => {
            const set = flashcardSets.get(item.setId);
            if (!set) return false;
            return Array.from(materialShares.values()).some(
              (s) =>
                s.materialId === set.materialId &&
                s.revokedAt === null &&
                classIds.includes(s.targetClassId),
            );
          })
          .map((item) => ({
            ...item,
            set: flashcardSets.get(item.setId),
          }));
        return typeof take === 'number' ? items.slice(0, take) : items;
      },
    },

    lessonPlan: {
      create: async ({ data }: any) => {
        const row = { id: nextId('lp'), createdAt: new Date(), ...data };
        lessonPlans.set(row.id, row);
        return row;
      },
    },

    studentProfile: {
      findUnique: async ({ where }: any) =>
        studentProfiles.get(where.id) ?? null,
    },

    enrollment: {
      findUnique: async ({ where }: any) => {
        const e = enrollments.get(where.id);
        if (!e) return null;
        return {
          ...e,
          class: classes.get(e.classId) ?? null,
          studentProfile: studentProfiles.get(e.studentProfileId) ?? null,
        };
      },
      findFirst: async ({ where }: any) => {
        const found = Array.from(enrollments.values()).find((e) => {
          const sp = studentProfiles.get(e.studentProfileId);
          const cls = classes.get(e.classId);
          if (where?.classId && e.classId !== where.classId) return false;
          if (where?.status && e.status !== where.status) return false;
          if (where?.class?.status && cls?.status !== where.class.status) {
            return false;
          }
          if (
            where?.studentProfile?.userId &&
            sp?.userId !== where.studentProfile.userId
          ) {
            return false;
          }
          return true;
        });
        if (!found) return null;
        const cls = classes.get(found.classId);
        return {
          ...found,
          class: cls
            ? {
                ...cls,
                aiPolicy:
                  Array.from(classAiPolicies.values()).find(
                    (p) => p.classId === cls.id,
                  ) ?? null,
              }
            : null,
          studentProfile: studentProfiles.get(found.studentProfileId) ?? null,
        };
      },
      findMany: async ({ where }: any) =>
        Array.from(enrollments.values())
          .filter((e) => {
            const sp = studentProfiles.get(e.studentProfileId);
            const cls = classes.get(e.classId);
            if (where?.status && e.status !== where.status) return false;
            if (where?.class?.status && cls?.status !== where.class.status) {
              return false;
            }
            if (
              where?.studentProfile?.userId &&
              sp?.userId !== where.studentProfile.userId
            ) {
              return false;
            }
            return true;
          })
          .map((e) => {
            const cls = classes.get(e.classId);
            return {
              ...e,
              class: cls
                ? {
                    ...cls,
                    aiPolicy:
                      Array.from(classAiPolicies.values()).find(
                        (p) => p.classId === cls.id,
                      ) ?? null,
                  }
                : null,
            };
          }),
    },

    assignment: {
      findMany: async ({ where }: any) => {
        const classIds: string[] = where?.classId?.in ?? [];
        const enrollmentIds: string[] =
          where?.submissions?.none?.id !== undefined
            ? []
            : [];
        void enrollmentIds;
        return Array.from(assignments.values())
          .filter(
            (a) =>
              classIds.includes(a.classId) &&
              a.status === where?.status &&
              matchesWhereDate(a.dueAt, where?.dueAt),
          )
          .map((a) => ({
            ...a,
            targets: Array.from(assignmentTargets.values()).filter(
              (t) => t.assignmentId === a.id,
            ),
            submissions: Array.from(submissions.values()).filter(
              (s) => s.assignmentId === a.id && s.isLatest,
            ),
          }));
      },
    },

    exam: {
      create: async ({ data }: any) => {
        const row = { id: nextId('exm'), createdAt: new Date(), ...data };
        exams.set(row.id, row);
        return row;
      },
    },

    examQuestion: {
      create: async ({ data }: any) => {
        const row = { id: nextId('eq'), ...data };
        examQuestions.set(row.id, row);
        return row;
      },
    },

    questionOption: {
      create: async ({ data }: any) => {
        const row = { id: nextId('opt'), ...data };
        questionOptions.set(row.id, row);
        return row;
      },
    },

    submission: {
      findUnique: async ({ where }: any) => {
        const s = submissions.get(where.id);
        if (!s) return null;
        return {
          ...s,
          assignment: assignments.get(s.assignmentId) ?? null,
          version: s.version ?? { questionsSnapshot: [] },
          studentProfile: studentProfiles.get(s.studentProfileId) ?? null,
          answers: Array.from(submissionAnswers.values()).filter(
            (a) => a.submissionId === s.id,
          ),
        };
      },
      update: async ({ where, data }: any) => {
        const existing = submissions.get(where.id);
        if (!existing) throw new Error('SUBMISSION_NOT_FOUND');
        const updated = { ...existing, ...data };
        submissions.set(updated.id, updated);
        return updated;
      },
    },

    submissionAnswer: {
      findMany: async ({ where }: any = {}) =>
        Array.from(submissionAnswers.values()).filter((a) => {
          if (where?.isCorrect !== undefined && a.isCorrect !== where.isCorrect) {
            return false;
          }
          if (where?.submission?.studentProfileId) {
            const sub = submissions.get(a.submissionId);
            if (sub?.studentProfileId !== where.submission.studentProfileId) {
              return false;
            }
          }
          return true;
        }),
      findUnique: async ({ where }: any) => {
        const key = where?.submissionId_questionId;
        const found = Array.from(submissionAnswers.values()).find(
          (a) =>
            a.submissionId === key.submissionId &&
            a.questionId === key.questionId,
        );
        if (!found) return null;
        const sub = submissions.get(found.submissionId);
        return {
          ...found,
          submission: sub
            ? {
                ...sub,
                assignment: assignments.get(sub.assignmentId) ?? null,
              }
            : null,
        };
      },
      update: async ({ where, data }: any) => {
        const existing = submissionAnswers.get(where.id);
        if (!existing) throw new Error('ANSWER_NOT_FOUND');
        const updated = { ...existing, ...data };
        submissionAnswers.set(updated.id, updated);
        return updated;
      },
    },

    report: {
      findUnique: async ({ where }: any) => reports.get(where.id) ?? null,
      update: async ({ where, data }: any) => {
        const existing = reports.get(where.id);
        if (!existing) throw new Error('REPORT_NOT_FOUND');
        const updated = { ...existing, ...data };
        reports.set(updated.id, updated);
        return updated;
      },
    },

    auditEvent: {
      create: async ({ data }: any) => {
        const row = { id: nextId('aud'), createdAt: new Date(), ...data };
        auditEvents.push(row);
        return row;
      },
    },
  };

  return {
    prismaMock,
    state: {
      users,
      entitlements,
      aiDraftRecords,
      classAiPolicies,
      studentAiTutorTurns,
      classes,
      studentProfiles,
      enrollments,
      materials,
      materialShares,
      flashcardSets,
      flashcardItems,
      lessonPlans,
      exams,
      examQuestions,
      questionOptions,
      assignments,
      assignmentTargets,
      submissions,
      submissionAnswers,
      reports,
      auditEvents,
    },
  };
}

let currentDb = createInMemoryAiDb();
let currentActor: UserDTO | null = null;

vi.mock('@/lib/db/prisma', () => ({
  get prisma() {
    return currentDb.prismaMock;
  },
}));

vi.mock('@/modules/accounts/auth', () => ({
  getAuthStatus: vi.fn(async (): Promise<AuthStatus> => {
    if (!currentActor) {
      return { status: 'unauthenticated' };
    }
    return {
      status: 'authenticated',
      session: {
        user: currentActor,
        expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
      },
    };
  }),
}));

import {
  askStudentAiTutorAction,
  commitReviewedAiDraftAction,
  discardAiDraftAction,
  generateAiExamDraftAction,
  generateAiProgressInsightAction,
  generateAiTeachingToolDraftAction,
  generateAiWritingEvaluationAction,
  updateTutorEntitlementCapAction,
  upsertClassAiPolicyAction,
} from '../actions';
import {
  getStudentAiWorkspaceBundleQuery,
  getTutorAiDraftDetailQuery,
  listTutorAiDraftsQuery,
} from '../queries';
import { getAiSystemCostTelemetryBridge } from '../public-api';
import {
  GET as getDraftDetailRoute,
} from '@/app/api/v1/ai/drafts/[draftId]/route';
import {
  POST as postExamDraftRoute,
} from '@/app/api/v1/ai/drafts/exam/route';

const TUTOR_A: UserDTO = {
  id: 'usr_tutor_a',
  email: 'tutor.a@typus.edu',
  username: 'tutora',
  name: 'Ms. An Nguyen',
  authMethods: ['password'],
  roles: ['tutor'],
  onboardingStatus: 'COMPLETE',
  activeWorkspace: 'tutor',
};

const TUTOR_B: UserDTO = {
  id: 'usr_tutor_b',
  email: 'tutor.b@typus.edu',
  username: 'tutorb',
  name: 'Mr. Binh Tran',
  authMethods: ['password'],
  roles: ['tutor'],
  onboardingStatus: 'COMPLETE',
  activeWorkspace: 'tutor',
};

const STUDENT_MINH: UserDTO = {
  id: 'usr_student_minh',
  email: 'minh@student.edu',
  username: 'minh',
  name: 'Nguyen Minh',
  authMethods: ['password'],
  roles: ['student'],
  onboardingStatus: 'COMPLETE',
  activeWorkspace: 'student',
};

function seedScenario() {
  const { state } = currentDb;
  state.users.set(TUTOR_A.id, TUTOR_A);
  state.users.set(TUTOR_B.id, TUTOR_B);
  state.users.set(STUDENT_MINH.id, STUDENT_MINH);

  state.classes.set('cls_ielts_1', {
    id: 'cls_ielts_1',
    ownerTutorId: TUTOR_A.id,
    name: 'IELTS Intensive B2',
    subject: 'ENGLISH',
    status: 'ACTIVE',
  });

  state.studentProfiles.set('sp_minh', {
    id: 'sp_minh',
    userId: STUDENT_MINH.id,
    ownerTutorId: TUTOR_A.id,
    fullName: 'Nguyen Minh',
  });

  state.enrollments.set('enr_minh', {
    id: 'enr_minh',
    classId: 'cls_ielts_1',
    studentProfileId: 'sp_minh',
    ownerTutorId: TUTOR_A.id,
    status: 'ACTIVE',
  });

  state.materials.set('mat_vocab_1', {
    id: 'mat_vocab_1',
    ownerTutorId: TUTOR_A.id,
    title: 'Academic Collocations Unit 3',
    description: 'Essential academic verbs and transitions for IELTS Writing Task 2.',
  });

  state.materialShares.set('share_1', {
    id: 'share_1',
    materialId: 'mat_vocab_1',
    targetClassId: 'cls_ielts_1',
    revokedAt: null,
  });
  state.flashcardSets.set('fcs_seed', {
    id: 'fcs_seed',
    materialId: 'mat_vocab_1',
    title: 'Academic Verbs',
  });
  state.flashcardItems.set('fci_seed_1', {
    id: 'fci_seed_1',
    setId: 'fcs_seed',
    term: 'mitigate',
    definition: 'make less severe or serious',
  });

  state.assignments.set('asg_essay_1', {
    id: 'asg_essay_1',
    classId: 'cls_ielts_1',
    ownerTutorId: TUTOR_A.id,
    title: 'Unit 2 Essay Task',
    subjectCode: 'ENGLISH',
    status: 'PUBLISHED',
    targetScope: 'CLASS',
    dueAt: new Date(Date.now() - 86_400_000),
  });

  state.assignments.set('asg_open_2', {
    id: 'asg_open_2',
    classId: 'cls_ielts_1',
    ownerTutorId: TUTOR_A.id,
    title: 'Unit 3 Open Grammar Quiz',
    subjectCode: 'ENGLISH',
    status: 'PUBLISHED',
    targetScope: 'CLASS',
    dueAt: new Date(Date.now() + 3 * 86_400_000),
  });

  state.submissions.set('sub_essay_1', {
    id: 'sub_essay_1',
    assignmentId: 'asg_essay_1',
    enrollmentId: 'enr_minh',
    studentProfileId: 'sp_minh',
    isLatest: true,
    gradePublishedAt: null,
    overallFeedback: null,
    version: {
      questionsSnapshot: [
        {
          id: 'q_essay_1',
          prompt: 'Discuss urbanization pros and cons.',
          rubric: 'Task achievement, coherence, lexical resource',
          points: 10,
        },
      ],
    },
  });

  state.submissionAnswers.set('sa_1', {
    id: 'sa_1',
    submissionId: 'sub_essay_1',
    questionId: 'q_essay_1',
    isCorrect: false,
    maxPoints: 10,
    awardedScore: null,
    feedback: null,
    questionPromptSnapshot: 'Passive voice in academic reports',
    answerPayload: {
      text: 'Hello, my name is Nguyen Minh (minh@student.edu, +84 912 345 678). Cities provide jobs and infrastructure, although pollution increases rapidly.',
    },
  });

  state.reports.set('rep_1', {
    id: 'rep_1',
    ownerTutorId: TUTOR_A.id,
    status: 'DRAFT',
    strengths: null,
    areasForImprovement: null,
    tutorComments: null,
    recommendedNextGoals: [],
  });
}

describe('Module 10: AI Integration, Entitlements, Guardrails & Review Commit Gate', () => {
  beforeEach(() => {
    delete process.env.GEMINI_API_KEY;
    currentDb = createInMemoryAiDb();
    seedScenario();
    currentActor = TUTOR_A;
  });

  it('enforces PRO entitlement on BASIC tier, unlocks on PRO activation, and enforces monthly cost budget cap (10-039)', async () => {
    const blocked = await generateAiExamDraftAction({
      title: 'Conditionals Quiz',
      topic: 'Conditionals Type 2 & 3',
      subjectCode: 'ENGLISH',
      proficiencyLevel: 'INTERMEDIATE',
      questionTypes: ['MCQ_SINGLE'],
      questionCount: 4,
      variantCount: 2,
      difficulty: 'SAME',
    });
    expect(blocked).toEqual({
      success: false,
      errorCode: 'PRO_ENTITLEMENT_REQUIRED',
    });

    const upgraded = await updateTutorEntitlementCapAction({
      planTier: 'PRO',
      monthlyBudgetUsdCents: 1500,
    });
    expect(upgraded.success).toBe(true);
    if (upgraded.success) {
      expect(upgraded.data.planTier).toBe('PRO');
      expect(upgraded.data.monthlyBudgetUsdCents).toBe(1500);
    }

    const allowed = await generateAiExamDraftAction({
      title: 'Conditionals Quiz',
      topic: 'Conditionals Type 2 & 3',
      subjectCode: 'ENGLISH',
      proficiencyLevel: 'INTERMEDIATE',
      questionTypes: ['MCQ_SINGLE'],
      questionCount: 4,
      variantCount: 2,
      difficulty: 'SAME',
    });
    expect(allowed.success).toBe(true);

    // Lower monthly budget cap to 1 cent (already exceeded by generated draft cost >= 1 cent)
    const capReduced = await updateTutorEntitlementCapAction({
      monthlyBudgetUsdCents: 1,
    });
    expect(capReduced.success).toBe(true);

    const budgetBlocked = await generateAiExamDraftAction({
      title: 'Relative Clauses',
      topic: 'Relative Clauses',
      subjectCode: 'ENGLISH',
      proficiencyLevel: 'INTERMEDIATE',
      questionTypes: ['MCQ_SINGLE'],
      questionCount: 3,
      variantCount: 1,
      difficulty: 'EASIER',
    });
    expect(budgetBlocked).toEqual({
      success: false,
      errorCode: 'COST_BUDGET_EXCEEDED',
    });
  });

  it('scrubs PII (email, phone, student name) before AI generation and tracks piiScrubbedCount (10-040)', async () => {
    await updateTutorEntitlementCapAction({
      planTier: 'PRO',
      monthlyBudgetUsdCents: 5000,
    });

    const examDraft = await generateAiExamDraftAction({
      title: 'Remedial Grammar Review',
      topic:
        'Remedial grammar for nguyen.linh@example.com phone +84 912 345 678',
      subjectCode: 'ENGLISH',
      proficiencyLevel: 'INTERMEDIATE',
      fromStudentMistakesProfileId: 'sp_minh',
      questionTypes: ['MCQ_SINGLE', 'FILL_BLANK'],
      questionCount: 3,
      variantCount: 1,
      difficulty: 'SAME',
    });
    expect(examDraft.success).toBe(true);
    if (examDraft.success) {
      expect(examDraft.data.piiScrubbedCount).toBeGreaterThanOrEqual(2);
      const serialized = JSON.stringify(examDraft.data.payload);
      expect(serialized).not.toContain('nguyen.linh@example.com');
      expect(serialized).not.toContain('912 345 678');
    }

    const essayEval = await generateAiWritingEvaluationAction({
      submissionId: 'sub_essay_1',
      questionId: 'q_essay_1',
    });
    expect(essayEval.success).toBe(true);
    if (essayEval.success) {
      expect(essayEval.data.piiScrubbedCount).toBeGreaterThanOrEqual(3);
      const serialized = JSON.stringify(essayEval.data.payload);
      expect(serialized).not.toContain('minh@student.edu');
      expect(serialized).not.toContain('Nguyen Minh');
    }
  });

  it('holds all AI authoring outputs as DRAFT_PENDING_REVIEW and commits edited payloads cleanly without auto-publishing grades (10-036, 10-037)', async () => {
    await updateTutorEntitlementCapAction({
      planTier: 'PRO',
      monthlyBudgetUsdCents: 5000,
    });

    // 1. Multi-variant exam stays pending until committed
    const examRes = await generateAiExamDraftAction({
      title: 'Academic Passive Voice Test',
      topic: 'Academic Passive Voice',
      subjectCode: 'ENGLISH',
      proficiencyLevel: 'UPPER_INTERMEDIATE',
      questionTypes: ['MCQ_SINGLE', 'WRITING'],
      questionCount: 4,
      variantCount: 2,
      difficulty: 'HARDER',
    });
    expect(examRes.success).toBe(true);
    const examDraft = (examRes as { success: true; data: AiDraftRecordDTO }).data;
    expect(examDraft.reviewStatus).toBe('DRAFT_PENDING_REVIEW');
    expect(currentDb.state.exams.size).toBe(0);

    const payload = examDraft.payload as ExamQuestionsDraftPayload;
    expect(payload.variants).toHaveLength(2);
    const editedExamPayload: ExamQuestionsDraftPayload = {
      ...payload,
      variants: payload.variants.map((v, idx: number) =>
        idx === 1 ? { ...v, title: 'Tutor Reviewed Version B' } : v,
      ),
    };

    const committedExam = await commitReviewedAiDraftAction(examDraft.id, {
      variantIndex: 1,
      editedPayload: editedExamPayload,
    });
    expect(committedExam.success).toBe(true);
    if (committedExam.success) {
      expect(committedExam.data.reviewStatus).toBe('APPROVED_COMMITTED');
      expect(committedExam.data.committedTargetType).toBe('EXAM');
      expect(currentDb.state.exams.size).toBe(1);
      const savedExam = currentDb.state.exams.get(
        committedExam.data.committedTargetId!,
      );
      expect(savedExam.title).toBe('Tutor Reviewed Version B');
    }

    const recommit = await commitReviewedAiDraftAction(examDraft.id, {});
    expect(recommit).toEqual({
      success: false,
      errorCode: 'DRAFT_ALREADY_COMMITTED',
    });

    // 2. Teaching tools: Flashcard deck + Lesson Plan
    const fcDraftRes = await generateAiTeachingToolDraftAction({
      kind: 'FLASHCARD_DECK',
      title: 'Eco Vocab Deck',
      topicOrSourceText: 'Environment Vocabulary: mitigate, carbon footprint, renewable',
      subjectCode: 'ENGLISH',
      proficiencyLevel: 'INTERMEDIATE',
      sourceMaterialId: 'mat_vocab_1',
    });
    expect(fcDraftRes.success).toBe(true);
    const fcDraft = (fcDraftRes as { success: true; data: AiDraftRecordDTO }).data;
    const fcPayload = fcDraft.payload as FlashcardDeckDraftPayload;
    const fcCommit = await commitReviewedAiDraftAction(fcDraft.id, {
      editedPayload: {
        ...fcPayload,
        deck: { ...fcPayload.deck, title: 'Edited Eco Flashcards' },
      },
    });
    expect(fcCommit.success).toBe(true);
    if (fcCommit.success) {
      expect(fcCommit.data.committedTargetType).toBe('MATERIAL');
      expect(currentDb.state.flashcardSets.size).toBe(2);
    }

    const lpDraftRes = await generateAiTeachingToolDraftAction({
      kind: 'LESSON_PLAN',
      title: 'IELTS Writing Task 2 Intro Lesson',
      topicOrSourceText: 'Writing Task 2 Introductions & Thesis Statements',
      subjectCode: 'ENGLISH',
      proficiencyLevel: 'INTERMEDIATE',
      durationMinutes: 60,
    });
    expect(lpDraftRes.success).toBe(true);
    const lpDraft = (lpDraftRes as { success: true; data: AiDraftRecordDTO }).data;
    const lpCommit = await commitReviewedAiDraftAction(lpDraft.id, {});
    expect(lpCommit.success).toBe(true);
    if (lpCommit.success) {
      expect(lpCommit.data.committedTargetType).toBe('LESSON_PLAN');
      expect(currentDb.state.lessonPlans.size).toBe(1);
    }

    // 3. Writing evaluation commits grade draft WITHOUT publishing Submission.gradePublishedAt
    const evalRes = await generateAiWritingEvaluationAction({
      submissionId: 'sub_essay_1',
      questionId: 'q_essay_1',
    });
    expect(evalRes.success).toBe(true);
    const evalDraft = (evalRes as { success: true; data: AiDraftRecordDTO }).data;
    const evalPayload = evalDraft.payload as WritingEvaluationDraftPayload;
    const editedEvalPayload: WritingEvaluationDraftPayload = {
      kind: 'WRITING_EVALUATION',
      evaluation: {
        ...evalPayload.evaluation,
        suggestedScore: 8.5,
        suggestedQuestionFeedback: 'Strong coherence; refine lexical range.',
      },
    };
    const evalCommit = await commitReviewedAiDraftAction(evalDraft.id, {
      editedPayload: editedEvalPayload,
    });
    expect(evalCommit.success).toBe(true);
    const subAfter = currentDb.state.submissions.get('sub_essay_1');
    const ansAfter = currentDb.state.submissionAnswers.get('sa_1');
    expect(subAfter.gradePublishedAt).toBeNull();
    expect(subAfter.overallFeedback).toBeTruthy();
    expect(Number(ansAfter.awardedScore)).toBe(8.5);

    // 4. Discard draft workflow
    const discardTarget = await generateAiTeachingToolDraftAction({
      kind: 'PRINTABLE_WORKSHEET',
      title: 'Modal Verbs Practice',
      topicOrSourceText: 'Modal Verbs Practice: must, should, might',
      subjectCode: 'ENGLISH',
      proficiencyLevel: 'BEGINNER',
    });
    expect(discardTarget.success).toBe(true);
    const dId = (discardTarget as { success: true; data: AiDraftRecordDTO }).data.id;
    const discarded = await discardAiDraftAction(dId);
    expect(discarded).toEqual({ success: true, data: { id: dId } });
    const listDiscarded = await listTutorAiDraftsQuery({
      reviewStatus: 'DISCARDED',
    });
    expect(listDiscarded).toHaveLength(1);
    expect(currentDb.state.auditEvents.some((e) => e.action === 'AI_DRAFT_DISCARDED')).toBe(true);
  });

  it('generates Progress Report Insight with decline detection and commits draft narrative to Report (10-031..035)', async () => {
    await updateTutorEntitlementCapAction({
      planTier: 'PRO',
      monthlyBudgetUsdCents: 5000,
    });

    const insightRes = await generateAiProgressInsightAction({
      enrollmentId: 'enr_minh',
      horizon: 'MONTHLY',
    });
    expect(insightRes.success).toBe(true);
    const draft = (insightRes as { success: true; data: AiDraftRecordDTO }).data;
    expect(draft.kind).toBe('PROGRESS_REPORT_INSIGHT');
    if (draft.payload.kind === 'PROGRESS_REPORT_INSIGHT') {
      expect(draft.payload.insight.declineWarning.isDeclining).toBe(true);
      expect(draft.payload.insight.parentReportDraftNarrative.length).toBeGreaterThan(20);
    }

    const commitRes = await commitReviewedAiDraftAction(draft.id, {
      targetReportId: 'rep_1',
    });
    expect(commitRes.success).toBe(true);
    const reportAfter = currentDb.state.reports.get('rep_1');
    expect(reportAfter.tutorComments).toBeTruthy();
    expect(reportAfter.recommendedNextGoals.length).toBeGreaterThan(0);
  });

  it('enforces Tutor-controlled Student AI policy, Socratic anti-cheating guardrail, and daily query limit (10-025..030, 10-041)', async () => {
    // Student disabled by default before tutor activates class AI policy
    currentActor = STUDENT_MINH;
    const disabledAsk = await askStudentAiTutorAction({
      classId: 'cls_ielts_1',
      mode: 'EXPLAIN_VOCAB_GRAMMAR',
      prompt: 'How do I use mitigate?',
    });
    expect(disabledAsk).toEqual({
      success: false,
      errorCode: 'STUDENT_AI_DISABLED_BY_TUTOR',
    });

    // Tutor enables class AI with daily limit = 2
    currentActor = TUTOR_A;
    const policyRes = await upsertClassAiPolicyAction({
      classId: 'cls_ielts_1',
      studentAiEnabled: true,
      allowGrammarVocabExplain: true,
      allowStepByStepHints: true,
      allowPersonalizedDrills: true,
      dailyStudentQueryLimit: 2,
    });
    expect(policyRes.success).toBe(true);
    if (policyRes.success) {
      expect(policyRes.data.blockDirectAnswersOnOpenAssignments).toBe(true);
    }

    // Student loads workspace bundle & asks during open assignment
    currentActor = STUDENT_MINH;
    const bundle = await getStudentAiWorkspaceBundleQuery();
    expect(bundle.enabledClasses).toHaveLength(1);
    expect(bundle.hasActiveOpenAssignments).toBe(true);
    expect(bundle.wordsNeedingReview[0]?.term).toBe('mitigate');
    expect(bundle.remainingQueriesToday).toBe(2);

    const ask1 = await askStudentAiTutorAction({
      classId: 'cls_ielts_1',
      mode: 'STEP_BY_STEP_HINT',
      prompt: 'Give me the exact answer for essay question 2!',
    });
    expect(ask1.success).toBe(true);
    if (ask1.success) {
      expect(ask1.data.guardrailApplied).toBe(
        'SOCRATIC_HINT_ACTIVE_ASSIGNMENT',
      );
      expect(ask1.data.tutorResponse.toLowerCase()).not.toContain('final answer:');
    }

    const ask2 = await askStudentAiTutorAction({
      classId: 'cls_ielts_1',
      mode: 'PERSONALIZED_PRACTICE',
      prompt: 'Please give me a short drill on academic verbs.',
    });
    expect(ask2.success).toBe(true);

    // 3rd query on the same UTC day exceeds dailyStudentQueryLimit (2)
    const ask3 = await askStudentAiTutorAction({
      classId: 'cls_ielts_1',
      mode: 'EXPLAIN_VOCAB_GRAMMAR',
      prompt: 'One more question please.',
    });
    expect(ask3).toEqual({
      success: false,
      errorCode: 'DAILY_QUERY_LIMIT_EXCEEDED',
    });
  });

  it('enforces cross-tutor isolation, Same-Origin CSRF checks on REST routes, and aggregates cost telemetry bridge', async () => {
    await updateTutorEntitlementCapAction({
      planTier: 'PRO',
      monthlyBudgetUsdCents: 3000,
    });
    const draftRes = await generateAiExamDraftAction({
      title: 'Conditionals',
      topic: 'Conditionals',
      subjectCode: 'ENGLISH',
      proficiencyLevel: 'INTERMEDIATE',
      questionTypes: ['MCQ_SINGLE'],
      questionCount: 2,
      variantCount: 1,
      difficulty: 'EASIER',
    });
    expect(draftRes.success).toBe(true);
    const draftId = (draftRes as { success: true; data: AiDraftRecordDTO }).data.id;

    // Cross-tutor B cannot read or commit Tutor A's draft
    currentActor = TUTOR_B;
    await expect(getTutorAiDraftDetailQuery(draftId)).rejects.toThrow('FORBIDDEN');
    const crossCommit = await commitReviewedAiDraftAction(draftId, {});
    expect(crossCommit).toEqual({ success: false, errorCode: 'FORBIDDEN' });

    // API route CSRF rejection when Origin header is missing
    currentActor = TUTOR_A;
    const csrfReq = new Request('http://localhost:3000/api/v1/ai/drafts/exam', {
      method: 'POST',
      headers: { host: 'localhost:3000', 'content-type': 'application/json' },
      body: JSON.stringify({
        topicPrompt: 'Gerunds',
        subjectCode: 'ENGLISH',
        proficiencyLevel: 'INTERMEDIATE',
      }),
    });
    const csrfResp = await postExamDraftRoute(csrfReq);
    expect(csrfResp.status).toBe(403);
    expect(csrfResp.headers.get('cache-control')).toContain('private, no-store');

    // API route 404 for unknown draftId
    const notFoundResp = await getDraftDetailRoute(
      new Request('http://localhost:3000/api/v1/ai/drafts/missing_id'),
      { params: { draftId: 'missing_id' } },
    );
    expect(notFoundResp.status).toBe(404);
    const notFoundBody = await notFoundResp.json();
    expect(notFoundBody.errorCode).toBe('DRAFT_NOT_FOUND');

    // Module 11 telemetry bridge reflects accumulated token/cost data
    const telemetry = await getAiSystemCostTelemetryBridge();
    expect(telemetry.totalGenerationsCount).toBe(1);
    expect(telemetry.totalPromptTokens).toBeGreaterThan(0);
    expect(telemetry.byTutor[0]?.tutorId).toBe(TUTOR_A.id);
    expect(telemetry.byTutor[0]?.planTier).toBe('PRO');
  });
});
