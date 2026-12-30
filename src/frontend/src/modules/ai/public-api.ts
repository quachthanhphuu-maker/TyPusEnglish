import 'server-only';

import { prisma } from '@/lib/db/prisma';
import type {
  AiProgressInsightPayloadDTO,
  AiSystemCostTelemetryBridgeDTO,
  PlanTier,
} from './contracts/ai-contract';
import { scrubPiiText } from './lib/pii-scrubber';
import {
  getAiProvider,
  type ProgressInsightPrompt,
} from './server/ai-provider';

export async function getAiSystemCostTelemetryBridge(): Promise<AiSystemCostTelemetryBridgeDTO> {
  const now = new Date();
  const monthStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0),
  );

  const [entitlements, drafts, studentTurns] = await Promise.all([
    prisma.entitlement.findMany({
      select: {
        userId: true,
        planTier: true,
        monthlyBudgetUsdCents: true,
        user: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    }),
    prisma.aiDraftRecord.findMany({
      select: {
        ownerTutorId: true,
        promptTokens: true,
        completionTokens: true,
        estimatedCostUsdCents: true,
        piiScrubbedCount: true,
        createdAt: true,
        ownerTutor: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    }),
    prisma.studentAiTutorTurn.findMany({
      select: {
        promptTokens: true,
        completionTokens: true,
        estimatedCostUsdCents: true,
        guardrailApplied: true,
        createdAt: true,
        class: {
          select: {
            ownerTutorId: true,
            ownerTutor: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
      },
    }),
  ]);

  const tutorMap = new Map<
    string,
    {
      tutorId: string;
      tutorName: string;
      planTier: PlanTier;
      generationsCount: number;
      usedTokensThisMonth: number;
      usedCostUsdCentsThisMonth: number;
      monthlyBudgetUsdCents: number;
    }
  >();

  for (const ent of entitlements) {
    tutorMap.set(ent.userId, {
      tutorId: ent.userId,
      tutorName: ent.user.name ?? 'Tutor',
      planTier: ent.planTier as PlanTier,
      generationsCount: 0,
      usedTokensThisMonth: 0,
      usedCostUsdCentsThisMonth: 0,
      monthlyBudgetUsdCents: ent.monthlyBudgetUsdCents,
    });
  }

  let totalGenerationsCount = 0;
  let totalPromptTokens = 0;
  let totalCompletionTokens = 0;
  let totalEstimatedCostUsdCents = 0;
  let totalPiiScrubbedEvents = 0;

  const ensureTutorEntry = (tutorId: string, tutorName: string) => {
    const existing = tutorMap.get(tutorId);
    if (existing) return existing;
    const created = {
      tutorId,
      tutorName,
      planTier: 'BASIC' as PlanTier,
      generationsCount: 0,
      usedTokensThisMonth: 0,
      usedCostUsdCentsThisMonth: 0,
      monthlyBudgetUsdCents: 1500,
    };
    tutorMap.set(tutorId, created);
    return created;
  };

  for (const draft of drafts) {
    totalGenerationsCount += 1;
    totalPromptTokens += draft.promptTokens;
    totalCompletionTokens += draft.completionTokens;
    totalEstimatedCostUsdCents += draft.estimatedCostUsdCents;
    totalPiiScrubbedEvents += draft.piiScrubbedCount;

    const entry = ensureTutorEntry(
      draft.ownerTutorId,
      draft.ownerTutor.name ?? 'Tutor',
    );
    entry.generationsCount += 1;
    if (draft.createdAt >= monthStart) {
      entry.usedTokensThisMonth +=
        draft.promptTokens + draft.completionTokens;
      entry.usedCostUsdCentsThisMonth += draft.estimatedCostUsdCents;
    }
  }

  for (const turn of studentTurns) {
    totalGenerationsCount += 1;
    totalPromptTokens += turn.promptTokens;
    totalCompletionTokens += turn.completionTokens;
    totalEstimatedCostUsdCents += turn.estimatedCostUsdCents;
    if (turn.guardrailApplied === 'PII_SCRUBBED') {
      totalPiiScrubbedEvents += 1;
    }

    const ownerTutorId = turn.class.ownerTutorId;
    const entry = ensureTutorEntry(
      ownerTutorId,
      turn.class.ownerTutor.name ?? 'Tutor',
    );
    entry.generationsCount += 1;
    if (turn.createdAt >= monthStart) {
      entry.usedTokensThisMonth += turn.promptTokens + turn.completionTokens;
      entry.usedCostUsdCentsThisMonth += turn.estimatedCostUsdCents;
    }
  }

  const byTutor = Array.from(tutorMap.values()).sort(
    (a, b) =>
      b.usedCostUsdCentsThisMonth - a.usedCostUsdCentsThisMonth ||
      b.generationsCount - a.generationsCount,
  );

  return {
    totalGenerationsCount,
    totalPromptTokens,
    totalCompletionTokens,
    totalEstimatedCostUsdCents,
    totalPiiScrubbedEvents,
    byTutor,
  };
}

export interface GenerateProgressInsightForReportBridgeInput
  extends ProgressInsightPrompt {
  redactNames?: string[];
}

export async function generateProgressInsightForReportBridge(
  input: GenerateProgressInsightForReportBridgeInput,
): Promise<{
  insight: AiProgressInsightPayloadDTO;
  providerName: 'gemini-live' | 'deterministic-structured';
}> {
  const namesToRedact = (input.redactNames ?? []).filter(Boolean);
  const scrubbedSummaries = (input.publishedFeedbackSummaries ?? []).map(
    (item) => scrubPiiText(item, namesToRedact).scrubbedText,
  );
  const scrubbedPeriodLabel = input.periodLabel
    ? scrubPiiText(input.periodLabel, namesToRedact).scrubbedText
    : undefined;

  const provider = getAiProvider();
  const { insight, meta } = await provider.summarizeProgressInsight({
    enrollmentId: input.enrollmentId,
    horizon: input.horizon,
    attendanceRatePercent: input.attendanceRatePercent,
    homeworkCompletionPercent: input.homeworkCompletionPercent,
    averageScorePercent: input.averageScorePercent,
    scoreTrendPercentages: input.scoreTrendPercentages,
    weakestSkill: input.weakestSkill,
    locale: input.locale,
    completedSessionsCount: input.completedSessionsCount,
    subjectCode: input.subjectCode,
    periodLabel: scrubbedPeriodLabel,
    publishedFeedbackSummaries: scrubbedSummaries,
  });

  return {
    insight,
    providerName: meta.providerName,
  };
}
