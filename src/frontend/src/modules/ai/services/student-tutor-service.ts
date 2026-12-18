import 'server-only';

import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db/prisma';
import type { UserDTO } from '@/modules/accounts/contracts/auth-contract';
import type {
  AskStudentAiTutorInput,
  ClassAiPolicyDTO,
  StudentAiTutorTurnDTO,
  StudentAiWorkspaceBundleDTO,
  UpsertClassAiPolicyInput,
} from '../contracts/ai-contract';
import { canAi } from '../lib/authorization';
import { AiDomainError } from '../lib/errors';
import { scrubPiiText } from '../lib/pii-scrubber';
import * as repo from '../repositories/ai-repository';
import { getAiProvider } from '../server/ai-provider';
import {
  AskStudentAiTutorSchema,
  assertAiZod,
  UpsertClassAiPolicySchema,
} from '../validators/ai-validators';

const DIRECT_ANSWER_ASK_PATTERN =
  /(give me (the )?(exact |direct )?answer|what is the answer|answer key|solve this for me|đáp án|giải hộ|làm hộ)/i;

function mapPolicyDTO(cls: {
  id: string;
  name: string;
  policy: {
    id: string;
    studentAiEnabled: boolean;
    allowGrammarVocabExplain: boolean;
    allowStepByStepHints: boolean;
    allowPersonalizedDrills: boolean;
    blockDirectAnswersOnOpenAssignments: boolean;
    dailyStudentQueryLimit: number;
    updatedAt: Date;
  } | null;
}): ClassAiPolicyDTO {
  return {
    id: cls.policy?.id ?? `default_${cls.id}`,
    classId: cls.id,
    className: cls.name,
    studentAiEnabled: cls.policy?.studentAiEnabled ?? false,
    allowGrammarVocabExplain: cls.policy?.allowGrammarVocabExplain ?? true,
    allowStepByStepHints: cls.policy?.allowStepByStepHints ?? true,
    allowPersonalizedDrills: cls.policy?.allowPersonalizedDrills ?? true,
    blockDirectAnswersOnOpenAssignments:
      cls.policy?.blockDirectAnswersOnOpenAssignments ?? true,
    dailyStudentQueryLimit: cls.policy?.dailyStudentQueryLimit ?? 20,
    updatedAt: cls.policy
      ? cls.policy.updatedAt.toISOString()
      : new Date(0).toISOString(),
  };
}

