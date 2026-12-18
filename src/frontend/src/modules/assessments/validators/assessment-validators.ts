import { z } from 'zod';
import {
  ASSIGNMENT_TARGET_SCOPES,
  LATE_SUBMISSION_POLICIES,
  QUESTION_TYPES,
  type UpsertExamQuestionInput,
} from '../contracts/assessment-contract';
import { AssessmentDomainError } from '../lib/errors';

const SUBJECT_CODES = [
  'ENGLISH',
  'MATH',
  'PHYSICS',
  'CHEMISTRY',
  'LITERATURE',
  'SCIENCE',
  'OTHER',
] as const;

const PROFICIENCY_LEVELS = [
  'UNSPECIFIED',
  'FOUNDATION',
  'BEGINNER',
  'ELEMENTARY',
  'PRE_INTERMEDIATE',
  'INTERMEDIATE',
  'UPPER_INTERMEDIATE',
  'ADVANCED',
  'EXAM_PREP',
] as const;

const CONTROL_CHARS_RE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;
const SAFE_EMBED_HOSTS = new Set([
  'www.youtube.com',
  'youtube.com',
  'www.youtube-nocookie.com',
  'youtube-nocookie.com',
  'player.vimeo.com',
]);

function hasNoControlChars(value: string): boolean {
  return !CONTROL_CHARS_RE.test(value);
}

export function isSafeExternalVideoEmbedUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase();
    if (!SAFE_EMBED_HOSTS.has(host)) return false;

    if (host.includes('youtube')) {
      return parsed.pathname.startsWith('/embed/') && parsed.pathname.length > '/embed/'.length;
    }
    if (host === 'player.vimeo.com') {
      return parsed.pathname.startsWith('/video/') && parsed.pathname.length > '/video/'.length;
    }
    return false;
  } catch {
    return false;
  }
}

const IsoDateTimeSchema = z
  .string()
  .trim()
  .refine((val) => !Number.isNaN(Date.parse(val)), 'INVALID_DATETIME');

const QuestionOptionInputSchema = z.object({
  position: z.number().int().nonnegative().optional(),
  text: z.string().trim().min(1, 'OPTION_TEXT_REQUIRED').max(2000),
  imageUrl: z.string().trim().max(2048).nullable().optional(),
  isCorrect: z.boolean(),
});

const FillBlankSlotSchema = z.object({
  slotId: z.string().trim().min(1).max(64),
  acceptedAnswers: z.array(z.string().trim().min(1).max(500)).min(1, 'ACCEPTED_ANSWER_REQUIRED'),
  caseSensitive: z.boolean().optional(),
});

const MatchingPairSchema = z.object({
  pairId: z.string().trim().min(1).max(64),
  leftText: z.string().trim().min(1).max(1000),
  rightText: z.string().trim().max(1000),
  rightImageUrl: z.string().trim().max(2048).nullable().optional(),
});

const ReadingSubItemSchema = z.object({
  subId: z.string().trim().min(1).max(64),
  prompt: z.string().trim().min(1).max(2000),
  points: z.number().nonnegative().max(1000),
  options: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(64),
        text: z.string().trim().min(1).max(1000),
        isCorrect: z.boolean(),
      }),
    )
    .min(2, 'READING_OPTIONS_MIN_2')
    .refine(
      (opts) => opts.filter((o) => o.isCorrect).length === 1,
      'READING_EXACTLY_ONE_CORRECT',
    ),
  explanation: z.string().max(2000).nullable().optional(),
});

const FlashcardItemSchema = z.object({
  id: z.string().trim().min(1).max(64),
  term: z.string().trim().min(1).max(255),
  definition: z.string().trim().min(1).max(2000),
  phonetic: z.string().trim().max(100).nullable().optional(),
  example: z.string().trim().max(2000).nullable().optional(),
  audioUrl: z.string().trim().max(2048).nullable().optional(),
  orderIndex: z.number().int().nonnegative(),
});

