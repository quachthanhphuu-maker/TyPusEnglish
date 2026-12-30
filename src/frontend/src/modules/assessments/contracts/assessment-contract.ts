import type {
  ProficiencyLevel,
  SubjectCode,
} from '@/modules/classes/contracts/class-contract';
import type { AttachmentDTO } from '@/modules/files/contracts/file-contract';
import type {
  AudioMetadataDTO,
  FlashcardItemDTO,
} from '@/modules/materials/contracts/material-contract';

export type { ProficiencyLevel, SubjectCode };

export const EXAM_STATUSES = ['ACTIVE', 'ARCHIVED'] as const;
export type ExamStatus = (typeof EXAM_STATUSES)[number];

export const QUESTION_TYPES = [
  'MCQ_SINGLE',
  'MCQ_MULTIPLE',
  'FILL_BLANK',
  'MATCHING',
  'ORDERING',
  'TRUE_FALSE',
  'WRITING',
  'LISTENING',
  'SPEAKING',
  'READING_COMPREHENSION',
  'FLASHCARD',
] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];

export const OBJECTIVE_AUTO_GRADABLE_TYPES = [
  'MCQ_SINGLE',
  'MCQ_MULTIPLE',
  'FILL_BLANK',
  'MATCHING',
  'ORDERING',
  'TRUE_FALSE',
  'FLASHCARD',
] as const;

export const ASSIGNMENT_STATUSES = [
  'DRAFT',
  'SCHEDULED',
  'PUBLISHED',
  'ARCHIVED',
] as const;
export type AssignmentStatus = (typeof ASSIGNMENT_STATUSES)[number];

export const ASSIGNMENT_TARGET_SCOPES = [
  'CLASS',
  'INDIVIDUAL_STUDENTS',
] as const;
export type AssignmentTargetScope = (typeof ASSIGNMENT_TARGET_SCOPES)[number];

export const LATE_SUBMISSION_POLICIES = [
  'ALLOW_LATE',
  'REJECT_LATE',
] as const;
export type LateSubmissionPolicy = (typeof LATE_SUBMISSION_POLICIES)[number];

export const SUBMISSION_SOURCES = ['STUDENT', 'TUTOR'] as const;
export type SubmissionSource = (typeof SUBMISSION_SOURCES)[number];

export const SUBMISSION_TIMING_STATUSES = [
  'NOT_SUBMITTED',
  'ON_TIME',
  'LATE',
] as const;
export type SubmissionTimingStatus = (typeof SUBMISSION_TIMING_STATUSES)[number];

export const GRADING_STATUSES = [
  'UNGRADED',
  'AUTO_GRADED',
  'PARTIALLY_GRADED',
  'GRADED',
  'RETURNED_FOR_REVISION',
] as const;
export type GradingStatus = (typeof GRADING_STATUSES)[number];

export type AssessmentErrorCode =
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'VALIDATION_ERROR'
  | 'EXAM_NOT_FOUND'
  | 'EXAM_ARCHIVED'
  | 'QUESTION_NOT_FOUND'
  | 'ASSIGNMENT_NOT_FOUND'
  | 'ASSIGNMENT_ARCHIVED'
  | 'ASSIGNMENT_NOT_OPEN'
  | 'ASSIGNMENT_ALREADY_PUBLISHED'
  | 'DEADLINE_PASSED_LATE_REJECTED'
  | 'RESUBMISSION_NOT_ALLOWED'
  | 'SUBMISSION_NOT_FOUND'
  | 'CLASS_NOT_FOUND'
  | 'CLASS_ARCHIVED'
  | 'STUDENT_PROFILE_NOT_FOUND'
  | 'ENROLLMENT_INACTIVE'
  | 'MATERIAL_NOT_FOUND'
  | 'ATTACHMENT_NOT_FOUND'
  | 'UNSUPPORTED_FILE_TYPE'
  | 'FILE_SIGNATURE_MISMATCH'
  | 'FILE_TOO_LARGE'
  | 'TOO_MANY_FILES'
  | 'STORAGE_QUOTA_EXCEEDED'
  | 'IDEMPOTENCY_KEY_REUSED_DIFFERENT_PAYLOAD'
  | 'RATE_LIMITED'
  | 'INTERNAL_ERROR';