function mapTurnDTO(row: {
  id: string;
  mode: StudentAiTutorTurnDTO['mode'];
  studentPrompt: string;
  tutorResponse: string;
  guardrailApplied: string;
  vocabularyToReview: unknown;
  personalizedMiniQuiz: unknown;
  createdAt: Date;
}): StudentAiTutorTurnDTO {
  const guardrail: StudentAiTutorTurnDTO['guardrailApplied'] =
    row.guardrailApplied === 'SOCRATIC_HINT_ACTIVE_ASSIGNMENT'
      ? 'SOCRATIC_HINT_ACTIVE_ASSIGNMENT'
      : row.guardrailApplied === 'PII_SCRUBBED'
        ? 'PII_SCRUBBED'
        : 'NONE';

  return {
    id: row.id,
    mode: row.mode,
    studentPrompt: row.studentPrompt,
    tutorResponse: row.tutorResponse,
    guardrailApplied: guardrail,
    vocabularyToReview: Array.isArray(row.vocabularyToReview)
      ? (row.vocabularyToReview as StudentAiTutorTurnDTO['vocabularyToReview'])
      : [],
    personalizedMiniQuiz: Array.isArray(row.personalizedMiniQuiz)
      ? (row.personalizedMiniQuiz as StudentAiTutorTurnDTO['personalizedMiniQuiz'])
      : [],
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listTutorClassAiPolicies(
  actor: UserDTO,
): Promise<ClassAiPolicyDTO[]> {
  if (!actor || !actor.roles.includes('tutor')) {
    throw new AiDomainError('FORBIDDEN');
  }
  const rows = await repo.findTutorClassPolicies(actor.id);
  return rows.map((cls) =>
    mapPolicyDTO({ id: cls.id, name: cls.name, policy: cls.aiPolicy }),
  );
}

export async function upsertClassAiPolicy(
  actor: UserDTO,
  rawInput: UpsertClassAiPolicyInput,
): Promise<ClassAiPolicyDTO> {
  if (!actor || !actor.roles.includes('tutor')) {
    throw new AiDomainError('FORBIDDEN');
  }
  const input = assertAiZod(UpsertClassAiPolicySchema, rawInput);
  const cls = await prisma.class.findUnique({
    where: { id: input.classId },
    select: { id: true, name: true, ownerTutorId: true },
  });
  if (!cls) {
    throw new AiDomainError('CLASS_NOT_FOUND');
  }
  if (
    !canAi(actor, 'TUTOR_CLASS_POLICY_WRITE', {
      ownerTutorId: cls.ownerTutorId,
    })
  ) {
    throw new AiDomainError('FORBIDDEN');
  }

  const saved = await repo.upsertClassAiPolicyRecord({
    classId: cls.id,
    ownerTutorId: actor.id,
    studentAiEnabled: input.studentAiEnabled,
    allowGrammarVocabExplain: input.allowGrammarVocabExplain ?? true,
    allowStepByStepHints: input.allowStepByStepHints ?? true,
    allowPersonalizedDrills: input.allowPersonalizedDrills ?? true,
    dailyStudentQueryLimit: input.dailyStudentQueryLimit ?? 20,
  });

  return mapPolicyDTO({ id: cls.id, name: cls.name, policy: saved });
}

async function hasOpenUnsubmittedAssignments(
  classIds: string[],
  enrollmentIds: string[],
  studentProfileIds: string[],
  now: Date = new Date(),
): Promise<boolean> {
  if (classIds.length === 0 || enrollmentIds.length === 0) return false;
  const openAssignments = await prisma.assignment.findMany({
    where: {
      classId: { in: classIds },
      status: 'PUBLISHED',
      dueAt: { gt: now },
    },
    select: {
      id: true,
      targetScope: true,
      targets: { select: { studentProfileId: true } },
      submissions: {
        where: { isLatest: true, enrollmentId: { in: enrollmentIds } },
        select: { id: true },
      },
    },
  });

  for (const a of openAssignments) {
    const targeted =
      a.targetScope === 'CLASS' ||
      a.targets.some((t) => studentProfileIds.includes(t.studentProfileId));
    if (targeted && a.submissions.length === 0) {
      return true;
    }
  }
  return false;
}

export async function getStudentAiWorkspaceBundle(
  actor: UserDTO,
): Promise<StudentAiWorkspaceBundleDTO> {
  if (!canAi(actor, 'STUDENT_AI_USE')) {
    throw new AiDomainError('FORBIDDEN');
  }

  const enrollments = await prisma.enrollment.findMany({
    where: {
      status: 'ACTIVE',
      class: { status: 'ACTIVE' },
      studentProfile: { userId: actor.id },
    },
    select: {
      id: true,
      classId: true,
      studentProfileId: true,
      class: {
        select: {
          id: true,
          name: true,
          aiPolicy: true,
        },
      },
    },
  });

  const enabledClasses = enrollments
    .filter((e) => e.class.aiPolicy?.studentAiEnabled === true)
    .map((e) =>
      mapPolicyDTO({
        id: e.class.id,
        name: e.class.name,
        policy: e.class.aiPolicy,
      }),
    );

  const classIds = enrollments.map((e) => e.classId);
  const enrollmentIds = enrollments.map((e) => e.id);
  const studentProfileIds = enrollments.map((e) => e.studentProfileId);

  const [hasActiveOpenAssignments, recentTurnRows, sharedCards] =
    await Promise.all([
      hasOpenUnsubmittedAssignments(classIds, enrollmentIds, studentProfileIds),
      repo.findRecentStudentTurns(actor.id, 20),
      classIds.length > 0
        ? prisma.flashcardItem.findMany({
            where: {
              set: {
                material: {
                  shares: {
                    some: {
                      revokedAt: null,
                      targetClassId: { in: classIds },
                    },
                  },
                },
              },
            },
            select: {
              term: true,
              definition: true,
              set: { select: { title: true } },
            },
            take: 10,
          })
        : Promise.resolve([]),
    ]);

  let remainingQueriesToday = 0;
  if (enabledClasses.length > 0) {
    const primary = enabledClasses[0]!;
    const usedToday = await repo.countStudentTurnsToday(
      actor.id,
      primary.classId,
    );
    remainingQueriesToday = Math.max(0, primary.dailyStudentQueryLimit - usedToday);
  }

  return {
    enabledClasses,
    hasActiveOpenAssignments,
    wordsNeedingReview: sharedCards.map((c) => ({
      term: c.term,
      definition: c.definition,
      sourceTitle: c.set.title,
    })),
    recentTurns: recentTurnRows.map(mapTurnDTO),
    remainingQueriesToday,
  };
}

export async function askStudentAiTutor(
  actor: UserDTO,
  rawInput: AskStudentAiTutorInput,
): Promise<StudentAiTutorTurnDTO> {
  if (!canAi(actor, 'STUDENT_AI_USE')) {
    throw new AiDomainError('FORBIDDEN');
  }
  const input = assertAiZod(AskStudentAiTutorSchema, rawInput);

  const enrollment = await prisma.enrollment.findFirst({
    where: {
      classId: input.classId,
      status: 'ACTIVE',
      class: { status: 'ACTIVE' },
      studentProfile: { userId: actor.id },
    },
    include: {
      class: {
        select: {
          id: true,
          name: true,
          aiPolicy: true,
        },
      },
      studentProfile: {
        select: { id: true, fullName: true },
      },
    },
  });

  if (!enrollment) {
    throw new AiDomainError('FORBIDDEN');
  }

  const policy = enrollment.class.aiPolicy;
  if (!policy || !policy.studentAiEnabled) {
    throw new AiDomainError('STUDENT_AI_DISABLED_BY_TUTOR');
  }

  if (
    input.mode === 'EXPLAIN_VOCAB_GRAMMAR' &&
    !policy.allowGrammarVocabExplain
  ) {
    throw new AiDomainError('STUDENT_AI_DISABLED_BY_TUTOR');
  }
  if (input.mode === 'STEP_BY_STEP_HINT' && !policy.allowStepByStepHints) {
    throw new AiDomainError('STUDENT_AI_DISABLED_BY_TUTOR');
  }
  if (input.mode === 'PERSONALIZED_PRACTICE' && !policy.allowPersonalizedDrills) {
    throw new AiDomainError('STUDENT_AI_DISABLED_BY_TUTOR');
  }

  const usedToday = await repo.countStudentTurnsToday(
    actor.id,
    enrollment.classId,
  );
  if (usedToday >= policy.dailyStudentQueryLimit) {
    throw new AiDomainError('DAILY_QUERY_LIMIT_EXCEEDED');
  }

  const openAssignments = await hasOpenUnsubmittedAssignments(
    [enrollment.classId],
    [enrollment.id],
    [enrollment.studentProfileId],
  );
  const asksForDirectAnswer = DIRECT_ANSWER_ASK_PATTERN.test(input.prompt);
  const mustUseSocraticGuardrail =
    policy.blockDirectAnswersOnOpenAssignments &&
    (openAssignments || asksForDirectAnswer);

  const studentNames = enrollment.studentProfile.fullName
    ? [enrollment.studentProfile.fullName]
    : [];
  const scrubbed = scrubPiiText(input.prompt, studentNames);

  const provider = getAiProvider();
  const reply = await provider.answerStudentTutor({
    mode: input.mode,
    className: enrollment.class.name,
    scrubbedPrompt: scrubbed.scrubbedText,
    mustUseSocraticGuardrail,
    vocabularyHints: [],
  });

  const guardrailApplied: StudentAiTutorTurnDTO['guardrailApplied'] =
    mustUseSocraticGuardrail
      ? 'SOCRATIC_HINT_ACTIVE_ASSIGNMENT'
      : scrubbed.piiScrubbedCount > 0
        ? 'PII_SCRUBBED'
        : 'NONE';

  const saved = await repo.createStudentAiTurnRecord({
    studentUserId: actor.id,
    classId: enrollment.classId,
    mode: input.mode,
    studentPrompt: scrubbed.scrubbedText,
    tutorResponse: reply.tutorResponse,
    guardrailApplied,
    vocabularyToReview:
      reply.vocabularyToReview as unknown as Prisma.InputJsonValue,
    personalizedMiniQuiz:
      reply.personalizedMiniQuiz as unknown as Prisma.InputJsonValue,
    promptTokens: reply.meta.promptTokens,
    completionTokens: reply.meta.completionTokens,
    estimatedCostUsdCents: reply.meta.estimatedCostUsdCents,
  });

  return mapTurnDTO(saved);
}