const AudioMetadataSchema = z.object({
  durationSeconds: z.number().positive().optional(),
  transcripts: z
    .array(
      z.object({
        startTime: z.number().nonnegative(),
        endTime: z.number().nonnegative(),
        text: z.string().max(2000),
      }),
    )
    .optional(),
  loopPoints: z
    .object({
      a: z.number().nonnegative(),
      b: z.number().nonnegative(),
    })
    .nullable()
    .optional(),
});

const QuestionAuthorMetadataSchema = z.object({
  blanks: z.array(FillBlankSlotSchema).optional(),
  matchingPairs: z.array(MatchingPairSchema).optional(),
  orderedTokens: z.array(z.string().trim().min(1).max(500)).optional(),
  correctBoolean: z.boolean().optional(),
  minWords: z.number().int().nonnegative().max(20000).nullable().optional(),
  maxWords: z.number().int().positive().max(20000).nullable().optional(),
  sampleAnswer: z.string().max(10000).nullable().optional(),
  materialId: z.string().trim().min(1).nullable().optional(),
  attachmentId: z.string().trim().min(1).nullable().optional(),
  externalVideoEmbedUrl: z
    .string()
    .trim()
    .max(2048)
    .refine(isSafeExternalVideoEmbedUrl, 'UNSAFE_VIDEO_EMBED_URL')
    .nullable()
    .optional(),
  audioMetadata: AudioMetadataSchema.nullable().optional(),
  maxRecordingSeconds: z.number().int().min(5).max(900).optional(),
  passageTitle: z.string().trim().max(500).nullable().optional(),
  passageText: z.string().max(30000).nullable().optional(),
  readingSubItems: z.array(ReadingSubItemSchema).optional(),
  flashcardItems: z.array(FlashcardItemSchema).optional(),
});

