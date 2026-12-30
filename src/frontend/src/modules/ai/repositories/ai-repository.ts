import 'server-only';

import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db/prisma';
import type {
  AiDraftKind,
  AiReviewStatus,
  AiStudentAssistMode,
  PlanTier,
} from '../contracts/ai-contract';

export async function findOrCreateEntitlement(userId: string) {
  const existing = await prisma.entitlement.findUnique({
    where: { userId },
  });
  if (existing) return existing;
  return prisma.entitlement.create({
    data: {
      userId,
      planTier: 'BASIC',
      status: 'ACTIVE',
      monthlyTokenLimit: 500_000,
      monthlyBudgetUsdCents: 1500,
    },
  });
}

export async function updateEntitlementRecord(
  userId: string,
  data: {
    planTier?: PlanTier;
    monthlyBudgetUsdCents?: number;
  },
) {
  const now = new Date();
  return prisma.entitlement.upsert({
    where: { userId },
    create: {
      userId,
      planTier: data.planTier ?? 'BASIC',
      status: 'ACTIVE',
      monthlyTokenLimit: 500_000,
      monthlyBudgetUsdCents: data.monthlyBudgetUsdCents ?? 1500,
      expiresAt:
        data.planTier === 'PRO'
          ? new Date(now.getTime() + 30 * 86_400_000)
          : null,
    },
    update: {
      ...(data.planTier !== undefined
        ? {
            planTier: data.planTier,
            status: 'ACTIVE',
            expiresAt:
              data.planTier === 'PRO'
                ? new Date(now.getTime() + 30 * 86_400_000)
                : null,
          }
        : {}),
      ...(data.monthlyBudgetUsdCents !== undefined
        ? { monthlyBudgetUsdCents: data.monthlyBudgetUsdCents }
        : {}),
    },
  });
}

export async function getMonthlyTutorAiUsage(
  ownerTutorId: string,
  now: Date = new Date(),
): Promise<{ usedTokens: number; usedCostUsdCents: number }> {
  const monthStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0),
  );

  const drafts = await prisma.aiDraftRecord.findMany({
    where: {
      ownerTutorId,
      createdAt: { gte: monthStart },
    },
    select: {
      promptTokens: true,
      completionTokens: true,
      estimatedCostUsdCents: true,
    },
  });

  let usedTokens = 0;
  let usedCostUsdCents = 0;
  for (const d of drafts) {
    usedTokens += d.promptTokens + d.completionTokens;
    usedCostUsdCents += d.estimatedCostUsdCents;
  }

  return { usedTokens, usedCostUsdCents };
}

export async function createAiDraftRecord(data: {
  ownerTutorId: string;
  kind: AiDraftKind;
  title: string;
  subjectCode: 'ENGLISH' | 'MATH' | 'PHYSICS' | 'CHEMISTRY' | 'LITERATURE' | 'SCIENCE' | 'OTHER';
  proficiencyLevel:
    | 'UNSPECIFIED'
    | 'FOUNDATION'
    | 'BEGINNER'
    | 'ELEMENTARY'
    | 'PRE_INTERMEDIATE'
    | 'INTERMEDIATE'
    | 'UPPER_INTERMEDIATE'
    | 'ADVANCED'
    | 'EXAM_PREP';
  providerName: string;
  promptTokens: number;
  completionTokens: number;
  estimatedCostUsdCents: number;
  piiScrubbedCount: number;
  payload: Prisma.InputJsonValue;
}) {
  return prisma.aiDraftRecord.create({
    data: {
      ...data,
      reviewStatus: 'DRAFT_PENDING_REVIEW',
    },
  });
}

export async function findTutorAiDrafts(
  ownerTutorId: string,
  filters: {
    kind?: AiDraftKind | 'ALL';
    reviewStatus?: AiReviewStatus | 'ALL';
  } = {},
) {
  return prisma.aiDraftRecord.findMany({
    where: {
      ownerTutorId,
      ...(filters.kind && filters.kind !== 'ALL' ? { kind: filters.kind } : {}),
      ...(filters.reviewStatus && filters.reviewStatus !== 'ALL'
        ? { reviewStatus: filters.reviewStatus }
        : {}),
    },
    orderBy: { createdAt: 'desc' },
  });
}

export async function findAiDraftById(draftId: string) {
  return prisma.aiDraftRecord.findUnique({
    where: { id: draftId },
  });
}

