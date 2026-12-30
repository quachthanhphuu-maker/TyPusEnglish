import 'server-only';

import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db/prisma';
import { consumePersistentRateLimit } from '@/lib/rate-limit';
import type { UserDTO } from '@/modules/accounts/contracts/auth-contract';
import { getEnrollmentAssessmentAnalyticsBridge } from '@/modules/assessments/public-api';
import { getEnrollmentLessonAnalyticsBridge } from '@/modules/lessons/public-api';
import type {
  AiDraftKind,
  AiDraftPayloadUnion,
  AiDraftRecordDTO,
  AiExamVariantPayloadDTO,
  AiReviewStatus,
  CommitReviewedAiDraftInput,
  GenerateAiExamDraftInput,
  GenerateAiProgressInsightInput,
  GenerateAiTeachingToolDraftInput,
  GenerateAiWritingEvaluationInput,
  TutorEntitlementDTO,
  UpdateTutorEntitlementCapInput,
} from '../contracts/ai-contract';
import {
  ExamPaperQuestionSchema,
  ExamPaperSchema,
  extractNormalizedInlineImage,
  GenerateExamPaperInputSchema,
  RegenerateSingleQuestionInputSchema,
  SaveAiExamDraftInputSchema,
  type ExamPaperDTO,
  type GenerateExamPaperInput,
  type RegenerateSingleQuestionInput,
  type SaveAiExamDraftInput,
} from '../contracts/exam-paper-schema';
import { canAi } from '../lib/authorization';
import { AiDomainError } from '../lib/errors';
import { scrubPiiText } from '../lib/pii-scrubber';
import * as repo from '../repositories/ai-repository';
import { getAiProvider } from '../server/ai-provider';
import {
  assertAiZod,
  CommitReviewedAiDraftSchema,
  GenerateAiExamDraftSchema,
  GenerateAiProgressInsightSchema,
  GenerateAiTeachingToolDraftSchema,
  GenerateAiWritingEvaluationSchema,
  UpdateTutorEntitlementCapSchema,
} from '../validators/ai-validators';