export type AssessmentActionResult<T> =
  | { success: true; data: T }
  | {
      success: false;
      errorCode: AssessmentErrorCode;
      fieldErrors?: Partial<Record<string, string>>;
    };

// ============================================================================
// QUESTION CONFIGURATIONS & ANSWER PAYLOADS (04-008 .. 04-017)
// ============================================================================

export interface QuestionOptionAuthorDTO {
  id: string;
  position: number;
  text: string;
  imageUrl?: string | null;
  isCorrect: boolean;
}

export interface QuestionOptionRedactedDTO {
  id: string;
  position: number;
  text: string;
  imageUrl?: string | null;
}

export interface FillBlankSlotKey {
  slotId: string;
  acceptedAnswers: string[];
  caseSensitive?: boolean;
}

export interface MatchingPairAuthor {
  pairId: string;
  leftText: string;
  rightText: string;
  rightImageUrl?: string | null;
}

export interface MatchingPromptRedacted {
  leftItems: Array<{ pairId: string; leftText: string }>;
  rightChoices: Array<{ choiceId: string; rightText: string; rightImageUrl?: string | null }>;
}

export interface ReadingSubItemAuthor {
  subId: string;
  prompt: string;
  points: number;
  options: Array<{ id: string; text: string; isCorrect: boolean }>;
  explanation?: string | null;
}

export interface ReadingSubItemRedacted {
  subId: string;
  prompt: string;
  points: number;
  options: Array<{ id: string; text: string }>;
}

export interface QuestionAuthorMetadata {
  // FILL_BLANK (04-009)
  blanks?: FillBlankSlotKey[];
  // MATCHING (04-010)
  matchingPairs?: MatchingPairAuthor[];
  // ORDERING (04-011)
  orderedTokens?: string[];
  // TRUE_FALSE (04-012)
  correctBoolean?: boolean;
  // WRITING (04-013)
  minWords?: number | null;
  maxWords?: number | null;
  sampleAnswer?: string | null;
  // LISTENING (04-014)
  materialId?: string | null;
  attachmentId?: string | null;
  externalVideoEmbedUrl?: string | null;
  audioMetadata?: AudioMetadataDTO | null;
  // SPEAKING (04-015)
  maxRecordingSeconds?: number;
  // READING_COMPREHENSION (04-016)
  passageTitle?: string | null;
  passageText?: string | null;
  readingSubItems?: ReadingSubItemAuthor[];
  // FLASHCARD (04-017)
  flashcardItems?: FlashcardItemDTO[];
  // Printable Exam Paper & LaTeX display metadata (non-answer fields only)
  sectionTitle?: string | null;
  difficulty?: string | null;
  latexExpression?: string | null;
}

export interface QuestionStudentRedactedMetadata {
  // FILL_BLANK: only slot IDs, no acceptedAnswers!
  blankSlotIds?: string[];
  // MATCHING: shuffled right choices, no pairing key!
  matchingPrompt?: MatchingPromptRedacted;
  // ORDERING: shuffled tokens only!
  shuffledTokens?: string[];
  // WRITING
  minWords?: number | null;
  maxWords?: number | null;
  // LISTENING
  mediaDownloadUrl?: string | null;
  externalVideoEmbedUrl?: string | null;
  audioMetadata?: AudioMetadataDTO | null;
  // SPEAKING
  maxRecordingSeconds?: number;
  // READING_COMPREHENSION: options without isCorrect!
  passageTitle?: string | null;
  passageText?: string | null;
  readingSubItems?: ReadingSubItemRedacted[];
  // FLASHCARD
  flashcardItems?: FlashcardItemDTO[];
}

export interface ExamQuestionAuthorDTO {
  id: string;
  position: number;
  questionType: QuestionType;
  prompt: string;
  points: number;
  explanation: string | null;
  rubric: string | null;
  options: QuestionOptionAuthorDTO[];
  metadata: QuestionAuthorMetadata;
}

