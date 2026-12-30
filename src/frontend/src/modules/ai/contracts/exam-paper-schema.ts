import { z } from 'zod';
import { SUBJECT_CODES } from '@/modules/classes/contracts/class-contract';

export const EXAM_PAPER_DIFFICULTIES = ['EASY', 'MEDIUM', 'HARD'] as const;
export type ExamPaperDifficulty = (typeof EXAM_PAPER_DIFFICULTIES)[number];

export const EXAM_PAPER_QUESTION_TYPES = ['MCQ_SINGLE', 'WRITING'] as const;
export type ExamPaperQuestionType = (typeof EXAM_PAPER_QUESTION_TYPES)[number];

export const EXAM_FALLBACK_REASONS = [
  'MISSING_API_KEY',
  'API_ERROR',
  'TIMEOUT',
  'INVALID_OUTPUT',
] as const;
export type ExamFallbackReason = (typeof EXAM_FALLBACK_REASONS)[number];

export const ExamPaperOptionSchema = z.object({
  id: z.string().trim().min(1).max(64),
  text: z.string().trim().min(1).max(1000),
  isCorrect: z.boolean(),
});

export const ExamPaperQuestionSchema = z
  .object({
    id: z.string().trim().min(1).max(64),
    sectionId: z.string().trim().min(1).max(64),
    questionType: z.enum(EXAM_PAPER_QUESTION_TYPES),
    prompt: z.string().trim().min(3).max(4000),
    latexExpression: z.string().trim().max(1500).nullable().optional(),
    options: z.array(ExamPaperOptionSchema).max(8).optional(),
    sampleAnswer: z.string().trim().max(4000).nullable().optional(),
    explanation: z.string().trim().max(4000).nullable().optional(),
    difficulty: z.enum(EXAM_PAPER_DIFFICULTIES),
    points: z.number().finite().positive().max(100),
  })
  .superRefine((q, ctx) => {
    if (q.questionType === 'MCQ_SINGLE') {
      if (!q.options || q.options.length < 2) {
        ctx.addIssue({
          code: 'custom',
          path: ['options'],
          message: 'MCQ_REQUIRES_AT_LEAST_2_OPTIONS',
        });
        return;
      }
      const correctCount = q.options.filter((o) => o.isCorrect).length;
      if (correctCount !== 1) {
        ctx.addIssue({
          code: 'custom',
          path: ['options'],
          message: 'MCQ_REQUIRES_EXACTLY_1_CORRECT_OPTION',
        });
      }
    }
  });

export const ExamPaperSectionSchema = z.object({
  id: z.string().trim().min(1).max(64),
  title: z.string().trim().min(1).max(200),
  instructions: z.string().trim().max(1000).nullable().optional(),
  questionType: z.enum(EXAM_PAPER_QUESTION_TYPES),
});

export const ExamPaperHeaderSchema = z.object({
  title: z.string().trim().min(2).max(200),
  subjectCode: z.enum(SUBJECT_CODES),
  gradeLevel: z.string().trim().min(1).max(80),
  topic: z.string().trim().min(1).max(300),
  durationMinutes: z.number().int().min(5).max(300),
  totalScore: z.number().finite().positive().max(100),
  centerName: z.string().trim().max(160).nullable().optional(),
  language: z.enum(['vi', 'en']).default('vi'),
});

export const ExamPaperGenerationMetaSchema = z.object({
  providerName: z.enum(['gemini-live', 'deterministic-structured']),
  isFallback: z.boolean(),
  fallbackReason: z.enum(EXAM_FALLBACK_REASONS).nullable(),
});

