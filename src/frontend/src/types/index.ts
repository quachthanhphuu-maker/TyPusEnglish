import type { UserDTO } from '@/modules/accounts/contracts/auth-contract';

export type {
  AccountActionErrorCode,
  AccountActionResult,
  AccountSettingsDTO,
  ActiveSessionDTO,
  AuthErrorCode,
  AuthStatus,
  ChangePasswordInput,
  DateFormatPreference,
  SessionDTO,
  ThemePreference,
  TutorProfileDTO,
  UpdatePersonalProfileInput,
  UpdateTutorProfileInput,
  UpdateUserPreferencesInput,
  UserDTO,
  UserPreferencesDTO,
  UserRole,
} from '@/modules/accounts/contracts/auth-contract';

export type {
  ActiveClassCodeSummaryDTO,
  ActiveDirectInviteSummaryDTO,
  ClassActionResult,
  ClassErrorCode,
  ClassInvitationMode,
  ClassJoinRequestResolutionDTO,
  ClassJoinRequestTutorDTO,
  ClassStatus,
  ClassType,
  CreateClassInput,
  CreateStudentProfileInput,
  DirectInvitationPreviewDTO,
  DirectInvitationPreviewStatus,
  DirectInvitationViewerState,
  EnrollmentMemberDTO,
  EnrollmentStatus,
  EnrollStudentInput,
  IClassService,
  IssueDirectInviteInput,
  IssuedClassCodeDTO,
  IssuedDirectInviteDTO,
  JoinRequestStatus,
  ListStudentClassesFilter,
  ListTutorClassesFilter,
  ListTutorStudentsFilter,
  PaginatedDTO,
  ProficiencyLevel,
  RedeemedInvitationResultDTO,
  ResolveJoinRequestInput,
  RotateClassCodeInput,
  StudentClassDetailDTO,
  StudentClassSummaryDTO,
  StudentProfileStatus,
  SubjectCode,
  SubmitClassCodeJoinInput,
  SubmittedJoinRequestDTO,
  TutorClassDetailDTO,
  TutorClassSummaryDTO,
  TutorStudentProfileDTO,
  TutorStudentProfileDetailDTO,
  UpdateClassInput,
  UpdateStudentProfileInput,
} from '@/modules/classes/contracts/class-contract';

export type {
  AttachmentDTO,
  AttachmentOwnerScope,
  AttachmentScanStatus,
  FileErrorCode,
  IPrivateStorageProvider,
} from '@/modules/files/contracts/file-contract';

export type {
  AudioMetadataDTO,
  AudioTranscriptSegmentDTO,
  CreateFlashcardSetInput,
  CreateFolderInput,
  CreateLessonPlanInput,
  CreateMaterialInput,
  DictionaryEntryDTO,
  FlashcardItemDTO,
  FlashcardSetDTO,
  LessonPlanDTO,
  ListMaterialsFilter,
  MaterialActionResult,
  MaterialAttachmentBridgeDTO,
  MaterialDetailDTO,
  MaterialErrorCode,
  MaterialFolderDTO,
  MaterialShareDTO,
  MaterialShareTargetType,
  MaterialSummaryDTO,
  MaterialType,
  MaterialViewLogDTO,
  ShareMaterialInput,
  StudentMaterialDetailDTO,
  TimelineStageDTO,
  UpdateFolderInput,
  UpdateLessonPlanInput,
  UpdateMaterialInput,
} from '@/modules/materials/contracts/material-contract';

export type {
  AssessmentActionResult,
  AssessmentErrorCode,
  AssignmentAttachedMaterialDTO,
  AssignmentExtensionDTO,
  AssignmentRosterStatsDTO,
  AssignmentStatus,
  AssignmentTargetScope,
  CreateAssignmentInput,
  CreateExamInput,
  ExamDetailDTO,
  ExamQuestionAuthorDTO,
  ExamStatus,
  ExamSummaryDTO,
  GradeSubmissionInput,
  GradingStatus,
  GrantAssignmentExtensionInput,
  LateSubmissionPolicy,
  ListExamsFilter,
  PublishAssignmentGradesInput,
  QuestionType,
  StudentAnswerPayload,
  StudentAssignmentDetailDTO,
  StudentAssignmentListItemDTO,
  SubmissionAttemptSummaryDTO,
  SubmissionSource,
  SubmissionTimingStatus,
  SubmitAssignmentWorkInput,
  TutorAssignmentDetailDTO,
  TutorAssignmentStudentStatusRowDTO,
  TutorAssignmentSummaryDTO,
  TutorOfflineSubmissionInput,
  TutorSubmissionDetailDTO,
  UpdateAssignmentInput,
  UpdateExamInput,
  UpsertExamQuestionInput,
} from '@/modules/assessments/contracts/assessment-contract';

