import type {
  ProficiencyLevel,
  SubjectCode,
} from '@/modules/classes/contracts/class-contract';

export type { ProficiencyLevel, SubjectCode };

// ============================================================================
// ENUMS & CONSTANTS (Task 06: 06-001 .. 06-025)
// Strictly NO Tuition and NO PrivateLessonNote (`docs/ARCHITECTURE.md` line 32)
// ============================================================================

export const REPORT_PERIOD_TYPES = [
  'WEEKLY',
  'MONTHLY',
  'COURSE_SUMMARY',
] as const;
export type ReportPeriodType = (typeof REPORT_PERIOD_TYPES)[number];

export const REPORT_STATUSES = ['DRAFT', 'PUBLISHED', 'ARCHIVED'] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

export const PROGRESS_COMPARISON_WINDOWS = ['WEEK', 'MONTH', 'YEAR'] as const;
export type ProgressComparisonWindow = (typeof PROGRESS_COMPARISON_WINDOWS)[number];

export const LEARNING_GOAL_METRIC_TYPES = [
  'AVERAGE_SCORE',
  'HOMEWORK_COMPLETION',
  'ATTENDANCE_RATE',
  'VOCABULARY_COUNT',
  'LEARNING_STREAK',
] as const;
export type LearningGoalMetricType = (typeof LEARNING_GOAL_METRIC_TYPES)[number];

export const LEARNING_GOAL_STATUSES = [
  'ACTIVE',
  'COMPLETED',
  'MISSED',
  'ARCHIVED',
] as const;
export type LearningGoalStatus = (typeof LEARNING_GOAL_STATUSES)[number];

export const LANGUAGE_SKILL_CATEGORIES = [
  'LISTENING',
  'SPEAKING',
  'READING',
  'WRITING',
  'GRAMMAR_VOCAB',
] as const;
export type LanguageSkillCategory = (typeof LANGUAGE_SKILL_CATEGORIES)[number];

export type ReportErrorCode =
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'VALIDATION_ERROR'
  | 'CLASS_NOT_FOUND'
  | 'STUDENT_PROFILE_NOT_FOUND'
  | 'ENROLLMENT_NOT_FOUND'
  | 'GOAL_NOT_FOUND'
  | 'REPORT_NOT_FOUND'
  | 'REPORT_ARCHIVED'
  | 'REPORT_ALREADY_EXISTS_FOR_PERIOD'
  | 'PARENT_LINK_BLOCKED'
  | 'RATE_LIMITED'
  | 'INTERNAL_ERROR';

export type ReportActionResult<T> =
  | { success: true; data: T }
  | {
      success: false;
      errorCode: ReportErrorCode;
      fieldErrors?: Partial<Record<string, string>>;
    };

// ============================================================================
// ANALYTICS SERIES, SKILLS & AT-RISK DETECTION (06-001 .. 06-008, 06-015)
// ============================================================================

export interface ScoreTrendPointDTO {
  submissionOrAssignmentId: string;
  title: string;
  date: string; // ISO-8601
  score: number;
  maxPoints: number;
  percentage: number; // 0..100
}

export interface SkillPerformanceItemDTO {
  skill: LanguageSkillCategory;
  earnedPoints: number;
  maxPoints: number;
  accuracyPercent: number | null; // null if 0 graded items for this skill
  questionCount: number;
}

export interface AtRiskStudentAlertDTO {
  enrollmentId: string;
  studentProfileId: string;
  studentName: string;
  classId: string;
  className: string;
  missedAssignmentsCount: number;
  homeworkCompletionRatePercent: number;
  unexcusedAbsencesCount: number;
  attendanceRatePercent: number;
  riskReasons: Array<
    'FREQUENT_MISSED_HOMEWORK' | 'LOW_HOMEWORK_COMPLETION' | 'FREQUENT_ABSENCES' | 'LOW_ATTENDANCE_RATE'
  >;
}