export const UpsertExamQuestionSchema = z
  .object({
    position: z.number().int().nonnegative().optional(),
    questionType: z.enum(QUESTION_TYPES),
    prompt: z
      .string()
      .trim()
      .min(1, 'PROMPT_REQUIRED')
      .max(10000, 'PROMPT_TOO_LONG')
      .refine(hasNoControlChars, 'INVALID_PROMPT'),
    points: z.number().nonnegative().max(1000),
    explanation: z.string().max(5000).nullable().optional(),
    rubric: z.string().max(5000).nullable().optional(),
    options: z.array(QuestionOptionInputSchema).max(20).optional(),
    metadata: QuestionAuthorMetadataSchema.optional(),
  })
  .superRefine((q, ctx) => {
    const opts = q.options ?? [];
    const meta = q.metadata ?? {};

    switch (q.questionType) {
      case 'MCQ_SINGLE': {
        if (opts.length < 2) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['options'],
            message: 'MCQ_SINGLE_REQUIRES_AT_LEAST_2_OPTIONS',
          });
        } else if (opts.filter((o) => o.isCorrect).length !== 1) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['options'],
            message: 'MCQ_SINGLE_REQUIRES_EXACTLY_ONE_CORRECT',
          });
        }
        break;
      }

      case 'MCQ_MULTIPLE': {
        if (opts.length < 2) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['options'],
            message: 'MCQ_MULTIPLE_REQUIRES_AT_LEAST_2_OPTIONS',
          });
        } else if (opts.filter((o) => o.isCorrect).length < 1) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['options'],
            message: 'MCQ_MULTIPLE_REQUIRES_AT_LEAST_ONE_CORRECT',
          });
        }
        break;
      }

      case 'FILL_BLANK': {
        if (!meta.blanks || meta.blanks.length < 1) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['metadata', 'blanks'],
            message: 'FILL_BLANK_SLOTS_REQUIRED',
          });
        } else {
          const seen = new Set<string>();
          for (const slot of meta.blanks) {
            if (seen.has(slot.slotId)) {
              ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: ['metadata', 'blanks'],
                message: 'DUPLICATE_BLANK_SLOT_ID',
              });
              break;
            }
            seen.add(slot.slotId);
          }
        }
        break;
      }

      case 'MATCHING': {
        if (!meta.matchingPairs || meta.matchingPairs.length < 2) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['metadata', 'matchingPairs'],
            message: 'MATCHING_REQUIRES_AT_LEAST_2_PAIRS',
          });
        } else {
          const seen = new Set<string>();
          for (const pair of meta.matchingPairs) {
            if (!pair.rightText.trim() && !pair.rightImageUrl) {
              ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: ['metadata', 'matchingPairs'],
                message: 'MATCHING_RIGHT_SIDE_REQUIRED',
              });
              break;
            }
            if (seen.has(pair.pairId)) {
              ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: ['metadata', 'matchingPairs'],
                message: 'DUPLICATE_MATCHING_PAIR_ID',
              });
              break;
            }
            seen.add(pair.pairId);
          }
        }
        break;
      }

      case 'ORDERING': {
        if (!meta.orderedTokens || meta.orderedTokens.length < 2) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['metadata', 'orderedTokens'],
            message: 'ORDERING_REQUIRES_AT_LEAST_2_TOKENS',
          });
        }
        break;
      }

      case 'TRUE_FALSE': {
        if (typeof meta.correctBoolean !== 'boolean') {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['metadata', 'correctBoolean'],
            message: 'TRUE_FALSE_BOOLEAN_KEY_REQUIRED',
          });
        }
        break;
      }

      case 'WRITING': {
        if (
          meta.minWords !== null &&
          meta.minWords !== undefined &&
          meta.maxWords !== null &&
          meta.maxWords !== undefined &&
          meta.minWords > meta.maxWords
        ) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['metadata', 'maxWords'],
            message: 'MIN_WORDS_EXCEEDS_MAX_WORDS',
          });
        }
        break;
      }

      case 'LISTENING': {
        const hasMediaSource = Boolean(
          meta.materialId || meta.attachmentId || meta.externalVideoEmbedUrl,
        );
        if (!hasMediaSource) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['metadata'],
            message: 'LISTENING_MEDIA_SOURCE_REQUIRED',
          });
        }
        if (opts.length > 0 && opts.filter((o) => o.isCorrect).length < 1) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['options'],
            message: 'LISTENING_OPTIONS_REQUIRE_CORRECT_KEY',
          });
        }
        break;
      }

      case 'SPEAKING': {
        break;
      }

      case 'READING_COMPREHENSION': {
        if (!meta.passageText || !meta.passageText.trim()) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['metadata', 'passageText'],
            message: 'READING_PASSAGE_REQUIRED',
          });
        }
        if (!meta.readingSubItems || meta.readingSubItems.length < 1) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['metadata', 'readingSubItems'],
            message: 'READING_SUB_ITEMS_REQUIRED',
          });
        }
        break;
      }

      case 'FLASHCARD': {
        if (!meta.flashcardItems || meta.flashcardItems.length < 1) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['metadata', 'flashcardItems'],
            message: 'FLASHCARD_ITEMS_REQUIRED',
          });
        }
        break;
      }
    }
  });

export const CreateExamSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'TITLE_REQUIRED')
    .max(255, 'TITLE_TOO_LONG')
    .refine(hasNoControlChars, 'INVALID_TITLE'),
  description: z.string().max(5000).nullable().optional(),
  subjectCode: z.enum(SUBJECT_CODES).optional().default('ENGLISH'),
  gradeLevel: z.string().trim().min(1).max(50).optional().default('ALL'),
  proficiencyLevel: z.enum(PROFICIENCY_LEVELS).optional().default('UNSPECIFIED'),
  tags: z.array(z.string().trim().min(1).max(50)).max(20).optional().default([]),
  questions: z
    .array(UpsertExamQuestionSchema)
    .min(1, 'AT_LEAST_ONE_QUESTION_REQUIRED')
    .max(200),
});

export const UpdateExamSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'TITLE_REQUIRED')
    .max(255, 'TITLE_TOO_LONG')
    .refine(hasNoControlChars, 'INVALID_TITLE')
    .optional(),
  description: z.string().max(5000).nullable().optional(),
  subjectCode: z.enum(SUBJECT_CODES).optional(),
  gradeLevel: z.string().trim().min(1).max(50).optional(),
  proficiencyLevel: z.enum(PROFICIENCY_LEVELS).optional(),
  tags: z.array(z.string().trim().min(1).max(50)).max(20).optional(),
  questions: z
    .array(UpsertExamQuestionSchema)
    .min(1, 'AT_LEAST_ONE_QUESTION_REQUIRED')
    .max(200)
    .optional(),
});

