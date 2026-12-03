import type {
  AssessmentErrorCode,
  ExamQuestionAuthorDTO,
  QuestionType,
  UpsertExamQuestionInput,
} from '@/modules/assessments/contracts/assessment-contract';

export const KNOWN_ASSESSMENT_ERRORS: readonly AssessmentErrorCode[] = [
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'VALIDATION_ERROR',
  'EXAM_NOT_FOUND',
  'EXAM_ARCHIVED',
  'QUESTION_NOT_FOUND',
  'ASSIGNMENT_NOT_FOUND',
  'ASSIGNMENT_ARCHIVED',
  'ASSIGNMENT_NOT_OPEN',
  'ASSIGNMENT_ALREADY_PUBLISHED',
  'DEADLINE_PASSED_LATE_REJECTED',
  'RESUBMISSION_NOT_ALLOWED',
  'SUBMISSION_NOT_FOUND',
  'CLASS_NOT_FOUND',
  'CLASS_ARCHIVED',
  'STUDENT_PROFILE_NOT_FOUND',
  'ENROLLMENT_INACTIVE',
  'MATERIAL_NOT_FOUND',
  'ATTACHMENT_NOT_FOUND',
  'UNSUPPORTED_FILE_TYPE',
  'FILE_SIGNATURE_MISMATCH',
  'FILE_TOO_LARGE',
  'TOO_MANY_FILES',
  'STORAGE_QUOTA_EXCEEDED',
  'IDEMPOTENCY_KEY_REUSED_DIFFERENT_PAYLOAD',
  'RATE_LIMITED',
  'INTERNAL_ERROR',
] as const;

export function createDefaultQuestion(
  questionType: QuestionType,
  position: number,
): UpsertExamQuestionInput {
  const base: UpsertExamQuestionInput = {
    position,
    questionType,
    prompt: '',
    points: 10,
    explanation: null,
    rubric: null,
    options: [],
    metadata: {},
  };

  switch (questionType) {
    case 'MCQ_SINGLE':
    case 'MCQ_MULTIPLE':
      return {
        ...base,
        options: [
          { position: 0, text: '', isCorrect: true },
          { position: 1, text: '', isCorrect: false },
          { position: 2, text: '', isCorrect: false },
          { position: 3, text: '', isCorrect: false },
        ],
      };
    case 'FILL_BLANK':
      return {
        ...base,
        metadata: {
          blanks: [{ slotId: 'blank_1', acceptedAnswers: [''], caseSensitive: false }],
        },
      };
    case 'MATCHING':
      return {
        ...base,
        metadata: {
          matchingPairs: [
            { pairId: 'pair_1', leftText: '', rightText: '', rightImageUrl: null },
            { pairId: 'pair_2', leftText: '', rightText: '', rightImageUrl: null },
          ],
        },
      };
    case 'ORDERING':
      return {
        ...base,
        metadata: {
          orderedTokens: ['', '', ''],
        },
      };
    case 'TRUE_FALSE':
      return {
        ...base,
        metadata: {
          correctBoolean: true,
        },
      };
    case 'WRITING':
      return {
        ...base,
        points: 20,
        metadata: {
          minWords: 80,
          maxWords: 250,
          sampleAnswer: '',
        },
      };
    case 'LISTENING':
      return {
        ...base,
        metadata: {
          materialId: null,
          externalVideoEmbedUrl: null,
          audioMetadata: { transcripts: [] },
        },
      };
    case 'SPEAKING':
      return {
        ...base,
        points: 20,
        metadata: {
          maxRecordingSeconds: 120,
        },
      };
    case 'READING_COMPREHENSION':
      return {
        ...base,
        points: 20,
        metadata: {
          passageTitle: '',
          passageText: '',
          readingSubItems: [
            {
              subId: 'sub_1',
              prompt: '',
              points: 10,
              options: [
                { id: 'opt_1', text: '', isCorrect: true },
                { id: 'opt_2', text: '', isCorrect: false },
              ],
              explanation: '',
            },
          ],
        },
      };
    case 'FLASHCARD':
      return {
        ...base,
        metadata: {
          flashcardItems: [
            {
              id: 'fc_1',
              term: '',
              definition: '',
              phonetic: '',
              example: '',
              orderIndex: 0,
            },
          ],
        },
      };
  }
}

export function fromAuthorQuestionDTO(
  q: ExamQuestionAuthorDTO,
): UpsertExamQuestionInput {
  return {
    position: q.position,
    questionType: q.questionType,
    prompt: q.prompt,
    points: q.points,
    explanation: q.explanation,
    rubric: q.rubric,
    options: q.options.map((opt) => ({
      position: opt.position,
      text: opt.text,
      imageUrl: opt.imageUrl ?? null,
      isCorrect: opt.isCorrect,
    })),
    metadata: q.metadata ?? {},
  };
}
