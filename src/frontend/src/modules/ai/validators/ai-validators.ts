import { z } from 'zod';
import { QUESTION_TYPES } from '@/modules/assessments/contracts/assessment-contract';
import {
  PROFICIENCY_LEVELS,
  SUBJECT_CODES,
} from '@/modules/classes/contracts/class-contract';
import {
  AI_DIFFICULTY_ADJUSTMENTS,
  AI_STUDENT_ASSIST_MODES,
  PLAN_TIERS,
} from '../contracts/ai-contract';
import { AiDomainError } from '../lib/errors';

export const UpdateTutorEntitlementCapSchema = z
  .object({
    planTier: z.enum(PLAN_TIERS).optional(),
    monthlyBudgetUsdCents: z.number().int().min(0).max(500_000).optional(),
  })
  .refine(
    (v) => v.planTier !== undefined || v.monthlyBudgetUsdCents !== undefined,
    { message: 'EMPTY_UPDATE' },
  );

export const GenerateAiExamDraftSchema = z.object({
  title: z.string().trim().min(1, 'TITLE_REQUIRED').max(200),
  subjectCode: z.enum(SUBJECT_CODES).optional(),
  gradeLevel: z.string().trim().max(40).optional(),
  proficiencyLevel: z.enum(PROFICIENCY_LEVELS).optional(),
  ageGroup: z.string().trim().max(80).optional(),
  topic: z.string().trim().max(500).optional(),
  sourcePassage: z.string().trim().max(8000).nullable().optional(),
  sourceMaterialId: z.string().trim().min(1).nullable().optional(),
  fromStudentMistakesProfileId: z.string().trim().min(1).nullable().optional(),
  questionTypes: z.array(z.enum(QUESTION_TYPES)).min(1).max(11),
  questionCount: z.number().int().min(1).max(25),
  difficulty: z.enum(AI_DIFFICULTY_ADJUSTMENTS).optional(),
  variantCount: z.number().int().min(1).max(3).optional(),
});

export const GenerateAiTeachingToolDraftSchema = z.object({
  kind: z.enum([
    'FLASHCARD_DECK',
    'PRINTABLE_WORKSHEET',
    'LESSON_PLAN',
    'PERIODIC_TEACHING_PLAN',
    'DIALOGUE_OR_STORY',
    'SIMPLIFIED_CONTENT',
  ]),
  title: z.string().trim().min(1, 'TITLE_REQUIRED').max(200),
  subjectCode: z.enum(SUBJECT_CODES).optional(),
  gradeLevel: z.string().trim().max(40).optional(),
  proficiencyLevel: z.enum(PROFICIENCY_LEVELS).optional(),
  ageGroup: z.string().trim().max(80).optional(),
  topicOrSourceText: z.string().trim().min(1, 'TOPIC_OR_SOURCE_REQUIRED').max(8000),
  sourceMaterialId: z.string().trim().min(1).nullable().optional(),
  durationMinutes: z.number().int().min(15).max(300).optional(),
  planHorizon: z.enum(['WEEKLY', 'MONTHLY']).optional(),
  itemCount: z.number().int().min(1).max(30).optional(),
});

export const GenerateAiWritingEvaluationSchema = z.object({
  submissionId: z.string().trim().min(1, 'SUBMISSION_ID_REQUIRED'),
  questionId: z.string().trim().min(1, 'QUESTION_ID_REQUIRED'),
});

export const GenerateAiProgressInsightSchema = z.object({
  enrollmentId: z.string().trim().min(1, 'ENROLLMENT_ID_REQUIRED'),
  horizon: z.enum(['WEEKLY', 'MONTHLY']),
});

export const CommitReviewedAiDraftSchema = z.object({
  variantIndex: z.number().int().min(0).max(10).optional(),
  editedPayload: z.record(z.string(), z.unknown()).optional(),
  targetReportId: z.string().trim().min(1).nullable().optional(),
});

export const UpsertClassAiPolicySchema = z.object({
  classId: z.string().trim().min(1, 'CLASS_ID_REQUIRED'),
  studentAiEnabled: z.boolean(),
  allowGrammarVocabExplain: z.boolean().optional(),
  allowStepByStepHints: z.boolean().optional(),
  allowPersonalizedDrills: z.boolean().optional(),
  dailyStudentQueryLimit: z.number().int().min(1).max(500).optional(),
});

export const AskStudentAiTutorSchema = z.object({
  classId: z.string().trim().min(1, 'CLASS_ID_REQUIRED'),
  mode: z.enum(AI_STUDENT_ASSIST_MODES),
  prompt: z.string().trim().min(1, 'PROMPT_REQUIRED').max(2000),
  activeAssignmentContextId: z.string().trim().min(1).nullable().optional(),
});

export function assertAiZod<T>(schema: z.ZodType<T>, input: unknown): T {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Partial<Record<string, string>> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.length > 0 ? issue.path.join('.') : '_root';
      if (!fieldErrors[key]) {
        fieldErrors[key] = issue.message;
      }
    }
    throw new AiDomainError('VALIDATION_ERROR', fieldErrors);
  }
  return parsed.data;
}