export interface ClassAnalyticsSummaryRowDTO {
  classId: string;
  className: string;
  subjectCode: SubjectCode;
  activeStudentsCount: number;
  assignedHomeworkCount: number;
  pendingGradingCount: number;
  averagePublishedScorePercent: number | null;
  homeworkCompletionRatePercent: number;
  attendanceRatePercent: number;
  atRiskStudentsCount: number;
}

export interface StudentAnalyticsRowDTO {
  enrollmentId: string;
  studentProfileId: string;
  studentName: string;
  hasAccount: boolean;
  classId: string;
  className: string;
  assignedCount: number;
  submittedOnTimeCount: number;
  submittedLateCount: number;
  missingHomeworkCount: number;
  homeworkCompletionRatePercent: number;
  averagePublishedScorePercent: number | null;
  attendanceRatePercent: number;
  presentCount: number;
  absentCount: number;
  lateCount: number;
  excusedCount: number;
  vocabularyLearnedCount: number;
  isAtRisk: boolean;
}

export interface TutorAnalyticsOverviewDTO {
  totalActiveClasses: number;
  totalActiveStudents: number;
  totalAssignedHomework: number;
  totalPendingGrading: number; // 06-002
  overallHomeworkCompletionPercent: number; // 06-006
  overallAttendanceRatePercent: number; // 06-007
  overallAverageScorePercent: number | null;
  classes: ClassAnalyticsSummaryRowDTO[]; // 06-004
  students: StudentAnalyticsRowDTO[]; // 06-003
  atRiskAlerts: AtRiskStudentAlertDTO[]; // 06-008
  scoreTrend: ScoreTrendPointDTO[]; // 06-005
}

export interface ClassAnalyticsDetailDTO {
  classSummary: ClassAnalyticsSummaryRowDTO;
  students: StudentAnalyticsRowDTO[];
  scoreTrend: ScoreTrendPointDTO[];
  skillBreakdown: SkillPerformanceItemDTO[];
  atRiskAlerts: AtRiskStudentAlertDTO[];
}

export interface StudentAnalyticsDetailDTO {
  studentSummary: StudentAnalyticsRowDTO;
  scoreTrend: ScoreTrendPointDTO[];
  skillBreakdown: SkillPerformanceItemDTO[];
  publishedGradeHistory: PublishedGradeHistoryItemDTO[];
  goals: LearningGoalDTO[];
  streak: LearningStreakSummaryDTO;
}

// ============================================================================
// STUDENT PERSONAL PROGRESS, GOALS, VOCAB & STREAK (06-009 .. 06-016)
// ============================================================================

export interface LearningTimelineItemDTO {
  id: string;
  kind: 'LESSON_ATTENDED' | 'ASSIGNMENT_SUBMITTED' | 'GRADE_PUBLISHED' | 'REPORT_PUBLISHED';
  title: string;
  className: string;
  occurredAt: string;
  summary: string | null;
}

export interface PublishedGradeHistoryItemDTO {
  submissionId: string;
  assignmentId: string;
  assignmentTitle: string;
  classId: string;
  className: string;
  score: number;
  maxPoints: number;
  percentage: number;
  overallFeedback: string | null;
  publishedAt: string;
}

export interface PeriodProgressComparisonDTO {
  window: ProgressComparisonWindow; // WEEK | MONTH | YEAR (06-011)
  currentPeriodLabel: string;
  previousPeriodLabel: string;
  currentAveragePercent: number | null;
  previousAveragePercent: number | null;
  scoreDeltaPercent: number | null;
  currentCompletionPercent: number;
  previousCompletionPercent: number;
  currentAttendancePercent: number;
  previousAttendancePercent: number;
  completedLessonsCount: number;
  vocabularyLearnedDelta: number;
}

export interface LearningGoalDTO {
  id: string;
  studentProfileId: string | null;
  ownerUserId: string;
  title: string;
  description: string | null;
  metricType: LearningGoalMetricType;
  targetValue: number;
  currentValue: number;
  progressPercent: number; // 0..100
  status: LearningGoalStatus;
  targetDate: string | null; // ISO-8601
  createdByRole: 'TUTOR' | 'STUDENT';
  createdAt: string;
  updatedAt: string;
}