export type {
  AttendanceHistoryItemDTO,
  AttendanceStatus,
  BulkUpsertAttendanceItemInput,
  CalendarLessonsFilter,
  CalendarViewMode,
  CreateLessonInput,
  CreateLessonSeriesInput,
  CreateRescheduleRequestInput,
  CreateTutorHolidayInput,
  EnrollmentLessonAnalyticsBridgeDTO,
  LessonActionResult,
  LessonAttachedMaterialRefDTO,
  LessonAttendanceRowTutorDTO,
  LessonDeliveryMode,
  LessonErrorCode,
  LessonLinkedAssignmentRefDTO,
  LessonOccurrenceType,
  LessonRescheduleRequestDTO,
  LessonSeriesDTO,
  LessonStatus,
  RecordLessonAttendanceInput,
  RescheduleRequestStatus,
  ResolveRescheduleRequestInput,
  ScheduleConflictDTO,
  StudentAttendanceRateSummaryDTO,
  StudentLessonItemDTO,
  TutorCalendarBundleDTO,
  TutorHolidayDTO,
  TutorLessonDetailDTO,
  TutorLessonSummaryDTO,
  TutorTeachingStatsDTO,
  UpdateLessonInput,
} from '@/modules/lessons/contracts/lesson-contract';

export type {
  AtRiskStudentAlertDTO,
  ClassAnalyticsDetailDTO,
  ClassAnalyticsSummaryRowDTO,
  CreateLearningGoalInput,
  CreatePeriodicReportInput,
  LanguageSkillCategory,
  LearningGoalDTO,
  LearningGoalMetricType,
  LearningGoalStatus,
  LearningStreakSummaryDTO,
  LearningTimelineItemDTO,
  PeriodProgressComparisonDTO,
  ProgressComparisonWindow,
  PublishPeriodicReportInput,
  PublishedGradeHistoryItemDTO,
  ReportActionResult,
  ReportAggregatedMetricsSnapshotDTO,
  ReportDetailDTO,
  ReportErrorCode,
  ReportPeriodType,
  ReportRecipientDTO,
  ReportStatus,
  ReportSummaryDTO,
  ReportVersionDTO,
  ScoreTrendPointDTO,
  SkillPerformanceItemDTO,
  StudentAnalyticsDetailDTO,
  StudentAnalyticsRowDTO,
  StudentPersonalProgressBundleDTO,
  TutorAnalyticsOverviewDTO,
  UpdateLearningGoalInput,
  UpdatePeriodicReportDraftInput,
} from '@/modules/reports/contracts/report-contract';

export type {
  ActiveParentLinkBridgeDTO,
  ActiveParentLinkDTO,
  CreateParentLeaveRequestInput,
  CreateParentPedagogicalNoteInput,
  IssuedParentInvitationDTO,
  IssueParentInviteInput,
  ParentActionResult,
  ParentChildOverviewBundleDTO,
  ParentErrorCode,
  ParentInvitationMode,
  ParentInvitationSummaryDTO,
  ParentLeaveRequestDTO,
  ParentLeaveRequestStatus,
  ParentLessonViewDTO,
  ParentLinkedChildSummaryDTO,
  ParentLinkRequestDTO,
  ParentLinkRequestStatus,
  ParentLinkStatus,
  ParentPedagogicalNoteDTO,
  ParentReportDetailViewDTO,
  RedeemParentInviteInput,
  ReplyParentPedagogicalNoteInput,
  ResolveParentLeaveRequestInput,
  ResolveParentLinkRequestInput,
  SubmitParentLinkRequestInput,
} from '@/modules/parents/contracts/parent-contract';

