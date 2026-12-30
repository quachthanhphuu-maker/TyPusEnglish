import type {
  ProficiencyLevel,
  SubjectCode,
} from '@/modules/classes/contracts/class-contract';
import type {
  FlashcardItemDTO,
  TimelineStageDTO,
} from '@/modules/materials/contracts/material-contract';
import type {
  QuestionType,
  UpsertExamQuestionInput,
} from '@/modules/assessments/contracts/assessment-contract';

export type { ProficiencyLevel, SubjectCode };

// ============================================================================
// ENUMS & CONSTANTS (Task 10: 10-001 .. 10-041 + Entitlements)
// Guardrails: Pro Entitlement check, PII scrubbing, Mandatory Human Review,
// Tutor-controlled Student AI permissions, Active-Exam Direct-Answer Lock!
// ============================================================================

export const PLAN_TIERS = ['BASIC', 'PRO'] as const;
export type PlanTier = (typeof PLAN_TIERS)[number];

export const ENTITLEMENT_STATUSES = ['ACTIVE', 'EXPIRED'] as const;
export type EntitlementStatus = (typeof ENTITLEMENT_STATUSES)[number];

export const AI_DRAFT_KINDS = [
  'EXAM_QUESTIONS', // 10-001..011, 10-019
  'FLASHCARD_DECK', // 10-012
  'PRINTABLE_WORKSHEET', // 10-013
  'LESSON_PLAN', // 10-014, 10-016
  'PERIODIC_TEACHING_PLAN', // 10-015 (weekly/monthly plan)
  'DIALOGUE_OR_STORY', // 10-017
  'SIMPLIFIED_CONTENT', // 10-018
  'WRITING_EVALUATION', // 10-020..024
  'PROGRESS_REPORT_INSIGHT', // 10-031..035
] as const;
export type AiDraftKind = (typeof AI_DRAFT_KINDS)[number];

export const AI_REVIEW_STATUSES = [
  'DRAFT_PENDING_REVIEW', // 10-036, 10-037: MUST NOT be assigned/published yet!
  'APPROVED_COMMITTED',
  'DISCARDED',
] as const;
export type AiReviewStatus = (typeof AI_REVIEW_STATUSES)[number];

export const AI_DIFFICULTY_ADJUSTMENTS = ['EASIER', 'SAME', 'HARDER'] as const;
export type AiDifficultyAdjustment = (typeof AI_DIFFICULTY_ADJUSTMENTS)[number];

export const AI_STUDENT_ASSIST_MODES = [
  'EXPLAIN_VOCAB_GRAMMAR', // 10-026
  'STEP_BY_STEP_HINT', // 10-027
  'PERSONALIZED_PRACTICE', // 10-028, 10-029
  'CONVERSATION_PRACTICE', // 10-025
] as const;
export type AiStudentAssistMode = (typeof AI_STUDENT_ASSIST_MODES)[number];

export type AiErrorCode =
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'VALIDATION_ERROR'
  | 'PRO_ENTITLEMENT_REQUIRED'
  | 'COST_BUDGET_EXCEEDED' // 10-039
  | 'DAILY_QUERY_LIMIT_EXCEEDED'
  | 'STUDENT_AI_DISABLED_BY_TUTOR' // 10-030
  | 'DIRECT_ANSWER_BLOCKED_ACTIVE_EXAM' // 10-041
  | 'HUMAN_REVIEW_REQUIRED' // 10-036, 10-037
  | 'DRAFT_NOT_FOUND'
  | 'DRAFT_ALREADY_COMMITTED'
  | 'CLASS_NOT_FOUND'
  | 'MATERIAL_NOT_FOUND'
  | 'SUBMISSION_NOT_FOUND'
  | 'ENROLLMENT_NOT_FOUND'
  | 'PROVIDER_UNAVAILABLE'
  | 'RATE_LIMITED'
  | 'INTERNAL_ERROR';

export type AiActionResult<T> =
  | { success: true; data: T }
  | {
      success: false;
      errorCode: AiErrorCode;
      fieldErrors?: Partial<Record<string, string>>;
    };

// ============================================================================
// ENTITLEMENTS & COST BUDGETS (ARCHITECTURE.md line 26, 10-039)
// ============================================================================

export interface TutorEntitlementDTO {
  userId: string;
  planTier: PlanTier;
  status: EntitlementStatus;
  isProActive: boolean;
  monthlyTokenLimit: number;
  usedTokensThisMonth: number;
  monthlyBudgetUsdCents: number;
  usedCostUsdCentsThisMonth: number;
  remainingBudgetUsdCents: number;
  piiRedactionEnforced: true; // 10-040
  expiresAt: string | null;
  updatedAt: string;
}

export interface UpdateTutorEntitlementCapInput {
  planTier?: PlanTier; // For local dev/pilot plan toggle & Pro testing
  monthlyBudgetUsdCents?: number; // 10-039 tutor-configurable spend cap
}

// ============================================================================
// TUTOR AI AUTHORING PAYLOADS (10-001 .. 10-019)
// ============================================================================