export interface CreateLearningGoalInput {
  studentProfileId?: string | null; // required when created by Tutor for a student
  title: string;
  description?: string | null;
  metricType: LearningGoalMetricType;
  targetValue: number;
  targetDate?: string | null;
}

export interface UpdateLearningGoalInput {
  title?: string;
  description?: string | null;
  targetValue?: number;
  targetDate?: string | null;
  status?: LearningGoalStatus;
}

export interface LearningStreakSummaryDTO {
  currentStreakDays: number;
  longestStreakDays: number;
  totalActiveDays: number;
  timezone: string;
  todayActive: boolean;
  recentActiveLocalDates: string[]; // YYYY-MM-DD (last 30 days)
}

export interface StudentPersonalProgressBundleDTO {
  vocabularyLearnedCount: number; // 06-014
  averagePublishedScorePercent: number | null;
  homeworkCompletionRatePercent: number;
  attendanceRatePercent: number;
  streak: LearningStreakSummaryDTO; // 06-016
  skillBreakdown: SkillPerformanceItemDTO[]; // 06-015
  periodComparisons: Record<ProgressComparisonWindow, PeriodProgressComparisonDTO>; // 06-011
  goals: LearningGoalDTO[]; // 06-012, 06-013
  gradeHistory: PublishedGradeHistoryItemDTO[]; // 06-010
  timeline: LearningTimelineItemDTO[]; // 06-009
  publishedReports: ReportSummaryDTO[];
}

export interface StudentPublishedClassReportItemDTO {
  id: string;
  enrollmentId: string;
  classId: string;
  className: string;
  periodType: ReportPeriodType;
  periodStart: string;
  periodEnd: string;
  currentVersionId: string;
  currentVersionNumber: number;
  publishedAt: string;
  firstOpenedAt: string | null;
  attendanceRatePercent: number;
  homeworkCompletionRatePercent: number;
  averageScorePercent: number | null;
  vocabularyLearnedCount: number;
  strengths: string | null;
  areasForImprovement: string | null;
  tutorComments: string;
  tutorCommentsPreview: string;
  recommendedNextGoals: string[];
}

export interface StudentClassProgressAndReportsDTO {
  classId: string;
  className: string;
  subjectCode: SubjectCode;
  enrollmentId: string;
  assignedHomeworkCount: number;
  submittedOnTimeCount: number;
  submittedLateCount: number;
  missingHomeworkCount: number;
  homeworkCompletionRatePercent: number;
  averagePublishedScorePercent: number | null;
  attendanceRatePercent: number;
  completedLessonsCount: number;
  presentCount: number;
  lateCount: number;
  absentCount: number;
  excusedCount: number;
  vocabularyLearnedCount: number;
  streak: LearningStreakSummaryDTO;
  skillBreakdown: SkillPerformanceItemDTO[];
  periodComparisons: Record<ProgressComparisonWindow, PeriodProgressComparisonDTO>;
  goals: LearningGoalDTO[];
  scoreTrend: ScoreTrendPointDTO[];
  gradeHistory: PublishedGradeHistoryItemDTO[];
  timeline: LearningTimelineItemDTO[];
  publishedReports: ReportSummaryDTO[];
  publishedReportDetails: StudentPublishedClassReportItemDTO[];
}

// ============================================================================
// PERIODIC REPORTS & IMMUTABLE SNAPSHOT VERSIONS (06-017 .. 06-025, RPT-01)
// ============================================================================