export const ExamPaperSchema = z
  .object({
    header: ExamPaperHeaderSchema,
    sections: z.array(ExamPaperSectionSchema).min(1).max(10),
    questions: z.array(ExamPaperQuestionSchema).min(1).max(55),
    generationMeta: ExamPaperGenerationMetaSchema.optional(),
  })
  .superRefine((paper, ctx) => {
    const sectionIds = new Set(paper.sections.map((s) => s.id));
    for (let i = 0; i < paper.questions.length; i += 1) {
      const q = paper.questions[i]!;
      if (!sectionIds.has(q.sectionId)) {
        ctx.addIssue({
          code: 'custom',
          path: ['questions', i, 'sectionId'],
          message: 'UNKNOWN_SECTION_ID',
        });
      }
    }
    const sumPoints = paper.questions.reduce((acc, q) => acc + q.points, 0);
    if (Math.abs(sumPoints - paper.header.totalScore) > 0.05) {
      ctx.addIssue({
        code: 'custom',
        path: ['header', 'totalScore'],
        message: 'TOTAL_SCORE_MISMATCH',
      });
    }
  });

export const DifficultyDistributionSchema = z
  .object({
    easy: z.number().int().min(0).max(100),
    medium: z.number().int().min(0).max(100),
    hard: z.number().int().min(0).max(100),
  })
  .superRefine((dist, ctx) => {
    if (dist.easy + dist.medium + dist.hard !== 100) {
      ctx.addIssue({
        code: 'custom',
        message: 'DIFFICULTY_DISTRIBUTION_MUST_SUM_100',
      });
    }
  });

export const SOURCE_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;
export type SourceImageMimeType = (typeof SOURCE_IMAGE_MIME_TYPES)[number];

const DATA_URL_IMAGE_RE = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/i;
const RAW_BASE64_RE = /^[A-Za-z0-9+/=\s]+$/;

export function extractNormalizedInlineImage(input: {
  sourceImageBase64?: string | null;
  sourceImageMimeType?: SourceImageMimeType | null;
}): { mimeType: SourceImageMimeType; data: string } | null {
  const raw = input.sourceImageBase64?.trim();
  if (!raw) return null;

  const dataUrlMatch = raw.match(DATA_URL_IMAGE_RE);
  if (dataUrlMatch) {
    const detectedMime = dataUrlMatch[1]!.toLowerCase() as SourceImageMimeType;
    const cleanBase64 = dataUrlMatch[2]!.replace(/\s+/g, '');
    if (!cleanBase64) return null;
    return {
      mimeType: input.sourceImageMimeType ?? detectedMime,
      data: cleanBase64,
    };
  }

  if (!input.sourceImageMimeType || !RAW_BASE64_RE.test(raw)) {
    return null;
  }
  const cleanBase64 = raw.replace(/\s+/g, '');
  if (!cleanBase64) return null;

  return {
    mimeType: input.sourceImageMimeType,
    data: cleanBase64,
  };
}

export const GenerateExamPaperInputSchema = z
  .object({
    title: z.string().trim().min(2).max(200),
    subjectCode: z.enum(SUBJECT_CODES).default('ENGLISH'),
    gradeLevel: z.string().trim().min(1).max(80),
    topic: z.string().trim().min(2).max(300),
    sourceText: z.string().trim().max(12000).nullable().optional(),
    sourceImageBase64: z.string().trim().max(6_000_000).nullable().optional(),
    sourceImageMimeType: z.enum(SOURCE_IMAGE_MIME_TYPES).nullable().optional(),
    durationMinutes: z.number().int().min(5).max(300).default(45),
    mcqCount: z.number().int().min(0).max(40).default(8),
    essayCount: z.number().int().min(0).max(15).default(2),
    difficultyDistribution: DifficultyDistributionSchema.default({
      easy: 40,
      medium: 40,
      hard: 20,
    }),
    totalScore: z.number().finite().min(1).max(100).default(10),
    customInstructions: z.string().trim().max(2000).nullable().optional(),
    centerName: z.string().trim().max(160).nullable().optional(),
    language: z.enum(['vi', 'en']).default('vi'),
  })
  .superRefine((input, ctx) => {
    if (input.mcqCount + input.essayCount < 1) {
      ctx.addIssue({
        code: 'custom',
        path: ['mcqCount'],
        message: 'AT_LEAST_ONE_QUESTION_REQUIRED',
      });
    }
    if (input.sourceImageBase64 && input.sourceImageBase64.trim().length > 0) {
      const normalized = extractNormalizedInlineImage({
        sourceImageBase64: input.sourceImageBase64,
        sourceImageMimeType: input.sourceImageMimeType ?? null,
      });
      if (!normalized) {
        ctx.addIssue({
          code: 'custom',
          path: ['sourceImageBase64'],
          message: 'INVALID_SOURCE_IMAGE_BASE64_OR_MIME',
        });
      }
    }
  });