export interface AiExamVariantPayloadDTO {
  variantLabel: string; // e.g. "Version A", "Version B" (10-011)
  title: string;
  description: string;
  difficulty: AiDifficultyAdjustment;
  questions: UpsertExamQuestionInput[]; // 10-004..009
}

export interface AiFlashcardPayloadDTO {
  title: string;
  description: string;
  cards: Omit<FlashcardItemDTO, 'id'>[]; // 10-012
}

export interface AiWorksheetPayloadDTO {
  title: string;
  instructions: string;
  printableSections: Array<{
    heading: string;
    items: string[];
    answerKey: string[];
  }>; // 10-013
}

export interface AiLessonPlanPayloadDTO {
  title: string;
  durationMinutes: number;
  ageGroup: string; // 10-016
  objectives: string[];
  timelineStages: TimelineStageDTO[]; // 10-014
  ageAppropriateActivities: string[]; // 10-016
}

export interface AiPeriodicTeachingPlanPayloadDTO {
  horizon: 'WEEKLY' | 'MONTHLY'; // 10-015
  title: string;
  milestones: Array<{
    unitLabel: string;
    focusTopics: string[];
    activities: string[];
    assessmentCheck: string;
  }>;
}

export interface AiCreativeTextPayloadDTO {
  mode: 'DIALOGUE_OR_STORY' | 'SIMPLIFIED_CONTENT'; // 10-017, 10-018
  title: string;
  targetLevel: ProficiencyLevel;
  content: string;
  keyVocabulary: Array<{ term: string; meaningVi: string }>;
  comprehensionPrompts: string[];
}

// ============================================================================
// AI WRITING & GRADING SUGGESTIONS (10-020 .. 10-024, 10-037)
// ============================================================================

export interface AiWritingGrammarIssueDTO {
  originalSnippet: string;
  correctedSnippet: string;
  category: 'SPELLING' | 'GRAMMAR' | 'VOCABULARY' | 'COHERENCE'; // 10-021
  explanationVi: string; // 10-022
  explanationEn: string; // 10-022
}

export interface AiWritingEvaluationPayloadDTO {
  submissionId: string;
  questionId: string;
  suggestedScore: number; // 10-020 (draft only until tutor approves!)
  maxPoints: number;
  rubricBreakdown: Array<{ criterion: string; comment: string }>;
  issues: AiWritingGrammarIssueDTO[]; // 10-021, 10-022
  suggestedQuestionFeedback: string; // 10-023
  suggestedOverallFeedback: string; // 10-024
}

// ============================================================================
// AI PROGRESS SUMMARY & PARENT REPORT DRAFT (10-031 .. 10-035)
// ============================================================================

export interface AiProgressInsightPayloadDTO {
  enrollmentId: string;
  horizon: 'WEEKLY' | 'MONTHLY'; // 10-031
  executiveSummary: string; // 10-031
  strengths: string[]; // 10-032
  weaknesses: string[]; // 10-032
  recommendedNextGoals: string[]; // 10-033
  parentReportDraftNarrative: string; // 10-034
  declineWarning: {
    isDeclining: boolean; // 10-035
    reason: string | null;
    suggestedIntervention: string | null;
  };
}

export type AiDraftPayloadUnion =
  | {
      kind: 'EXAM_QUESTIONS';
      variants: AiExamVariantPayloadDTO[];
      examPaper?: import('./exam-paper-schema').ExamPaperDTO;
    }
  | { kind: 'FLASHCARD_DECK'; deck: AiFlashcardPayloadDTO }
  | { kind: 'PRINTABLE_WORKSHEET'; worksheet: AiWorksheetPayloadDTO }
  | { kind: 'LESSON_PLAN'; lessonPlan: AiLessonPlanPayloadDTO }
  | { kind: 'PERIODIC_TEACHING_PLAN'; teachingPlan: AiPeriodicTeachingPlanPayloadDTO }
  | { kind: 'DIALOGUE_OR_STORY'; textArtifact: AiCreativeTextPayloadDTO }
  | { kind: 'SIMPLIFIED_CONTENT'; textArtifact: AiCreativeTextPayloadDTO }
  | { kind: 'WRITING_EVALUATION'; evaluation: AiWritingEvaluationPayloadDTO }
  | { kind: 'PROGRESS_REPORT_INSIGHT'; insight: AiProgressInsightPayloadDTO };