export interface ReportAggregatedMetricsSnapshotDTO {
  snapshotSchemaVersion: 1;
  periodStart: string;
  periodEnd: string;
  attendance: {
    completedLessonsCount: number;
    presentCount: number;
    lateCount: number;
    absentCount: number;
    excusedCount: number;
    attendanceRatePercent: number;
  };
  homework: {
    assignedCount: number;
    submittedOnTimeCount: number;
    submittedLateCount: number;
    missingCount: number;
    completionRatePercent: number;
  };
  grades: {
    gradedPublishedCount: number;
    averageScorePercent: number | null;
    items: Array<{
      assignmentId: string;
      title: string;
      score: number;
      maxPoints: number;
      percentage: number;
      publishedAt: string;
    }>;
  };
  skillBreakdown: SkillPerformanceItemDTO[];
  vocabularyLearnedCount: number;
  lessonFeedbackHighlights: Array<{
    lessonId: string;
    lessonTitle: string;
    lessonDate: string;
    taughtSummary: string | null;
    parentSummaryNote: string | null;
    topicsToReview: string[];
  }>;
  narrative: {
    strengths: string | null;
    areasForImprovement: string | null;
    tutorComments: string;
    recommendedNextGoals: string[]; // 06-022
  };
}

export interface ReportRecipientDTO {
  id: string;
  recipientUserId: string;
  recipientName: string;
  recipientRole: 'STUDENT' | 'PARENT';
  firstOpenedAt: string | null;
  deliveredAt: string;
}

export interface ReportVersionDTO {
  id: string;
  versionNumber: number;
  snapshotSchemaVersion: number;
  snapshot: ReportAggregatedMetricsSnapshotDTO;
  publishedAt: string;
  publishedByUserId: string;
  recipients: ReportRecipientDTO[];
}

export interface ReportSummaryDTO {
  id: string;
  enrollmentId: string;
  classId: string;
  className: string;
  studentProfileId: string;
  studentName: string;
  hasStudentAccount: boolean;
  periodType: ReportPeriodType; // WEEKLY | MONTHLY | COURSE_SUMMARY
  periodStart: string;
  periodEnd: string;
  status: ReportStatus;
  currentVersionNumber: number;
  attendanceRatePercent: number;
  homeworkCompletionRatePercent: number;
  averageScorePercent: number | null;
  tutorCommentsPreview: string;
  publishedAt: string | null;
  updatedAt: string;
}

export interface ReportDetailDTO extends ReportSummaryDTO {
  draftMetrics: ReportAggregatedMetricsSnapshotDTO;
  strengths: string | null;
  areasForImprovement: string | null;
  tutorComments: string;
  recommendedNextGoals: string[];
  versions: ReportVersionDTO[]; // 06-024 immutable version history
  parentSharingBlockedReason: 'PARENT_LINK_MODULE_07_PENDING';
}

export interface CreatePeriodicReportInput {
  enrollmentId: string;
  periodType: ReportPeriodType;
  periodStart: string; // ISO-8601 date/time
  periodEnd: string; // ISO-8601 date/time
  strengths?: string | null;
  areasForImprovement?: string | null;
  tutorComments: string;
  recommendedNextGoals?: string[];
  publishNow?: boolean;
}

export interface UpdatePeriodicReportDraftInput {
  strengths?: string | null;
  areasForImprovement?: string | null;
  tutorComments?: string;
  recommendedNextGoals?: string[];
  refreshAggregatedMetrics?: boolean;
}

export interface PublishPeriodicReportInput {
  shareWithLinkedStudent?: boolean; // default true when student has linked User account
}

export interface GenerateZaloReportDraftInput {
  enrollmentId: string;
  periodType: 'WEEKLY' | 'MONTHLY';
  periodStart: string;
  periodEnd: string;
  locale: 'vi' | 'en';
}

export interface ZaloReportCardDraftDTO {
  enrollmentId: string;
  studentName: string;
  className: string;
  subjectCode: SubjectCode;
  periodLabel: string;
  attendanceRatePercent: number;
  completedSessionsCount: number;
  averageScorePercent: number | null;
  homeworkCompletionPercent: number;
  narrativeText: string;
  strengths: string[];
  areasForImprovement: string[];
  nextGoals: string[];
  providerName: 'gemini-live' | 'deterministic-structured';
}