export const CreateAssignmentSchema = z
  .object({
    classId: z.string().trim().min(1, 'CLASS_ID_REQUIRED'),
    title: z
      .string()
      .trim()
      .min(1, 'TITLE_REQUIRED')
      .max(255, 'TITLE_TOO_LONG')
      .refine(hasNoControlChars, 'INVALID_TITLE'),
    instructions: z.string().max(20000).nullable().optional(),
    sourceExamId: z.string().trim().min(1).nullable().optional(),
    customQuestions: z.array(UpsertExamQuestionSchema).max(200).optional(),
    targetScope: z.enum(ASSIGNMENT_TARGET_SCOPES).optional().default('CLASS'),
    targetStudentProfileIds: z.array(z.string().trim().min(1)).max(200).optional().default([]),
    openAt: IsoDateTimeSchema.nullable().optional(),
    dueAt: IsoDateTimeSchema,
    scheduledPublishAt: IsoDateTimeSchema.nullable().optional(),
    publishNow: z.boolean().optional().default(false),
    latePolicy: z.enum(LATE_SUBMISSION_POLICIES).optional().default('ALLOW_LATE'),
    allowResubmission: z.boolean().optional().default(false),
    maxPointsOverride: z.number().nonnegative().max(10000).nullable().optional(),
    attachmentIds: z.array(z.string().trim().min(1)).max(20).optional().default([]),
    attachedMaterialIds: z.array(z.string().trim().min(1)).max(20).optional().default([]),
  })
  .superRefine((data, ctx) => {
    if (
      data.targetScope === 'INDIVIDUAL_STUDENTS' &&
      (!data.targetStudentProfileIds || data.targetStudentProfileIds.length === 0)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['targetStudentProfileIds'],
        message: 'TARGET_STUDENTS_REQUIRED',
      });
    }
    if (data.openAt && Date.parse(data.openAt) > Date.parse(data.dueAt)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['openAt'],
        message: 'OPEN_AT_MUST_PRECEDE_DUE_AT',
      });
    }
    if (data.scheduledPublishAt && Date.parse(data.scheduledPublishAt) > Date.parse(data.dueAt)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['scheduledPublishAt'],
        message: 'SCHEDULED_PUBLISH_MUST_PRECEDE_DUE_AT',
      });
    }
  });

export const CreateQuickClassAssignmentSchema = z
  .object({
    classId: z.string().trim().min(1, 'CLASS_ID_REQUIRED'),
    attachmentIds: z
      .array(z.string().trim().min(1))
      .min(1, 'ATTACHMENTS_REQUIRED')
      .max(20),
    dueAt: IsoDateTimeSchema,
    openAt: IsoDateTimeSchema.nullable().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.openAt && Date.parse(data.openAt) > Date.parse(data.dueAt)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['openAt'],
        message: 'OPEN_AT_MUST_PRECEDE_DUE_AT',
      });
    }
  });

export const UpdateAssignmentSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'TITLE_REQUIRED')
    .max(255, 'TITLE_TOO_LONG')
    .refine(hasNoControlChars, 'INVALID_TITLE')
    .optional(),
  instructions: z.string().max(20000).nullable().optional(),
  sourceExamId: z.string().trim().min(1).nullable().optional(),
  customQuestions: z.array(UpsertExamQuestionSchema).max(200).optional(),
  targetScope: z.enum(ASSIGNMENT_TARGET_SCOPES).optional(),
  targetStudentProfileIds: z.array(z.string().trim().min(1)).max(200).optional(),
  openAt: IsoDateTimeSchema.nullable().optional(),
  dueAt: IsoDateTimeSchema.optional(),
  scheduledPublishAt: IsoDateTimeSchema.nullable().optional(),
  latePolicy: z.enum(LATE_SUBMISSION_POLICIES).optional(),
  allowResubmission: z.boolean().optional(),
  maxPointsOverride: z.number().nonnegative().max(10000).nullable().optional(),
  attachmentIds: z.array(z.string().trim().min(1)).max(20).optional(),
  attachedMaterialIds: z.array(z.string().trim().min(1)).max(20).optional(),
});