export async function updateAiDraftPayload(
  draftId: string,
  data: {
    payload: Prisma.InputJsonValue;
    title?: string;
    subjectCode?:
      | 'ENGLISH'
      | 'MATH'
      | 'PHYSICS'
      | 'CHEMISTRY'
      | 'LITERATURE'
      | 'SCIENCE'
      | 'OTHER';
    providerName?: string;
    addPromptTokens?: number;
    addCompletionTokens?: number;
    addEstimatedCostUsdCents?: number;
    addPiiScrubbedCount?: number;
  },
) {
  const existing = await prisma.aiDraftRecord.findUnique({
    where: { id: draftId },
    select: {
      promptTokens: true,
      completionTokens: true,
      estimatedCostUsdCents: true,
      piiScrubbedCount: true,
    },
  });

  return prisma.aiDraftRecord.update({
    where: { id: draftId },
    data: {
      payload: data.payload,
      ...(data.title !== undefined ? { title: data.title } : {}),
      ...(data.subjectCode !== undefined ? { subjectCode: data.subjectCode } : {}),
      ...(data.providerName !== undefined
        ? { providerName: data.providerName }
        : {}),
      ...(existing &&
      (data.addPromptTokens ||
        data.addCompletionTokens ||
        data.addEstimatedCostUsdCents ||
        data.addPiiScrubbedCount)
        ? {
            promptTokens: existing.promptTokens + (data.addPromptTokens ?? 0),
            completionTokens:
              existing.completionTokens + (data.addCompletionTokens ?? 0),
            estimatedCostUsdCents:
              existing.estimatedCostUsdCents +
              (data.addEstimatedCostUsdCents ?? 0),
            piiScrubbedCount:
              existing.piiScrubbedCount + (data.addPiiScrubbedCount ?? 0),
          }
        : {}),
    },
  });
}

export async function discardAiDraftRecord(draftId: string, actorUserId: string) {
  const now = new Date();
  return prisma.$transaction(async (tx) => {
    const updated = await tx.aiDraftRecord.update({
      where: { id: draftId },
      data: {
        reviewStatus: 'DISCARDED',
        reviewedAt: now,
      },
    });
    await tx.auditEvent.create({
      data: {
        actorUserId,
        module: 'ai',
        action: 'AI_DRAFT_DISCARDED',
        targetType: 'AiDraftRecord',
        targetId: draftId,
      },
    });
    return updated;
  });
}

export async function findTutorClassPolicies(ownerTutorId: string) {
  return prisma.class.findMany({
    where: {
      ownerTutorId,
      status: 'ACTIVE',
    },
    select: {
      id: true,
      name: true,
      aiPolicy: true,
    },
    orderBy: { name: 'asc' },
  });
}

export async function upsertClassAiPolicyRecord(data: {
  classId: string;
  ownerTutorId: string;
  studentAiEnabled: boolean;
  allowGrammarVocabExplain: boolean;
  allowStepByStepHints: boolean;
  allowPersonalizedDrills: boolean;
  dailyStudentQueryLimit: number;
}) {
  return prisma.classAiPolicy.upsert({
    where: { classId: data.classId },
    create: {
      ...data,
      blockDirectAnswersOnOpenAssignments: true,
    },
    update: {
      studentAiEnabled: data.studentAiEnabled,
      allowGrammarVocabExplain: data.allowGrammarVocabExplain,
      allowStepByStepHints: data.allowStepByStepHints,
      allowPersonalizedDrills: data.allowPersonalizedDrills,
      blockDirectAnswersOnOpenAssignments: true,
      dailyStudentQueryLimit: data.dailyStudentQueryLimit,
    },
    include: {
      class: { select: { name: true } },
    },
  });
}

export async function createStudentAiTurnRecord(data: {
  studentUserId: string;
  classId: string;
  mode: AiStudentAssistMode;
  studentPrompt: string;
  tutorResponse: string;
  guardrailApplied: string;
  vocabularyToReview: Prisma.InputJsonValue;
  personalizedMiniQuiz: Prisma.InputJsonValue;
  promptTokens: number;
  completionTokens: number;
  estimatedCostUsdCents: number;
}) {
  return prisma.studentAiTutorTurn.create({
    data,
  });
}

export async function countStudentTurnsToday(
  studentUserId: string,
  classId: string,
  now: Date = new Date(),
): Promise<number> {
  const dayStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0),
  );
  return prisma.studentAiTutorTurn.count({
    where: {
      studentUserId,
      classId,
      createdAt: { gte: dayStart },
    },
  });
}

export async function findRecentStudentTurns(
  studentUserId: string,
  limit = 20,
) {
  return prisma.studentAiTutorTurn.findMany({
    where: { studentUserId },
    orderBy: { createdAt: 'desc' },
    take: limit,
  });
}