function mapDraftDTO(row: {
  id: string;
  ownerTutorId: string;
  kind: AiDraftKind;
  title: string;
  subjectCode: AiDraftRecordDTO['subjectCode'];
  proficiencyLevel: AiDraftRecordDTO['proficiencyLevel'];
  reviewStatus: AiReviewStatus;
  providerName: string;
  promptTokens: number;
  completionTokens: number;
  estimatedCostUsdCents: number;
  piiScrubbedCount: number;
  payload: unknown;
  committedTargetType: string | null;
  committedTargetId: string | null;
  reviewedAt: Date | null;
  createdAt: Date;
}): AiDraftRecordDTO {
  return {
    id: row.id,
    ownerTutorId: row.ownerTutorId,
    kind: row.kind,
    title: row.title,
    subjectCode: row.subjectCode,
    proficiencyLevel: row.proficiencyLevel,
    reviewStatus: row.reviewStatus,
    providerName:
      row.providerName === 'gemini-live'
        ? 'gemini-live'
        : 'deterministic-structured',
    promptTokens: row.promptTokens,
    completionTokens: row.completionTokens,
    estimatedCostUsdCents: row.estimatedCostUsdCents,
    piiScrubbedCount: row.piiScrubbedCount,
    payload: row.payload as AiDraftPayloadUnion,
    committedTargetType:
      (row.committedTargetType as AiDraftRecordDTO['committedTargetType']) ??
      null,
    committedTargetId: row.committedTargetId ?? null,
    reviewedAt: row.reviewedAt ? row.reviewedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function getTutorEntitlement(
  actor: UserDTO,
): Promise<TutorEntitlementDTO> {
  if (!canAi(actor, 'TUTOR_ENTITLEMENT_READ')) {
    throw new AiDomainError('FORBIDDEN');
  }

  const [ent, usage] = await Promise.all([
    repo.findOrCreateEntitlement(actor.id),
    repo.getMonthlyTutorAiUsage(actor.id),
  ]);

  const now = new Date();
  const isProActive =
    ent.planTier === 'PRO' &&
    ent.status === 'ACTIVE' &&
    (!ent.expiresAt || ent.expiresAt.getTime() > now.getTime());

  return {
    userId: ent.userId,
    planTier: ent.planTier,
    status: ent.status,
    isProActive,
    monthlyTokenLimit: ent.monthlyTokenLimit,
    usedTokensThisMonth: usage.usedTokens,
    monthlyBudgetUsdCents: ent.monthlyBudgetUsdCents,
    usedCostUsdCentsThisMonth: usage.usedCostUsdCents,
    remainingBudgetUsdCents: Math.max(
      0,
      ent.monthlyBudgetUsdCents - usage.usedCostUsdCents,
    ),
    piiRedactionEnforced: true,
    expiresAt: ent.expiresAt ? ent.expiresAt.toISOString() : null,
    updatedAt: ent.updatedAt.toISOString(),
  };
}

export async function updateTutorEntitlementCap(
  actor: UserDTO,
  rawInput: UpdateTutorEntitlementCapInput,
): Promise<TutorEntitlementDTO> {
  if (!canAi(actor, 'TUTOR_ENTITLEMENT_UPDATE')) {
    throw new AiDomainError('FORBIDDEN');
  }
  const input = assertAiZod(UpdateTutorEntitlementCapSchema, rawInput);
  await repo.updateEntitlementRecord(actor.id, {
    planTier: input.planTier,
    monthlyBudgetUsdCents: input.monthlyBudgetUsdCents,
  });
  return getTutorEntitlement(actor);
}

async function assertProAndBudgetGate(actor: UserDTO): Promise<TutorEntitlementDTO> {
  const ent = await getTutorEntitlement(actor);
  if (!ent.isProActive) {
    throw new AiDomainError('PRO_ENTITLEMENT_REQUIRED');
  }
  if (
    ent.usedCostUsdCentsThisMonth >= ent.monthlyBudgetUsdCents ||
    ent.usedTokensThisMonth >= ent.monthlyTokenLimit
  ) {
    throw new AiDomainError('COST_BUDGET_EXCEEDED');
  }
  return ent;
}

export async function generateAiExamDraft(
  actor: UserDTO,
  rawInput: GenerateAiExamDraftInput,
): Promise<AiDraftRecordDTO> {
  if (!canAi(actor, 'TUTOR_AI_GENERATE')) {
    throw new AiDomainError('FORBIDDEN');
  }
  await assertProAndBudgetGate(actor);
  const input = assertAiZod(GenerateAiExamDraftSchema, rawInput);

  const studentNames: string[] = [];
  let materialContext = '';

  if (input.sourceMaterialId) {
    const mat = await prisma.material.findUnique({
      where: { id: input.sourceMaterialId },
      select: {
        id: true,
        ownerTutorId: true,
        title: true,
        description: true,
      },
    });
    if (!mat) throw new AiDomainError('MATERIAL_NOT_FOUND');
    if (mat.ownerTutorId !== actor.id) throw new AiDomainError('FORBIDDEN');
    materialContext = `${mat.title}: ${mat.description ?? ''}`;
  }

  const mistakeFocusHints: string[] = [];
  if (input.fromStudentMistakesProfileId) {
    const profile = await prisma.studentProfile.findUnique({
      where: { id: input.fromStudentMistakesProfileId },
      select: { id: true, ownerTutorId: true, fullName: true },
    });
    if (profile) {
      if (profile.ownerTutorId !== actor.id) throw new AiDomainError('FORBIDDEN');
      studentNames.push(profile.fullName);
      const wrongAnswers = await prisma.submissionAnswer.findMany({
        where: {
          isCorrect: false,
          submission: { studentProfileId: profile.id },
        },
        select: { questionId: true },
        take: 10,
      });
      if (wrongAnswers.length > 0) {
        mistakeFocusHints.push(
          `Targeted remediation (${wrongAnswers.length} past incorrect items)`,
        );
      }
    }
  }

  const rawSource = [input.sourcePassage ?? '', materialContext]
    .filter(Boolean)
    .join('\n');
  const scrubbedSource = scrubPiiText(rawSource, studentNames);
  const scrubbedTopic = scrubPiiText(input.topic ?? input.title, studentNames);

  const provider = getAiProvider();
  const { variants, meta } = await provider.generateExamVariants({
    title: input.title,
    subjectCode: input.subjectCode ?? 'ENGLISH',
    gradeLevel: input.gradeLevel ?? 'ALL',
    proficiencyLevel: input.proficiencyLevel ?? 'INTERMEDIATE',
    ageGroup: input.ageGroup ?? 'Teen / Young Adult',
    topic: scrubbedTopic.scrubbedText,
    sourceContext: scrubbedSource.scrubbedText,
    mistakeFocusHints,
    questionTypes: input.questionTypes,
    questionCount: input.questionCount,
    difficulty: input.difficulty ?? 'SAME',
    variantCount: input.variantCount ?? 1,
  });

  const created = await repo.createAiDraftRecord({
    ownerTutorId: actor.id,
    kind: 'EXAM_QUESTIONS',
    title: input.title,
    subjectCode: input.subjectCode ?? 'ENGLISH',
    proficiencyLevel: input.proficiencyLevel ?? 'INTERMEDIATE',
    providerName: meta.providerName,
    promptTokens: meta.promptTokens,
    completionTokens: meta.completionTokens,
    estimatedCostUsdCents: meta.estimatedCostUsdCents,
    piiScrubbedCount:
      scrubbedSource.piiScrubbedCount + scrubbedTopic.piiScrubbedCount,
    payload: {
      kind: 'EXAM_QUESTIONS',
      variants,
    } as unknown as Prisma.InputJsonValue,
  });

  return mapDraftDTO(created);
}

export async function generateAiTeachingToolDraft(
  actor: UserDTO,
  rawInput: GenerateAiTeachingToolDraftInput,
): Promise<AiDraftRecordDTO> {
  if (!canAi(actor, 'TUTOR_AI_GENERATE')) {
    throw new AiDomainError('FORBIDDEN');
  }
  await assertProAndBudgetGate(actor);
  const input = assertAiZod(GenerateAiTeachingToolDraftSchema, rawInput);

  let materialText = '';
  if (input.sourceMaterialId) {
    const mat = await prisma.material.findUnique({
      where: { id: input.sourceMaterialId },
      select: { id: true, ownerTutorId: true, title: true, description: true },
    });
    if (!mat) throw new AiDomainError('MATERIAL_NOT_FOUND');
    if (mat.ownerTutorId !== actor.id) throw new AiDomainError('FORBIDDEN');
    materialText = `${mat.title} ${mat.description ?? ''}`;
  }

  const combinedText = [input.topicOrSourceText, materialText]
    .filter(Boolean)
    .join('\n');
  const scrubbed = scrubPiiText(combinedText);
  const provider = getAiProvider();

  const promptArg = {
    kind: input.kind,
    title: input.title,
    subjectCode: input.subjectCode ?? 'ENGLISH',
    proficiencyLevel: input.proficiencyLevel ?? 'INTERMEDIATE',
    ageGroup: input.ageGroup ?? 'Teen / Adult',
    topicOrSourceText: scrubbed.scrubbedText,
    durationMinutes: input.durationMinutes ?? 60,
    planHorizon: input.planHorizon ?? 'WEEKLY',
    itemCount: input.itemCount ?? 6,
  };

  let payload: AiDraftPayloadUnion;
  let meta;

  switch (input.kind) {
    case 'FLASHCARD_DECK': {
      const res = await provider.generateFlashcards(promptArg);
      payload = { kind: 'FLASHCARD_DECK', deck: res.deck };
      meta = res.meta;
      break;
    }
    case 'PRINTABLE_WORKSHEET': {
      const res = await provider.generateWorksheet(promptArg);
      payload = { kind: 'PRINTABLE_WORKSHEET', worksheet: res.worksheet };
      meta = res.meta;
      break;
    }
    case 'LESSON_PLAN': {
      const res = await provider.generateLessonPlan(promptArg);
      payload = { kind: 'LESSON_PLAN', lessonPlan: res.lessonPlan };
      meta = res.meta;
      break;
    }
    case 'PERIODIC_TEACHING_PLAN': {
      const res = await provider.generatePeriodicPlan(promptArg);
      payload = {
        kind: 'PERIODIC_TEACHING_PLAN',
        teachingPlan: res.teachingPlan,
      };
      meta = res.meta;
      break;
    }
    case 'DIALOGUE_OR_STORY':
    case 'SIMPLIFIED_CONTENT': {
      const res = await provider.generateCreativeText(promptArg);
      payload = {
        kind: input.kind,
        textArtifact: res.textArtifact,
      };
      meta = res.meta;
      break;
    }
  }

  const created = await repo.createAiDraftRecord({
    ownerTutorId: actor.id,
    kind: input.kind,
    title: input.title,
    subjectCode: input.subjectCode ?? 'ENGLISH',
    proficiencyLevel: input.proficiencyLevel ?? 'INTERMEDIATE',
    providerName: meta.providerName,
    promptTokens: meta.promptTokens,
    completionTokens: meta.completionTokens,
    estimatedCostUsdCents: meta.estimatedCostUsdCents,
    piiScrubbedCount: scrubbed.piiScrubbedCount,
    payload: payload as unknown as Prisma.InputJsonValue,
  });

  return mapDraftDTO(created);
}

export async function generateAiWritingEvaluation(
  actor: UserDTO,
  rawInput: GenerateAiWritingEvaluationInput,
): Promise<AiDraftRecordDTO> {
  if (!canAi(actor, 'TUTOR_AI_GENERATE')) {
    throw new AiDomainError('FORBIDDEN');
  }
  await assertProAndBudgetGate(actor);
  const input = assertAiZod(GenerateAiWritingEvaluationSchema, rawInput);

  const sub = await prisma.submission.findUnique({
    where: { id: input.submissionId },
    include: {
      assignment: {
        select: {
          id: true,
          ownerTutorId: true,
          title: true,
          subjectCode: true,
        },
      },
      version: { select: { questionsSnapshot: true } },
      studentProfile: { select: { fullName: true } },
      answers: { where: { questionId: input.questionId } },
    },
  });

  if (!sub) {
    throw new AiDomainError('SUBMISSION_NOT_FOUND');
  }
  if (sub.assignment.ownerTutorId !== actor.id) {
    throw new AiDomainError('FORBIDDEN');
  }

  const answer = sub.answers[0];
  if (!answer) {
    throw new AiDomainError('SUBMISSION_NOT_FOUND', {
      questionId: 'ANSWER_NOT_FOUND',
    });
  }

  const questions = Array.isArray(sub.version?.questionsSnapshot)
    ? (sub.version.questionsSnapshot as Array<Record<string, unknown>>)
    : [];
  const question = questions.find((q) => q.id === input.questionId);
  const maxPoints = Number(answer.maxPoints) || Number(question?.points) || 10;

  const ansPayload = (answer.answerPayload ?? {}) as Record<string, unknown>;
  const rawStudentText =
    typeof ansPayload.text === 'string'
      ? ansPayload.text
      : typeof ansPayload.response === 'string'
        ? ansPayload.response
        : JSON.stringify(ansPayload);

  const names = sub.studentProfile?.fullName
    ? [sub.studentProfile.fullName]
    : [];
  const scrubbedEssay = scrubPiiText(rawStudentText, names);
  const scrubbedPrompt = scrubPiiText(
    String(question?.prompt ?? sub.assignment.title),
    names,
  );

  const provider = getAiProvider();
  const { evaluation, meta } = await provider.evaluateWriting({
    submissionId: sub.id,
    questionId: input.questionId,
    questionPrompt: scrubbedPrompt.scrubbedText,
    rubric: typeof question?.rubric === 'string' ? question.rubric : null,
    studentResponseText: scrubbedEssay.scrubbedText,
    maxPoints,
  });

  const created = await repo.createAiDraftRecord({
    ownerTutorId: actor.id,
    kind: 'WRITING_EVALUATION',
    title: `AI Writing Evaluation: ${sub.assignment.title}`,
    subjectCode: sub.assignment.subjectCode,
    proficiencyLevel: 'UNSPECIFIED',
    providerName: meta.providerName,
    promptTokens: meta.promptTokens,
    completionTokens: meta.completionTokens,
    estimatedCostUsdCents: meta.estimatedCostUsdCents,
    piiScrubbedCount:
      scrubbedEssay.piiScrubbedCount + scrubbedPrompt.piiScrubbedCount,
    payload: {
      kind: 'WRITING_EVALUATION',
      evaluation,
    } as unknown as Prisma.InputJsonValue,
  });

  return mapDraftDTO(created);
}

export async function generateAiProgressInsight(
  actor: UserDTO,
  rawInput: GenerateAiProgressInsightInput,
): Promise<AiDraftRecordDTO> {
  if (!canAi(actor, 'TUTOR_AI_GENERATE')) {
    throw new AiDomainError('FORBIDDEN');
  }
  await assertProAndBudgetGate(actor);
  const input = assertAiZod(GenerateAiProgressInsightSchema, rawInput);

  const enrollment = await prisma.enrollment.findUnique({
    where: { id: input.enrollmentId },
    include: {
      class: { select: { id: true, name: true, subject: true, ownerTutorId: true } },
      studentProfile: { select: { id: true, fullName: true } },
    },
  });
  if (!enrollment) {
    throw new AiDomainError('ENROLLMENT_NOT_FOUND');
  }
  if (enrollment.ownerTutorId !== actor.id) {
    throw new AiDomainError('FORBIDDEN');
  }

  // Strictly aggregate attendance & published assessments ONLY (zero PrivateLessonNote, zero Tuition!)
  const [lessonBridges, assessmentBridges] = await Promise.all([
    getEnrollmentLessonAnalyticsBridge({
      ownerTutorId: actor.id,
      enrollmentIds: [enrollment.id],
    }),
    getEnrollmentAssessmentAnalyticsBridge({
      ownerTutorId: actor.id,
      enrollmentIds: [enrollment.id],
    }),
  ]);

  const lb = lessonBridges[0];
  const ab = assessmentBridges[0];

  let weakestSkill: string | null = null;
  let lowestPct = 101;
  for (const sk of ab?.skillAggregates ?? []) {
    if (sk.maxPoints > 0) {
      const pct = (sk.earnedPoints / sk.maxPoints) * 100;
      if (pct < lowestPct) {
        lowestPct = pct;
        weakestSkill = sk.skill;
      }
    }
  }

  const provider = getAiProvider();
  const { insight, meta } = await provider.summarizeProgressInsight({
    enrollmentId: enrollment.id,
    horizon: input.horizon,
    attendanceRatePercent: lb?.attendanceRatePercent ?? 100,
    homeworkCompletionPercent: ab?.homeworkCompletionRatePercent ?? 0,
    averageScorePercent: ab?.averagePublishedScorePercent ?? null,
    scoreTrendPercentages: (ab?.publishedGrades ?? []).map((g) => g.percentage),
    weakestSkill,
  });

  const created = await repo.createAiDraftRecord({
    ownerTutorId: actor.id,
    kind: 'PROGRESS_REPORT_INSIGHT',
    title: `${enrollment.class.name} — ${input.horizon} Progress Insight`,
    subjectCode: enrollment.class.subject,
    proficiencyLevel: 'UNSPECIFIED',
    providerName: meta.providerName,
    promptTokens: meta.promptTokens,
    completionTokens: meta.completionTokens,
    estimatedCostUsdCents: meta.estimatedCostUsdCents,
    piiScrubbedCount: 1, // Student name scrubbed by not forwarding name to AI
    payload: {
      kind: 'PROGRESS_REPORT_INSIGHT',
      insight,
    } as unknown as Prisma.InputJsonValue,
  });

  return mapDraftDTO(created);
}

export async function listTutorAiDrafts(
  actor: UserDTO,
  filters: { kind?: AiDraftKind | 'ALL'; reviewStatus?: AiReviewStatus | 'ALL' } = {},
): Promise<AiDraftRecordDTO[]> {
  if (!canAi(actor, 'TUTOR_ENTITLEMENT_READ')) {
    throw new AiDomainError('FORBIDDEN');
  }
  const rows = await repo.findTutorAiDrafts(actor.id, filters);
  return rows.map(mapDraftDTO);
}

export async function getTutorAiDraftDetail(
  actor: UserDTO,
  draftId: string,
): Promise<AiDraftRecordDTO | null> {
  if (!actor || !actor.roles.includes('tutor')) {
    throw new AiDomainError('FORBIDDEN');
  }
  const row = await repo.findAiDraftById(draftId);
  if (!row) return null;
  if (!canAi(actor, 'TUTOR_AI_DRAFT_READ', { ownerTutorId: row.ownerTutorId })) {
    throw new AiDomainError('FORBIDDEN');
  }
  return mapDraftDTO(row);
}

export async function commitReviewedAiDraft(
  actor: UserDTO,
  draftId: string,
  rawInput: CommitReviewedAiDraftInput = {},
): Promise<AiDraftRecordDTO> {
  const existing = await repo.findAiDraftById(draftId);
  if (!existing) {
    throw new AiDomainError('DRAFT_NOT_FOUND');
  }
  if (
    !canAi(actor, 'TUTOR_AI_DRAFT_COMMIT_OR_DISCARD', {
      ownerTutorId: existing.ownerTutorId,
    })
  ) {
    throw new AiDomainError('FORBIDDEN');
  }
  if (existing.reviewStatus !== 'DRAFT_PENDING_REVIEW') {
    throw new AiDomainError('DRAFT_ALREADY_COMMITTED');
  }

  const input = assertAiZod(CommitReviewedAiDraftSchema, rawInput ?? {});
  const effectivePayload =
    (input.editedPayload as unknown as AiDraftPayloadUnion | undefined) ??
    (existing.payload as unknown as AiDraftPayloadUnion);

  if (effectivePayload.kind !== existing.kind) {
    throw new AiDomainError('VALIDATION_ERROR', {
      editedPayload: 'PAYLOAD_KIND_MISMATCH',
    });
  }

  const now = new Date();
  const updated = await prisma.$transaction(async (tx) => {
    let targetType: NonNullable<AiDraftRecordDTO['committedTargetType']>;
    let targetId: string;

    switch (effectivePayload.kind) {
      case 'EXAM_QUESTIONS': {
        if (effectivePayload.examPaper) {
          const parsedPaper = ExamPaperSchema.safeParse(effectivePayload.examPaper);
          if (!parsedPaper.success) {
            throw new AiDomainError('VALIDATION_ERROR', {
              examPaper: 'INVALID_EXAM_PAPER',
            });
          }
          const paper = parsedPaper.data;
          const sectionTitleById = new Map(
            paper.sections.map((sec) => [sec.id, sec.title]),
          );
          const descParts = [
            paper.header.centerName ? `Center: ${paper.header.centerName}` : null,
            `Topic: ${paper.header.topic}`,
            `Duration: ${paper.header.durationMinutes}m`,
          ].filter(Boolean);

          const exam = await tx.exam.create({
            data: {
              ownerTutorId: actor.id,
              title: paper.header.title,
              description: descParts.join(' | '),
              subjectCode: paper.header.subjectCode,
              gradeLevel: paper.header.gradeLevel,
              proficiencyLevel: existing.proficiencyLevel,
              tags: ['ai-reviewed', `duration:${paper.header.durationMinutes}`],
              status: 'ACTIVE',
            },
          });

          for (let i = 0; i < paper.questions.length; i += 1) {
            const q = paper.questions[i]!;
            const sectionTitle = sectionTitleById.get(q.sectionId) ?? 'PHẦN I. TRẮC NGHIỆM';
            // Store essay sample answer strictly in `rubric` (redacted on student DTOs)
            // and store ONLY non-answer display fields in `metadata`.
            const createdQ = await tx.examQuestion.create({
              data: {
                examId: exam.id,
                position: i,
                questionType: q.questionType,
                prompt: q.prompt,
                points: new Prisma.Decimal(q.points),
                explanation: q.explanation ?? null,
                rubric: q.questionType === 'WRITING' ? (q.sampleAnswer ?? null) : null,
                metadata: {
                  sectionTitle,
                  difficulty: q.difficulty,
                  ...(q.latexExpression ? { latexExpression: q.latexExpression } : {}),
                } as Prisma.InputJsonValue,
              },
            });

            if (Array.isArray(q.options)) {
              for (let optIdx = 0; optIdx < q.options.length; optIdx += 1) {
                const opt = q.options[optIdx]!;
                await tx.questionOption.create({
                  data: {
                    questionId: createdQ.id,
                    position: optIdx,
                    text: opt.text,
                    imageUrl: null,
                    isCorrect: Boolean(opt.isCorrect),
                  },
                });
              }
            }
          }

          targetType = 'EXAM';
          targetId = exam.id;
          break;
        }

        const variants = effectivePayload.variants ?? [];
        const chosen = variants[input.variantIndex ?? 0] ?? variants[0];
        if (!chosen) {
          throw new AiDomainError('VALIDATION_ERROR', {
            variantIndex: 'NO_EXAM_VARIANT_AVAILABLE',
          });
        }
        const exam = await tx.exam.create({
          data: {
            ownerTutorId: actor.id,
            title: chosen.title,
            description: chosen.description,
            subjectCode: existing.subjectCode,
            proficiencyLevel: existing.proficiencyLevel,
            tags: ['ai-reviewed'],
            status: 'ACTIVE',
          },
        });
        for (let i = 0; i < chosen.questions.length; i += 1) {
          const q = chosen.questions[i]!;
          const createdQ = await tx.examQuestion.create({
            data: {
              examId: exam.id,
              position: i,
              questionType: q.questionType,
              prompt: q.prompt,
              points: new Prisma.Decimal(q.points),
              explanation: q.explanation ?? null,
              rubric: q.rubric ?? null,
              metadata: (q.metadata ?? {}) as Prisma.InputJsonValue,
            },
          });
          if (Array.isArray(q.options)) {
            for (let optIdx = 0; optIdx < q.options.length; optIdx += 1) {
              const opt = q.options[optIdx]!;
              await tx.questionOption.create({
                data: {
                  questionId: createdQ.id,
                  position: optIdx,
                  text: opt.text,
                  imageUrl: opt.imageUrl ?? null,
                  isCorrect: Boolean(opt.isCorrect),
                },
              });
            }
          }
        }
        targetType = 'EXAM';
        targetId = exam.id;
        break;
      }

      case 'FLASHCARD_DECK': {
        const deck = effectivePayload.deck;
        const material = await tx.material.create({
          data: {
            ownerTutorId: actor.id,
            title: deck.title,
            description: deck.description,
            materialType: 'FLASHCARD_SET',
            subjectCode: existing.subjectCode,
            proficiencyLevel: existing.proficiencyLevel,
            tags: ['ai-reviewed'],
          },
        });
        const fcSet = await tx.flashcardSet.create({
          data: {
            ownerTutorId: actor.id,
            materialId: material.id,
            title: deck.title,
            description: deck.description,
            subjectCode: existing.subjectCode,
            proficiencyLevel: existing.proficiencyLevel,
          },
        });
        for (let i = 0; i < deck.cards.length; i += 1) {
          const c = deck.cards[i]!;
          await tx.flashcardItem.create({
            data: {
              setId: fcSet.id,
              term: c.term,
              definition: c.definition,
              phonetic: c.phonetic ?? null,
              example: c.example ?? null,
              orderIndex: c.orderIndex ?? i,
            },
          });
        }
        targetType = 'MATERIAL';
        targetId = material.id;
        break;
      }

      case 'PRINTABLE_WORKSHEET':
      case 'DIALOGUE_OR_STORY':
      case 'SIMPLIFIED_CONTENT': {
        const title =
          effectivePayload.kind === 'PRINTABLE_WORKSHEET'
            ? effectivePayload.worksheet.title
            : effectivePayload.textArtifact.title;
        const material = await tx.material.create({
          data: {
            ownerTutorId: actor.id,
            title,
            description: `Tutor-reviewed AI ${effectivePayload.kind.toLowerCase()}`,
            materialType:
              effectivePayload.kind === 'PRINTABLE_WORKSHEET'
                ? 'WORKSHEET'
                : 'DOCUMENT',
            subjectCode: existing.subjectCode,
            proficiencyLevel: existing.proficiencyLevel,
            tags: ['ai-reviewed'],
            metadata: effectivePayload as unknown as Prisma.InputJsonValue,
          },
        });
        targetType = 'MATERIAL';
        targetId = material.id;
        break;
      }

      case 'LESSON_PLAN':
      case 'PERIODIC_TEACHING_PLAN': {
        const isSingle = effectivePayload.kind === 'LESSON_PLAN';
        const planTitle = isSingle
          ? effectivePayload.lessonPlan.title
          : effectivePayload.teachingPlan.title;
        const plan = await tx.lessonPlan.create({
          data: {
            ownerTutorId: actor.id,
            title: planTitle,
            subjectCode: existing.subjectCode,
            durationMinutes: isSingle
              ? effectivePayload.lessonPlan.durationMinutes
              : 60,
            objectives: isSingle
              ? effectivePayload.lessonPlan.objectives
              : effectivePayload.teachingPlan.milestones.flatMap(
                  (m) => m.focusTopics,
                ),
            timelineStages: (isSingle
              ? effectivePayload.lessonPlan.timelineStages
              : effectivePayload.teachingPlan.milestones) as unknown as Prisma.InputJsonValue,
            notes: 'Tutor-reviewed AI lesson plan',
          },
        });
        targetType = 'LESSON_PLAN';
        targetId = plan.id;
        break;
      }

      case 'WRITING_EVALUATION': {
        const ev = effectivePayload.evaluation;
        const answer = await tx.submissionAnswer.findUnique({
          where: {
            submissionId_questionId: {
              submissionId: ev.submissionId,
              questionId: ev.questionId,
            },
          },
          include: {
            submission: {
              include: {
                assignment: { select: { ownerTutorId: true } },
              },
            },
          },
        });
        if (!answer || answer.submission.assignment.ownerTutorId !== actor.id) {
          throw new AiDomainError('SUBMISSION_NOT_FOUND');
        }
        await tx.submissionAnswer.update({
          where: { id: answer.id },
          data: {
            awardedScore: new Prisma.Decimal(ev.suggestedScore),
            feedback: ev.suggestedQuestionFeedback,
          },
        });
        // Strictly save draft evaluation without setting gradePublishedAt (`10-037`)
        await tx.submission.update({
          where: { id: ev.submissionId },
          data: {
            overallFeedback: ev.suggestedOverallFeedback,
          },
        });
        targetType = 'SUBMISSION_GRADE';
        targetId = ev.submissionId;
        break;
      }

      case 'PROGRESS_REPORT_INSIGHT': {
        const insight = effectivePayload.insight;
        if (input.targetReportId) {
          const rep = await tx.report.findUnique({
            where: { id: input.targetReportId },
            select: { id: true, ownerTutorId: true, status: true },
          });
          if (!rep || rep.ownerTutorId !== actor.id) {
            throw new AiDomainError('FORBIDDEN');
          }
          await tx.report.update({
            where: { id: rep.id },
            data: {
              strengths: insight.strengths.join('\n'),
              areasForImprovement: insight.weaknesses.join('\n'),
              tutorComments: insight.parentReportDraftNarrative,
              recommendedNextGoals: insight.recommendedNextGoals,
            },
          });
          targetType = 'REPORT_DRAFT';
          targetId = rep.id;
        } else {
          targetType = 'REPORT_DRAFT';
          targetId = existing.id;
        }
        break;
      }
    }

    const committedDraft = await tx.aiDraftRecord.update({
      where: { id: existing.id },
      data: {
        reviewStatus: 'APPROVED_COMMITTED',
        payload: effectivePayload as unknown as Prisma.InputJsonValue,
        committedTargetType: targetType,
        committedTargetId: targetId,
        reviewedAt: now,
      },
    });

    await tx.auditEvent.create({
      data: {
        actorUserId: actor.id,
        module: 'ai',
        action: 'AI_DRAFT_COMMITTED',
        targetType,
        targetId,
        metadata: {
          draftId: existing.id,
          kind: existing.kind,
        },
      },
    });

    return committedDraft;
  });

  return mapDraftDTO(updated);
}

export async function discardAiDraft(
  actor: UserDTO,
  draftId: string,
): Promise<{ id: string }> {
  const existing = await repo.findAiDraftById(draftId);
  if (!existing) {
    throw new AiDomainError('DRAFT_NOT_FOUND');
  }
  if (
    !canAi(actor, 'TUTOR_AI_DRAFT_COMMIT_OR_DISCARD', {
      ownerTutorId: existing.ownerTutorId,
    })
  ) {
    throw new AiDomainError('FORBIDDEN');
  }
  await repo.discardAiDraftRecord(existing.id, actor.id);
  return { id: existing.id };
}

const AI_EXAM_RATE_LIMIT_WINDOW_MS = 15 * 60_000;
const AI_EXAM_GEN_LIMIT = 3;
const AI_EXAM_REGEN_LIMIT = 30;

async function enforceAiExamRateLimit(
  identifier: string,
  limit: number,
): Promise<void> {
  const secret = process.env.AUTH_SECRET?.trim() || 'typus-ai-rate-limit-fallback';
  if (typeof prisma.$queryRaw !== 'function') {
    return;
  }
  const allowed = await consumePersistentRateLimit(
    prisma,
    identifier,
    secret,
    limit,
    AI_EXAM_RATE_LIMIT_WINDOW_MS,
  );
  if (!allowed) {
    throw new AiDomainError('RATE_LIMITED');
  }
}

function examPaperToVariant(examPaper: ExamPaperDTO): AiExamVariantPayloadDTO {
  const sectionTitleById = new Map(
    examPaper.sections.map((s) => [s.id, s.title]),
  );
  return {
    variantLabel: examPaper.header.language === 'en' ? 'Main Version' : 'Đề gốc',
    title: examPaper.header.title,
    description: `${examPaper.header.topic} (${examPaper.header.durationMinutes}m)`,
    difficulty: 'SAME',
    questions: examPaper.questions.map((q) => ({
      questionType: q.questionType,
      prompt: q.prompt,
      points: q.points,
      explanation: q.explanation ?? null,
      rubric: q.questionType === 'WRITING' ? (q.sampleAnswer ?? null) : null,
      metadata: {
        sectionTitle: sectionTitleById.get(q.sectionId) ?? 'PHẦN I. TRẮC NGHIỆM',
        difficulty: q.difficulty,
        ...(q.latexExpression ? { latexExpression: q.latexExpression } : {}),
      },
      options: q.options?.map((o) => ({
        text: o.text,
        isCorrect: o.isCorrect,
      })),
    })),
  };
}

export async function generateStructuredExamPaperDraft(
  actor: UserDTO,
  rawInput: GenerateExamPaperInput,
): Promise<AiDraftRecordDTO> {
  if (!canAi(actor, 'TUTOR_AI_GENERATE')) {
    throw new AiDomainError('FORBIDDEN');
  }
  await assertProAndBudgetGate(actor);
  await enforceAiExamRateLimit(`ai-exam-paper-gen:${actor.id}`, AI_EXAM_GEN_LIMIT);

  const input = assertAiZod(GenerateExamPaperInputSchema, rawInput);

  const scrubbedTopic = scrubPiiText(input.topic);
  const scrubbedSource = scrubPiiText(input.sourceText ?? '');
  const scrubbedInstructions = scrubPiiText(input.customInstructions ?? '');
  const totalPii =
    scrubbedTopic.piiScrubbedCount +
    scrubbedSource.piiScrubbedCount +
    scrubbedInstructions.piiScrubbedCount;

  const inlineImage = extractNormalizedInlineImage({
    sourceImageBase64: input.sourceImageBase64 ?? null,
    sourceImageMimeType: input.sourceImageMimeType ?? null,
  });

  const provider = getAiProvider();
  const { examPaper, meta } = await provider.generateStructuredExamPaper({
    title: input.title,
    subjectCode: input.subjectCode,
    gradeLevel: input.gradeLevel,
    topic: scrubbedTopic.scrubbedText,
    scrubbedSourceText: scrubbedSource.scrubbedText,
    durationMinutes: input.durationMinutes,
    mcqCount: input.mcqCount,
    essayCount: input.essayCount,
    difficultyDistribution: input.difficultyDistribution,
    totalScore: input.totalScore,
    scrubbedCustomInstructions: scrubbedInstructions.scrubbedText,
    centerName: input.centerName ?? null,
    language: input.language,
    inlineImage,
  });

  const validated = ExamPaperSchema.safeParse(examPaper);
  if (!validated.success) {
    throw new AiDomainError('VALIDATION_ERROR', {
      examPaper: 'INVALID_GENERATED_EXAM_PAPER',
    });
  }

  const created = await repo.createAiDraftRecord({
    ownerTutorId: actor.id,
    kind: 'EXAM_QUESTIONS',
    title: validated.data.header.title,
    subjectCode: validated.data.header.subjectCode,
    proficiencyLevel: 'INTERMEDIATE',
    providerName: meta.providerName,
    promptTokens: meta.promptTokens,
    completionTokens: meta.completionTokens,
    estimatedCostUsdCents: meta.estimatedCostUsdCents,
    piiScrubbedCount: totalPii,
    payload: {
      kind: 'EXAM_QUESTIONS',
      variants: [examPaperToVariant(validated.data)],
      examPaper: validated.data,
    } as unknown as Prisma.InputJsonValue,
  });

  return mapDraftDTO(created);
}

/**
 * Manual draft editing & saving remains available even on Basic / expired Pro (PRD §5).
 */
export async function updateAiExamDraft(
  actor: UserDTO,
  draftId: string,
  rawInput: SaveAiExamDraftInput,
): Promise<AiDraftRecordDTO> {
  const existing = await repo.findAiDraftById(draftId);
  if (!existing) {
    throw new AiDomainError('DRAFT_NOT_FOUND');
  }
  if (
    !canAi(actor, 'TUTOR_AI_DRAFT_COMMIT_OR_DISCARD', {
      ownerTutorId: existing.ownerTutorId,
    })
  ) {
    throw new AiDomainError('FORBIDDEN');
  }
  if (existing.reviewStatus !== 'DRAFT_PENDING_REVIEW') {
    throw new AiDomainError('DRAFT_ALREADY_COMMITTED');
  }
  if (existing.kind !== 'EXAM_QUESTIONS') {
    throw new AiDomainError('VALIDATION_ERROR', { kind: 'UNSUPPORTED_DRAFT_KIND' });
  }

  const input = assertAiZod(SaveAiExamDraftInputSchema, rawInput);
  const existingPayload = existing.payload as unknown as AiDraftPayloadUnion;
  const preservedMeta =
    existingPayload.kind === 'EXAM_QUESTIONS'
      ? existingPayload.examPaper?.generationMeta
      : undefined;

  const mergedPaper: ExamPaperDTO = {
    ...input.examPaper,
    ...(input.examPaper.generationMeta
      ? { generationMeta: input.examPaper.generationMeta }
      : preservedMeta
        ? { generationMeta: preservedMeta }
        : {}),
  };

  const updated = await repo.updateAiDraftPayload(draftId, {
    title: mergedPaper.header.title,
    subjectCode: mergedPaper.header.subjectCode,
    payload: {
      kind: 'EXAM_QUESTIONS',
      variants: [examPaperToVariant(mergedPaper)],
      examPaper: mergedPaper,
    } as unknown as Prisma.InputJsonValue,
  });

  return mapDraftDTO(updated);
}

export async function regenerateSingleExamQuestion(
  actor: UserDTO,
  draftId: string,
  rawInput: RegenerateSingleQuestionInput,
): Promise<AiDraftRecordDTO> {
  const existing = await repo.findAiDraftById(draftId);
  if (!existing) {
    throw new AiDomainError('DRAFT_NOT_FOUND');
  }
  if (
    !canAi(actor, 'TUTOR_AI_DRAFT_COMMIT_OR_DISCARD', {
      ownerTutorId: existing.ownerTutorId,
    })
  ) {
    throw new AiDomainError('FORBIDDEN');
  }
  if (existing.reviewStatus !== 'DRAFT_PENDING_REVIEW') {
    throw new AiDomainError('DRAFT_ALREADY_COMMITTED');
  }

  await assertProAndBudgetGate(actor);
  await enforceAiExamRateLimit(`ai-exam-paper-regen:${actor.id}`, AI_EXAM_REGEN_LIMIT);

  const input = assertAiZod(RegenerateSingleQuestionInputSchema, rawInput);
  const existingPayload = existing.payload as unknown as AiDraftPayloadUnion;
  if (
    existingPayload.kind !== 'EXAM_QUESTIONS' ||
    !existingPayload.examPaper
  ) {
    throw new AiDomainError('VALIDATION_ERROR', {
      examPaper: 'NO_STRUCTURED_EXAM_PAPER',
    });
  }

  const paper = existingPayload.examPaper;
  const targetIndex = paper.questions.findIndex((q) => q.id === input.questionId);
  if (targetIndex === -1) {
    throw new AiDomainError('VALIDATION_ERROR', {
      questionId: 'QUESTION_NOT_FOUND_IN_DRAFT',
    });
  }

  const targetQuestion = paper.questions[targetIndex]!;
  const targetSection =
    paper.sections.find((s) => s.id === targetQuestion.sectionId) ??
    paper.sections[0]!;
  const siblingPrompts = paper.questions
    .filter((_, i) => i !== targetIndex)
    .map((q) => q.prompt);

  const scrubbedHint = scrubPiiText(input.customHint ?? '');
  const provider = getAiProvider();
  const { question: candidate, meta } = await provider.regenerateSingleQuestion({
    header: paper.header,
    section: targetSection,
    targetQuestion,
    siblingPrompts,
    scrubbedCustomHint: scrubbedHint.scrubbedText,
  });

  // Strictly enforce invariants: preserve id, sectionId, questionType, difficulty, points
  const enforcedReplacement = {
    ...candidate,
    id: targetQuestion.id,
    sectionId: targetQuestion.sectionId,
    questionType: targetQuestion.questionType,
    difficulty: targetQuestion.difficulty,
    points: targetQuestion.points,
  };

  const validatedReplacement = ExamPaperQuestionSchema.safeParse(enforcedReplacement);
  if (!validatedReplacement.success) {
    throw new AiDomainError('VALIDATION_ERROR', {
      questionId: 'REGENERATED_QUESTION_INVALID',
    });
  }

  const nextQuestions = [...paper.questions];
  nextQuestions[targetIndex] = validatedReplacement.data;
  const nextPaper: ExamPaperDTO = {
    ...paper,
    questions: nextQuestions,
  };

  const updated = await repo.updateAiDraftPayload(draftId, {
    payload: {
      kind: 'EXAM_QUESTIONS',
      variants: [examPaperToVariant(nextPaper)],
      examPaper: nextPaper,
    } as unknown as Prisma.InputJsonValue,
    addPromptTokens: meta.promptTokens,
    addCompletionTokens: meta.completionTokens,
    addEstimatedCostUsdCents: meta.estimatedCostUsdCents,
    addPiiScrubbedCount: scrubbedHint.piiScrubbedCount,
  });

  return mapDraftDTO(updated);
}