export type {
  AbsenceBillingPolicy,
  AdjustTuitionChargeInput,
  ChargeAdjustmentHistoryItemDTO,
  ChargeCalculationBreakdownDTO,
  ClassRevenueRowDTO,
  ConfirmParentPaymentInput,
  CreateManualChargeInput,
  CreateTuitionInquiryInput,
  FeeBillingModel,
  FeePlanDTO,
  FeePlanHistoryItemDTO,
  FeePlanScope,
  GenerateCompletedLessonChargesInput,
  ParentChildTuitionBundleDTO,
  PaymentConfirmationStatus,
  PaymentEntryKind,
  PaymentMethod,
  RecordTutorPaymentInput,
  RevenuePeriodWindow,
  RevenueSeriesPointDTO,
  ReverseTuitionPaymentInput,
  ResolveTuitionInquiryInput,
  StudentDebtRowDTO,
  SubmitParentPaymentProofInput,
  TuitionActionResult,
  TuitionChargeDetailDTO,
  TuitionChargeSource,
  TuitionChargeStatus,
  TuitionChargeSummaryDTO,
  TuitionCurrencyCode,
  TuitionErrorCode,
  TuitionInquiryDTO,
  TuitionInquiryStatus,
  TuitionPaymentDTO,
  TutorBankAccountDTO,
  TutorFinanceAnalyticsBundleDTO,
  UpsertFeePlanInput,
  UpsertTutorBankAccountInput,
  VietQrPayloadDTO,
} from '@/modules/tuition/contracts/tuition-contract';

export type {
  AnnouncementDTO,
  AnnouncementReadReceiptDTO,
  AnnouncementScope,
  ChatMessageDTO,
  ChatMessageType,
  ChatParticipantDTO,
  ChatReplyPreviewDTO,
  ChatThreadDetailDTO,
  ChatThreadSummaryDTO,
  ChatThreadType,
  CreateAnnouncementInput,
  CreateOrGetChatThreadInput,
  EditChatMessageInput,
  NotificationActionResult,
  NotificationCategory,
  NotificationErrorCode,
  NotificationInboxBundleDTO,
  NotificationItemDTO,
  NotificationPreferenceDTO,
  SendChatMessageInput,
  UpdateNotificationPreferenceInput,
  UpdateThreadStateInput,
} from '@/modules/notifications/contracts/notification-contract';

export type {
  AiActionResult,
  AiCreativeTextPayloadDTO,
  AiDifficultyAdjustment,
  AiDraftKind,
  AiDraftPayloadUnion,
  AiDraftRecordDTO,
  AiErrorCode,
  AiExamVariantPayloadDTO,
  AiFlashcardPayloadDTO,
  AiLessonPlanPayloadDTO,
  AiPeriodicTeachingPlanPayloadDTO,
  AiProgressInsightPayloadDTO,
  AiReviewStatus,
  AiStudentAssistMode,
  AiSystemCostTelemetryBridgeDTO,
  AiWorksheetPayloadDTO,
  AiWritingEvaluationPayloadDTO,
  AiWritingGrammarIssueDTO,
  AskStudentAiTutorInput,
  ClassAiPolicyDTO,
  CommitReviewedAiDraftInput,
  EntitlementStatus,
  GenerateAiExamDraftInput,
  GenerateAiProgressInsightInput,
  GenerateAiTeachingToolDraftInput,
  GenerateAiWritingEvaluationInput,
  PlanTier,
  StudentAiTutorTurnDTO,
  StudentAiWorkspaceBundleDTO,
  TutorEntitlementDTO,
  UpdateTutorEntitlementCapInput,
  UpsertClassAiPolicyInput,
} from '@/modules/ai/contracts/ai-contract';