export interface StudentQuestionRedactedDTO {
  id: string;
  position: number;
  questionType: QuestionType;
  prompt: string;
  points: number;
  options: QuestionOptionRedactedDTO[];
  metadata: QuestionStudentRedactedMetadata;
}

export interface StudentQuestionRevealedDTO extends ExamQuestionAuthorDTO {}

// ============================================================================
// QUESTION BANK / EXAMS (04-007, EXM-01)
// ============================================================================

export interface ExamSummaryDTO {
  id: string;
  title: string;
  description: string | null;
  subjectCode: SubjectCode;
  gradeLevel: string;
  proficiencyLevel: ProficiencyLevel;
  tags: string[];
  questionCount: number;
  totalPoints: number;
  status: ExamStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ExamDetailDTO extends ExamSummaryDTO {
  questions: ExamQuestionAuthorDTO[];
}

export interface UpsertExamQuestionInput {
  position?: number;
  questionType: QuestionType;
  prompt: string;
  points: number;
  explanation?: string | null;
  rubric?: string | null;
  options?: Array<{
    position?: number;
    text: string;
    imageUrl?: string | null;
    isCorrect: boolean;
  }>;
  metadata?: QuestionAuthorMetadata;
}

export interface CreateExamInput {
  title: string;
  description?: string | null;
  subjectCode?: SubjectCode;
  gradeLevel?: string;
  proficiencyLevel?: ProficiencyLevel;
  tags?: string[];
  questions: UpsertExamQuestionInput[];
}

export interface UpdateExamInput {
  title?: string;
  description?: string | null;
  subjectCode?: SubjectCode;
  gradeLevel?: string;
  proficiencyLevel?: ProficiencyLevel;
  tags?: string[];
  questions?: UpsertExamQuestionInput[];
}

export interface ListExamsFilter {
  status?: ExamStatus | 'ALL';
  subjectCode?: SubjectCode | 'ALL';
  proficiencyLevel?: ProficiencyLevel | 'ALL';
  questionType?: QuestionType;
  search?: string;
  limit?: number;
  cursor?: string;
}

// ============================================================================
// ASSIGNMENTS, SCHEDULING, EXTENSIONS & ANALYTICS (04-001..006, 04-018, 04-030)
// ============================================================================

export interface AssignmentAttachedMaterialDTO {
  materialId: string;
  title: string;
  materialType: string;
  mimeType: string | null;
  downloadUrl: string | null;
}

export interface AssignmentExtensionDTO {
  id: string;
  assignmentId: string;
  studentProfileId: string;
  studentName: string;
  extendedDueAt: string;
  reason: string | null;
  updatedAt: string;
}

export interface AssignmentRosterStatsDTO {
  assignedCount: number;
  notSubmittedCount: number;
  submittedOnTimeCount: number;
  submittedLateCount: number;
  ungradedCount: number;
  gradedCount: number;
  returnedForRevisionCount: number;
  gradesPublishedCount: number;
  averagePublishedScore: number | null;
}

export interface TutorAssignmentSummaryDTO {
  id: string;
  classId: string;
  className: string;
  sourceExamId: string | null;
  currentVersionId: string | null;
  versionNumber: number;
  title: string;
  subjectCode: SubjectCode;
  status: AssignmentStatus;
  targetScope: AssignmentTargetScope;
  openAt: string | null;
  dueAt: string;
  scheduledPublishAt: string | null;
  publishedAt: string | null;
  latePolicy: LateSubmissionPolicy;
  allowResubmission: boolean;
  totalPoints: number;
  gradesPublishedAt: string | null;
  publishAnswerKey: boolean;
  stats: AssignmentRosterStatsDTO;
  createdAt: string;
  updatedAt: string;
}

export interface TutorAssignmentStudentStatusRowDTO {
  enrollmentId: string;
  studentProfileId: string;
  studentName: string;
  hasAccount: boolean;
  effectiveDueAt: string;
  hasExtension: boolean;
  timingStatus: SubmissionTimingStatus;
  gradingStatus: GradingStatus;
  latestSubmissionId: string | null;
  attemptCount: number;
  submittedAt: string | null;
  source: SubmissionSource | null;
  totalScore: number | null; // null = ungraded/missing; 0 = explicit zero!
  isGradePublished: boolean;
}

export interface TutorAssignmentDetailDTO extends TutorAssignmentSummaryDTO {
  instructions: string | null;
  targetStudentProfileIds: string[];
  questions: ExamQuestionAuthorDTO[];
  attachments: AttachmentDTO[];
  attachedMaterials: AssignmentAttachedMaterialDTO[];
  extensions: AssignmentExtensionDTO[];
  rosterStatuses: TutorAssignmentStudentStatusRowDTO[];
}

export interface CreateAssignmentInput {
  classId: string;
  title: string;
  instructions?: string | null;
  sourceExamId?: string | null;
  customQuestions?: UpsertExamQuestionInput[];
  targetScope?: AssignmentTargetScope;
  targetStudentProfileIds?: string[];
  openAt?: string | null;
  dueAt: string;
  scheduledPublishAt?: string | null;
  publishNow?: boolean;
  latePolicy?: LateSubmissionPolicy;
  allowResubmission?: boolean;
  maxPointsOverride?: number | null;
  attachmentIds?: string[];
  attachedMaterialIds?: string[];
}

export interface CreateQuickClassAssignmentInput {
  classId: string;
  attachmentIds: string[];
  dueAt: string;
  openAt?: string | null;
}

export interface TutorClassAssignmentAttachmentDTO {
  id: string;
  fileName: string;
  detectedMimeType: string;
  sizeBytes: number;
  downloadUrl: string;
}

export interface TutorClassAssignmentItemDTO {
  id: string;
  classId: string;
  title: string;
  status: AssignmentStatus;
  dueAt: string;
  openAt: string | null;
  createdAt: string;
  publishedAt: string | null;
  submissionCount: number;
  assignedCount: number;
  attachments: TutorClassAssignmentAttachmentDTO[];
}

export interface UpdateAssignmentInput {
  title?: string;
  instructions?: string | null;
  sourceExamId?: string | null;
  customQuestions?: UpsertExamQuestionInput[];
  targetScope?: AssignmentTargetScope;
  targetStudentProfileIds?: string[];
  openAt?: string | null;
  dueAt?: string;
  scheduledPublishAt?: string | null;
  latePolicy?: LateSubmissionPolicy;
  allowResubmission?: boolean;
  maxPointsOverride?: number | null;
  attachmentIds?: string[];
  attachedMaterialIds?: string[];
}

export interface GrantAssignmentExtensionInput {
  extendedDueAt: string;
  reason?: string | null;
}

// ============================================================================
// SUBMISSIONS, GRADING & STUDENT VIEWS (04-019..028, 04-031, 04-032)
// ============================================================================

export interface StudentAnswerPayload {
  questionId: string;
  selectedOptionIds?: string[]; // MCQ_SINGLE, MCQ_MULTIPLE
  blankAnswers?: Record<string, string>; // FILL_BLANK: slotId -> text
  matchingAnswers?: Record<string, string>; // MATCHING: pairId -> rightChoiceId
  orderedTokens?: string[]; // ORDERING
  booleanAnswer?: boolean; // TRUE_FALSE
  writtenText?: string | null; // WRITING / LISTENING written
  speakingAttachmentId?: string | null; // SPEAKING audio recording
  readingSubAnswers?: Record<string, string>; // READING_COMPREHENSION: subId -> optionId
  flashcardCompletedIds?: string[]; // FLASHCARD
}

export interface SubmitAssignmentWorkInput {
  idempotencyKey: string;
  answers?: StudentAnswerPayload[];
  submissionNote?: string | null;
  attachmentIds?: string[];
}

export interface TutorOfflineSubmissionInput {
  studentProfileId: string;
  submittedAt?: string | null;
  timingOverride?: 'ON_TIME' | 'LATE';
  overallScore?: number | null;
  overallFeedback?: string | null;
  answers?: Array<{
    questionId: string;
    answerPayload?: StudentAnswerPayload;
    awardedScore?: number | null;
    feedback?: string | null;
  }>;
  attachmentIds?: string[];
}

export interface GradeSubmissionInput {
  action: 'SAVE_GRADE' | 'RETURN_FOR_REVISION';
  overallScore?: number | null;
  overallFeedback?: string | null;
  questionGrades?: Array<{
    questionId: string;
    awardedScore: number | null;
    feedback?: string | null;
  }>;
}

export interface PublishAssignmentGradesInput {
  publishAnswerKey: boolean;
  enrollmentIds?: string[]; // omit to publish for all graded enrollments in the assignment
}

export interface SubmissionAttemptSummaryDTO {
  submissionId: string;
  attemptNumber: number;
  isLatest: boolean;
  source: SubmissionSource;
  timingStatus: 'ON_TIME' | 'LATE';
  gradingStatus: GradingStatus;
  submittedAt: string;
  // Redacted to null for students until grades are published:
  totalScore: number | null;
}

export interface SubmissionAnswerTutorDTO {
  questionId: string;
  answerPayload: StudentAnswerPayload;
  isCorrect: boolean | null;
  autoGraded: boolean;
  awardedScore: number | null;
  maxPoints: number;
  feedback: string | null;
}

export interface TutorSubmissionDetailDTO {
  submissionId: string;
  assignmentId: string;
  versionId: string;
  enrollmentId: string;
  studentProfileId: string;
  studentName: string;
  hasAccount: boolean;
  attemptNumber: number;
  isLatest: boolean;
  source: SubmissionSource;
  enteredByUserId: string;
  timingStatus: 'ON_TIME' | 'LATE';
  gradingStatus: GradingStatus;
  submittedAt: string;
  submissionNote: string | null;
  attachments: AttachmentDTO[];
  answers: SubmissionAnswerTutorDTO[];
  totalScore: number | null;
  maxPoints: number;
  overallFeedback: string | null;
  gradedAt: string | null;
  isGradePublished: boolean;
  attemptHistory: SubmissionAttemptSummaryDTO[];
}

export interface StudentAssignmentListItemDTO {
  assignmentId: string;
  classId: string;
  className: string;
  tutorName: string;
  subjectCode: SubjectCode;
  title: string;
  openAt: string | null;
  effectiveDueAt: string;
  hasExtension: boolean;
  latePolicy: LateSubmissionPolicy;
  canSubmitNow: boolean;
  timingStatus: SubmissionTimingStatus;
  gradingStatus: GradingStatus;
  totalPoints: number;
  // Populated ONLY after gradesPublishedAt is set for this student/assignment:
  publishedScore: number | null;
  gradesPublishedAt: string | null;
}

export interface StudentSubmissionAnswerViewDTO {
  questionId: string;
  answerPayload: StudentAnswerPayload;
  // Null before publication:
  isCorrect: boolean | null;
  awardedScore: number | null;
  feedback: string | null;
}

export interface StudentAssignmentDetailDTO extends StudentAssignmentListItemDTO {
  instructions: string | null;
  attachments: AttachmentDTO[];
  attachedMaterials: AssignmentAttachedMaterialDTO[];
  // Strictly redacted questions before answer-key publication:
  questions: StudentQuestionRedactedDTO[];
  // Populated ONLY when gradesPublishedAt !== null && publishAnswerKey === true:
  revealedQuestions: StudentQuestionRevealedDTO[] | null;
  latestSubmission: {
    submissionId: string;
    attemptNumber: number;
    source: SubmissionSource;
    timingStatus: 'ON_TIME' | 'LATE';
    gradingStatus: GradingStatus;
    submittedAt: string;
    submissionNote: string | null;
    attachments: AttachmentDTO[];
    answers: StudentSubmissionAnswerViewDTO[];
    // Populated ONLY when gradesPublishedAt !== null:
    publishedScore: number | null;
    publishedOverallFeedback: string | null;
  } | null;
  attemptHistory: SubmissionAttemptSummaryDTO[];
}