export const RegenerateSingleQuestionInputSchema = z.object({
  questionId: z.string().trim().min(1).max(64),
  customHint: z.string().trim().max(500).nullable().optional(),
});

export const SaveAiExamDraftInputSchema = z.object({
  examPaper: ExamPaperSchema,
});

export type ExamPaperOptionDTO = z.infer<typeof ExamPaperOptionSchema>;
export type ExamPaperQuestionDTO = z.infer<typeof ExamPaperQuestionSchema>;
export type ExamPaperSectionDTO = z.infer<typeof ExamPaperSectionSchema>;
export type ExamPaperHeaderDTO = z.infer<typeof ExamPaperHeaderSchema>;
export type ExamPaperGenerationMetaDTO = z.infer<typeof ExamPaperGenerationMetaSchema>;
export type ExamPaperDTO = z.infer<typeof ExamPaperSchema>;
export type GenerateExamPaperInput = z.infer<typeof GenerateExamPaperInputSchema>;
export type RegenerateSingleQuestionInput = z.infer<typeof RegenerateSingleQuestionInputSchema>;
export type SaveAiExamDraftInput = z.infer<typeof SaveAiExamDraftInputSchema>;

/**
 * Helper to distribute `totalScore` cleanly across `count` questions rounded to 0.25 increments
 * so the sum ALWAYS equals `totalScore` within 0.01 tolerance.
 */
export function distributeExamPoints(
  mcqCount: number,
  essayCount: number,
  totalScore: number,
): { mcqPoints: number[]; essayPoints: number[] } {
  const totalCount = mcqCount + essayCount;
  if (totalCount <= 0) return { mcqPoints: [], essayPoints: [] };

  // Give essays ~2.5x weight of MCQs when both exist, else split evenly
  const mcqWeight = 1;
  const essayWeight = mcqCount > 0 && essayCount > 0 ? 2.5 : 1;
  const weightSum = mcqCount * mcqWeight + essayCount * essayWeight;

  const roundQuarter = (n: number) => Math.max(0.25, Math.round(n * 4) / 4);
  const mcqPoints: number[] = [];
  const essayPoints: number[] = [];

  for (let i = 0; i < mcqCount; i += 1) {
    mcqPoints.push(roundQuarter((totalScore * mcqWeight) / weightSum));
  }
  for (let i = 0; i < essayCount; i += 1) {
    essayPoints.push(roundQuarter((totalScore * essayWeight) / weightSum));
  }

  const currentSum =
    mcqPoints.reduce((a, b) => a + b, 0) + essayPoints.reduce((a, b) => a + b, 0);
  const diff = Math.round((totalScore - currentSum) * 100) / 100;

  if (Math.abs(diff) > 0.001) {
    if (essayPoints.length > 0) {
      const last = essayPoints[essayPoints.length - 1]!;
      essayPoints[essayPoints.length - 1] = Math.max(
        0.25,
        Math.round((last + diff) * 100) / 100,
      );
    } else if (mcqPoints.length > 0) {
      const last = mcqPoints[mcqPoints.length - 1]!;
      mcqPoints[mcqPoints.length - 1] = Math.max(
        0.25,
        Math.round((last + diff) * 100) / 100,
      );
    }
  }

  return { mcqPoints, essayPoints };
}