export type {
  ApiPerformanceSummaryDTO,
  AppErrorLogDTO,
  DatabaseBackupRecordDTO,
  DependencySecurityReportDTO,
  ErrorLogSource,
  ErrorSeverity,
  FeedbackCategory,
  FeedbackStatus,
  GuideAudienceRole,
  HealthComponentStatus,
  LogClientErrorInput,
  MigrationRollbackStatusItemDTO,
  OpsActionResult,
  OpsErrorCode,
  OpsObservatoryBundleDTO,
  ResolveUserFeedbackInput,
  RoleOnboardingGuideSectionDTO,
  StorageAndAiCostObservatoryDTO,
  SubmitUserFeedbackInput,
  SystemHealthProbeDTO,
  UserFeedbackReportDTO,
} from '@/modules/ops/contracts/ops-contract';

/** @deprecated Use UserDTO; account roles are now a list rather than one role. */
export type UserSession = UserDTO;

export interface ActionResult<T> {
  success: boolean;
  data?: T;
  error?: string;
}

// Class & Student Profile DTOs
export interface ClassSummaryDTO {
  id: string;
  name: string;
  nameEn?: string;
  subject: string;
  subjectEn?: string;
  gradeLevel: string;
  gradeLevelEn?: string;
  classType: 'ONE_TO_ONE' | 'SMALL_GROUP';
  studentCount: number;
  nextLesson?: string;
}

export interface StudentProfileDTO {
  id: string;
  name: string;
  hasAccount: boolean;
  email?: string;
  attendanceRate: number;
  averageGrade?: number;
  linkedParentsCount: number;
}

// Lesson & Attendance DTOs
export interface LessonSummaryDTO {
  id: string;
  classId: string;
  scheduledAt: string;
  topic: string;
  topicEn?: string;
  attendedCount: number;
  totalStudents: number;
  status: 'SCHEDULED' | 'COMPLETED' | 'CANCELLED' | 'POSTPONED';
}

// Assessment & Homework DTOs
export interface AssignmentDTO {
  id: string;
  classId: string;
  title: string;
  titleEn?: string;
  dueDate: string;
  totalSubmissions: number;
  gradedCount: number;
  totalStudents: number;
}

export interface TutorSubmissionReviewDTO {
  id: string;
  studentName: string;
  className: string;
  classNameEn?: string;
  assignmentTitle: string;
  assignmentTitleEn?: string;
  submittedAt: string;
  status: 'UNGRADED';
}

export interface StudentDashboardAssignmentDTO {
  id: string;
  className: string;
  classNameEn?: string;
  title: string;
  titleEn?: string;
  dueDate: string;
  status: 'NOT_SUBMITTED' | 'SUBMITTED' | 'GRADED';
}

export interface StudentPublishedResultDTO {
  id: string;
  className: string;
  classNameEn?: string;
  assignmentTitle: string;
  assignmentTitleEn?: string;
  score: number;
  publishedAt: string;
  feedback: string;
  feedbackEn?: string;
}

export type ParentProgressSkill = 'listening' | 'speaking' | 'writing' | 'grammar' | 'problemSolving' | 'algebra';

export interface ParentChildDashboardDTO {
  id: string;
  name: string;
  gradeLevel: string;
  className: string;
  classNameEn?: string;
  tutorName: string;
  schedule: { scheduledAt: string; topic: string; topicEn?: string }[];
  attendancePresent: number;
  attendanceTotal: number;
  averageScore: number;
  feedback: string;
  feedbackEn?: string;
  progress: { skill: ParentProgressSkill; percentage: number }[];
}

// Tuition DTOs
export interface TuitionSummaryDTO {
  classId: string;
  totalCharged: number;
  totalPaid: number;
  outstandingBalance: number;
  currency: 'VND' | 'USD';
  overdueCount: number;
}

// Parent Report DTOs
export interface ParentReportSnapshotDTO {
  id: string;
  studentName: string;
  className: string;
  periodStart: string;
  periodEnd: string;
  attendancePresent: number;
  attendanceTotal: number;
  averageScore: number;
  tutorFeedback: string;
  publishedAt: string;
}

// English Self-Study DTOs
export interface VocabularySetDTO {
  id: string;
  title: string;
  cardCount: number;
  lastReviewedAt?: string;
  masteryPercentage: number;
}

export interface StudyStreakDTO {
  currentStreak: number;
  longestStreak: number;
  dailyGoalProgress: number;
  dailyGoalTarget: number;
}
