import type {
  QuestionType,
  SubjectCode,
} from './assessment-contract';
import type { PrintableExamCode } from '../lib/exam-print-utils';

export type { PrintableExamCode };

export type PublicQuizErrorCode =
  | 'VALIDATION_ERROR'
  | 'FORBIDDEN'
  | 'QUIZ_NOT_FOUND'
  | 'QUIZ_EXPIRED_OR_REVOKED'
  | 'RATE_LIMITED'
  | 'INTERNAL_ERROR';

export interface CreateExamShareLinkInput {
  examId: string;
  examCode?: PrintableExamCode;
  durationMinutes?: number;
  showScoreImmediately?: boolean;
  expiresInDays?: number | null;
}

export interface ExamShareAttemptItemDTO {
  id: string;
  studentName: string;
  studentNote: string | null;
  autoScore: number;
  maxPoints: number;
  submittedAt: string;
}

export interface ExamShareLinkItemDTO {
  id: string;
  examId: string;
  examTitle: string;
  token: string;
  sharePath: string;
  examCode: PrintableExamCode;
  durationMinutes: number;
  showScoreImmediately: boolean;
  isActive: boolean;
  isExpired: boolean;
  expiresAt: string | null;
  createdAt: string;
  attemptsCount: number;
  attempts: ExamShareAttemptItemDTO[];
}

/**
 * Strictly allowlisted public quiz option DTO.
 * MUST NEVER contain `isCorrect`.
 */
export interface PublicQuizOptionDTO {
  id: string;
  letter: string;
  text: string;
}

/**
 * Strictly allowlisted public quiz question DTO.
 * MUST NEVER contain `isCorrect`, `explanation`, `rubric`, `sampleAnswer`, or answer keys.
 */
export interface PublicQuizQuestionDTO {
  id: string;
  displayNumber: number;
  questionType: QuestionType;
  sectionTitle: string;
  prompt: string;
  latexExpression: string | null;
  points: number;
  options: PublicQuizOptionDTO[];
}

export interface PublicQuizSectionDTO {
  sectionTitle: string;
  questions: PublicQuizQuestionDTO[];
}

export interface PublicQuizPaperDTO {
  token: string;
  title: string;
  subjectCode: SubjectCode;
  gradeLevel: string;
  examCode: PrintableExamCode;
  durationMinutes: number;
  totalPoints: number;
  showScoreImmediately: boolean;
  expiresAt: string | null;
  sections: PublicQuizSectionDTO[];
  questions: PublicQuizQuestionDTO[];
}

export type PublicQuizAnswerValue =
  | string
  | string[]
  | boolean
  | {
      selectedOptionId?: string;
      selectedOptionIds?: string[];
      selectedLetter?: string;
      textAnswer?: string;
      text?: string;
    };

export interface PublicQuizAnswerEntryInput {
  questionId: string;
  selectedOptionId?: string;
  selectedOptionIds?: string[];
  selectedLetter?: string;
  textAnswer?: string;
  text?: string;
}

export interface SubmitPublicQuizInput {
  studentName: string;
  studentNote?: string | null;
  answers:
    | Record<string, PublicQuizAnswerValue>
    | PublicQuizAnswerEntryInput[];
}

export interface PublicQuizSubmitResultDTO {
  attemptId: string;
  studentName: string;
  submittedAt: string;
  showScoreImmediately: boolean;
  autoScore: number | null;
  maxPoints: number | null;
  correctCount: number | null;
  objectiveQuestionCount: number;
  manualQuestionCount: number;
}