export const GrantAssignmentExtensionSchema = z.object({
  extendedDueAt: IsoDateTimeSchema,
  reason: z.string().trim().max(1000).nullable().optional(),
});

export const StudentAnswerPayloadSchema = z.object({
  questionId: z.string().trim().min(1),
  selectedOptionIds: z.array(z.string().trim().min(1)).max(50).optional(),
  blankAnswers: z.record(z.string(), z.string().max(1000)).optional(),
  matchingAnswers: z.record(z.string(), z.string().max(256)).optional(),
  orderedTokens: z.array(z.string().max(500)).max(100).optional(),
  booleanAnswer: z.boolean().optional(),
  writtenText: z.string().max(50000).nullable().optional(),
  speakingAttachmentId: z.string().trim().min(1).nullable().optional(),
  readingSubAnswers: z.record(z.string(), z.string().max(128)).optional(),
  flashcardCompletedIds: z.array(z.string().trim().min(1)).max(500).optional(),
});

export const SubmitAssignmentWorkSchema = z.object({
  idempotencyKey: z
    .string()
    .trim()
    .min(4, 'IDEMPOTENCY_KEY_REQUIRED')
    .max(128, 'IDEMPOTENCY_KEY_TOO_LONG')
    .refine(hasNoControlChars, 'INVALID_IDEMPOTENCY_KEY'),
  answers: z.array(StudentAnswerPayloadSchema).max(200).optional().default([]),
  submissionNote: z.string().max(5000).nullable().optional(),
  attachmentIds: z.array(z.string().trim().min(1)).max(20).optional().default([]),
});

export const TutorOfflineSubmissionSchema = z.object({
  studentProfileId: z.string().trim().min(1, 'STUDENT_PROFILE_ID_REQUIRED'),
  submittedAt: IsoDateTimeSchema.nullable().optional(),
  timingOverride: z.enum(['ON_TIME', 'LATE']).optional(),
  overallScore: z.number().nonnegative().max(10000).nullable().optional(),
  overallFeedback: z.string().max(10000).nullable().optional(),
  answers: z
    .array(
      z.object({
        questionId: z.string().trim().min(1),
        answerPayload: StudentAnswerPayloadSchema.optional(),
        awardedScore: z.number().nonnegative().max(1000).nullable().optional(),
        feedback: z.string().max(5000).nullable().optional(),
      }),
    )
    .max(200)
    .optional()
    .default([]),
  attachmentIds: z.array(z.string().trim().min(1)).max(20).optional().default([]),
});

export const GradeSubmissionSchema = z.object({
  action: z.enum(['SAVE_GRADE', 'RETURN_FOR_REVISION']),
  overallScore: z.number().nonnegative().max(10000).nullable().optional(),
  overallFeedback: z.string().max(10000).nullable().optional(),
  questionGrades: z
    .array(
      z.object({
        questionId: z.string().trim().min(1),
        awardedScore: z.number().nonnegative().max(1000).nullable(),
        feedback: z.string().max(5000).nullable().optional(),
      }),
    )
    .max(200)
    .optional(),
});

export const PublishAssignmentGradesSchema = z.object({
  publishAnswerKey: z.boolean(),
  enrollmentIds: z.array(z.string().trim().min(1)).max(500).optional(),
});

export function parseAssessmentOrThrow<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of result.error.issues) {
      const field = issue.path.join('.') || '_root';
      if (!fieldErrors[field]) {
        fieldErrors[field] = issue.message;
      }
    }
    throw new AssessmentDomainError('VALIDATION_ERROR', fieldErrors);
  }
  return result.data;
}

export type ValidatedUpsertQuestion = UpsertExamQuestionInput;