export interface AiDraftRecordDTO {
  id: string;
  ownerTutorId: string;
  kind: AiDraftKind;
  title: string;
  subjectCode: SubjectCode;
  proficiencyLevel: ProficiencyLevel;
  reviewStatus: AiReviewStatus; // DRAFT_PENDING_REVIEW | APPROVED_COMMITTED | DISCARDED
  providerName: 'gemini-live' | 'deterministic-structured';
  promptTokens: number;
  completionTokens: number;
  estimatedCostUsdCents: number;
  piiScrubbedCount: number; // 10-040 verifiable PII scrubbing metric!
  payload: AiDraftPayloadUnion;
  committedTargetType: 'EXAM' | 'MATERIAL' | 'LESSON_PLAN' | 'SUBMISSION_GRADE' | 'REPORT_DRAFT' | null;
  committedTargetId: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

// ============================================================================
// AUTHORING & REVIEW INPUTS (10-001..024, 10-031..038)
// ============================================================================

export interface GenerateAiExamDraftInput {
  title: string;
  subjectCode?: SubjectCode;
  gradeLevel?: string;
  proficiencyLevel?: ProficiencyLevel;
  ageGroup?: string;
  topic?: string; // 10-001
  sourcePassage?: string | null; // 10-003
  sourceMaterialId?: string | null; // 10-002 PDF/Word/Image material reference
  fromStudentMistakesProfileId?: string | null; // 10-019 based on past wrong answers!
  questionTypes: QuestionType[]; // 10-004..008
  questionCount: number; // 1..25
  difficulty?: AiDifficultyAdjustment; // 10-010
  variantCount?: number; // 1..3 (10-011)
}

export interface GenerateAiTeachingToolDraftInput {
  kind:
    | 'FLASHCARD_DECK'
    | 'PRINTABLE_WORKSHEET'
    | 'LESSON_PLAN'
    | 'PERIODIC_TEACHING_PLAN'
    | 'DIALOGUE_OR_STORY'
    | 'SIMPLIFIED_CONTENT';
  title: string;
  subjectCode?: SubjectCode;
  gradeLevel?: string;
  proficiencyLevel?: ProficiencyLevel;
  ageGroup?: string; // 10-016
  topicOrSourceText: string;
  sourceMaterialId?: string | null;
  durationMinutes?: number; // 10-014
  planHorizon?: 'WEEKLY' | 'MONTHLY'; // 10-015
  itemCount?: number;
}

export interface GenerateAiWritingEvaluationInput {
  submissionId: string;
  questionId: string;
}

export interface GenerateAiProgressInsightInput {
  enrollmentId: string;
  horizon: 'WEEKLY' | 'MONTHLY';
}

export interface CommitReviewedAiDraftInput {
  variantIndex?: number; // for EXAM_QUESTIONS multi-version
  editedPayload?: AiDraftPayloadUnion; // Tutor's reviewed/edited version (10-036, 10-037)!
  targetReportId?: string | null; // optional existing draft report ID for 10-034
}

// ============================================================================
// TUTOR-CONTROLLED STUDENT AI ENGLISH TUTOR (10-025..030, 10-041)
// ============================================================================

export interface ClassAiPolicyDTO {
  id: string;
  classId: string;
  className: string;
  studentAiEnabled: boolean; // 10-030 (default false until Tutor enables!)
  allowGrammarVocabExplain: boolean; // 10-026
  allowStepByStepHints: boolean; // 10-027
  allowPersonalizedDrills: boolean; // 10-028, 10-029
  blockDirectAnswersOnOpenAssignments: boolean; // 10-041 (always enforced true or locked!)
  dailyStudentQueryLimit: number;
  updatedAt: string;
}

export interface UpsertClassAiPolicyInput {
  classId: string;
  studentAiEnabled: boolean;
  allowGrammarVocabExplain?: boolean;
  allowStepByStepHints?: boolean;
  allowPersonalizedDrills?: boolean;
  dailyStudentQueryLimit?: number;
}

export interface StudentAiTutorTurnDTO {
  id: string;
  mode: AiStudentAssistMode;
  studentPrompt: string;
  tutorResponse: string;
  guardrailApplied: 'NONE' | 'SOCRATIC_HINT_ACTIVE_ASSIGNMENT' | 'PII_SCRUBBED'; // 10-041
  vocabularyToReview: Array<{ term: string; definition: string; example: string }>; // 10-029
  personalizedMiniQuiz: Array<{
    prompt: string;
    options: string[];
    correctIndex: number;
    explanation: string;
  }>; // 10-028
  createdAt: string;
}

export interface AskStudentAiTutorInput {
  classId: string;
  mode: AiStudentAssistMode;
  prompt: string;
  activeAssignmentContextId?: string | null;
}

export interface StudentAiWorkspaceBundleDTO {
  enabledClasses: ClassAiPolicyDTO[];
  hasActiveOpenAssignments: boolean; // 10-041 indicator
  wordsNeedingReview: Array<{ term: string; definition: string; sourceTitle: string }>; // 10-029
  recentTurns: StudentAiTutorTurnDTO[];
  remainingQueriesToday: number;
}

// ============================================================================
// READ-ONLY BRIDGE FOR MODULE 11 (COST & USAGE OBSERVABILITY — 11-006)
// ============================================================================

export interface AiSystemCostTelemetryBridgeDTO {
  totalGenerationsCount: number;
  totalPromptTokens: number;
  totalCompletionTokens: number;
  totalEstimatedCostUsdCents: number;
  totalPiiScrubbedEvents: number;
  byTutor: Array<{
    tutorId: string;
    tutorName: string;
    planTier: PlanTier;
    generationsCount: number;
    usedTokensThisMonth: number;
    usedCostUsdCentsThisMonth: number;
    monthlyBudgetUsdCents: number;
  }>;
}
