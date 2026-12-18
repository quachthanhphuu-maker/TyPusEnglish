import type {
  ProficiencyLevel,
  SubjectCode,
} from '@/modules/classes/contracts/class-contract';

export type { ProficiencyLevel, SubjectCode };

// ============================================================================
// ENUMS & CONSTANTS (Task 05: 05-001 .. 05-031)
// ============================================================================

export const LESSON_OCCURRENCE_TYPES = ['SINGLE', 'RECURRING', 'MAKEUP'] as const;
export type LessonOccurrenceType = (typeof LESSON_OCCURRENCE_TYPES)[number];

export const LESSON_DELIVERY_MODES = ['OFFLINE', 'ONLINE'] as const;
export type LessonDeliveryMode = (typeof LESSON_DELIVERY_MODES)[number];

export const LESSON_STATUSES = [
  'SCHEDULED',
  'COMPLETED',
  'CANCELLED',
  'POSTPONED',
] as const;
export type LessonStatus = (typeof LESSON_STATUSES)[number];

export const ATTENDANCE_STATUSES = [
  'PRESENT',
  'ABSENT',
  'LATE',
  'EXCUSED',
] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

export const RESCHEDULE_REQUEST_STATUSES = [
  'PENDING',
  'APPROVED',
  'REJECTED',
  'CANCELLED',
] as const;
export type RescheduleRequestStatus = (typeof RESCHEDULE_REQUEST_STATUSES)[number];

export const CALENDAR_VIEW_MODES = ['DAY', 'WEEK', 'MONTH'] as const;
export type CalendarViewMode = (typeof CALENDAR_VIEW_MODES)[number];

export type LessonErrorCode =
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'VALIDATION_ERROR'
  | 'CLASS_NOT_FOUND'
  | 'CLASS_ARCHIVED'
  | 'LESSON_NOT_FOUND'
  | 'SERIES_NOT_FOUND'
  | 'HOLIDAY_NOT_FOUND'
  | 'RESCHEDULE_REQUEST_NOT_FOUND'
  | 'RESCHEDULE_ALREADY_RESOLVED'
  | 'STUDENT_PROFILE_NOT_FOUND'
  | 'ENROLLMENT_INACTIVE'
  | 'MATERIAL_NOT_FOUND'
  | 'LESSON_PLAN_NOT_FOUND'
  | 'ASSIGNMENT_NOT_FOUND'
  | 'SCHEDULE_CONFLICT'
  | 'UNSAFE_MEETING_URL'
  | 'RATE_LIMITED'
  | 'INTERNAL_ERROR';

export type LessonActionResult<T> =
  | { success: true; data: T }
  | {
      success: false;
      errorCode: LessonErrorCode;
      fieldErrors?: Partial<Record<string, string>>;
      conflicts?: ScheduleConflictDTO[];
    };

// ============================================================================
// CONFLICT DETECTION & HOLIDAYS (05-006, 05-008)
// ============================================================================

export interface ScheduleConflictDTO {
  conflictType: 'TUTOR_OVERLAP' | 'STUDENT_OVERLAP';
  conflictingLessonId: string;
  classId: string;
  className: string;
  lessonTitle: string;
  scheduledStartAt: string;
  scheduledEndAt: string;
  overlappingStudentNames: string[];
}

export interface TutorHolidayDTO {
  id: string;
  title: string;
  startDate: string; // YYYY-MM-DD in tutor timezone
  endDate: string; // YYYY-MM-DD inclusive
  isRecurringYearly: boolean;
  notes: string | null;
  createdAt: string;
}

export interface CreateTutorHolidayInput {
  title: string;
  startDate: string;
  endDate: string;
  isRecurringYearly?: boolean;
  notes?: string | null;
}

// ============================================================================
// RECURRING SERIES & LESSON AUTHORING (05-001..004, 05-009..016)
// ============================================================================

export interface LessonAttachedMaterialRefDTO {
  materialId: string;
  title: string;
  materialType: string;
  downloadUrl: string | null;
}

export interface LessonLinkedAssignmentRefDTO {
  assignmentId: string;
  title: string;
  status: string;
  dueAt: string;
}

export interface LessonSeriesDTO {
  id: string;
  classId: string;
  className: string;
  title: string;
  daysOfWeek: number[]; // 0 (Sunday) .. 6 (Saturday)
  startTimeLocal: string; // HH:mm
  durationMinutes: number;
  timezone: string;
  seriesStartDate: string; // YYYY-MM-DD
  seriesEndDate: string; // YYYY-MM-DD
  deliveryMode: LessonDeliveryMode;
  locationText: string | null;
  meetingUrl: string | null;
  isActive: boolean;
  generatedCount: number;
  skippedHolidayCount: number;
  createdAt: string;
}

export interface CreateLessonSeriesInput {
  classId: string;
  title: string;
  daysOfWeek: number[];
  startTimeLocal: string; // HH:mm
  durationMinutes: number;
  timezone?: string;
  seriesStartDate: string; // YYYY-MM-DD
  seriesEndDate: string; // YYYY-MM-DD
  deliveryMode: LessonDeliveryMode;
  locationText?: string | null;
  meetingUrl?: string | null;
  objectives?: string[];
  allowConflictOverride?: boolean;
}

export interface CreateLessonInput {
  classId: string;
  title: string;
  occurrenceType?: LessonOccurrenceType;
  makeupForLessonId?: string | null;
  scheduledStartAt: string; // ISO-8601 UTC
  scheduledEndAt: string; // ISO-8601 UTC
  timezone?: string;
  deliveryMode: LessonDeliveryMode;
  locationText?: string | null;
  meetingUrl?: string | null;
  objectives?: string[];
  plannedContent?: string | null;
  lessonPlanId?: string | null;
  attachedMaterialIds?: string[];
  linkedAssignmentIds?: string[];
  privateNote?: string | null;
  allowConflictOverride?: boolean;
}

export interface UpdateLessonInput {
  title?: string;
  scheduledStartAt?: string;
  scheduledEndAt?: string;
  actualStartedAt?: string | null;
  actualEndedAt?: string | null;
  status?: LessonStatus;
  statusReason?: string | null;
  deliveryMode?: LessonDeliveryMode;
  locationText?: string | null;
  meetingUrl?: string | null;
  objectives?: string[];
  plannedContent?: string | null;
  taughtSummary?: string | null;
  topicsToReview?: string[];
  lessonPlanId?: string | null;
  attachedMaterialIds?: string[];
  linkedAssignmentIds?: string[];
  privateNote?: string | null;
  privateFollowUp?: string | null;
  allowConflictOverride?: boolean;
}

// ============================================================================
// ATTENDANCE, HISTORY & SESSION FEEDBACK (05-017..029)
// ============================================================================

export interface AttendanceHistoryItemDTO {
  id: string;
  previousStatus: AttendanceStatus | null;
  newStatus: AttendanceStatus;
  previousReason: string | null;
  newReason: string | null;
  changedByUserId: string;
  changedByName: string;
  changedAt: string;
}

export interface LessonAttendanceRowTutorDTO {
  enrollmentId: string;
  studentProfileId: string;
  studentName: string;
  hasAccount: boolean;
  status: AttendanceStatus | null;
  lateMinutes: number | null;
  reason: string | null;
  absenceAlertQueuedAt: string | null;
  // Session learning evaluation (05-026..029 — ParentLessonFeedback record)
  comprehensionRating: number | null; // 1..5
  comprehensionNotes: string | null;
  participationRating: number | null; // 1..5
  attitudeNotes: string | null;
  individualTopicsToReview: string[];
  parentSummaryNote: string | null;
  isFeedbackPublished: boolean;
  feedbackPublishedAt: string | null;
  updatedAt: string | null;
  history: AttendanceHistoryItemDTO[];
}

export interface BulkUpsertAttendanceItemInput {
  enrollmentId: string;
  status: AttendanceStatus;
  lateMinutes?: number | null;
  reason?: string | null;
  comprehensionRating?: number | null;
  comprehensionNotes?: string | null;
  participationRating?: number | null;
  attitudeNotes?: string | null;
  individualTopicsToReview?: string[];
  parentSummaryNote?: string | null;
  publishFeedback?: boolean;
}

export interface RecordLessonAttendanceInput {
  taughtSummary?: string | null;
  topicsToReview?: string[];
  markLessonCompleted?: boolean;
  actualStartedAt?: string | null;
  actualEndedAt?: string | null;
  items: BulkUpsertAttendanceItemInput[];
}

// ============================================================================
// RESCHEDULE REQUESTS (05-005)
// ============================================================================

export interface LessonRescheduleRequestDTO {
  id: string;
  lessonId: string;
  lessonTitle: string;
  classId: string;
  className: string;
  requestedByUserId: string;
  requestedByName: string;
  studentProfileId: string | null;
  currentStartAt: string;
  currentEndAt: string;
  proposedStartAt: string;
  proposedEndAt: string;
  reason: string;
  status: RescheduleRequestStatus;
  tutorResponseNote: string | null;
  resolvedAt: string | null;
  createdAt: string;
}

export interface CreateRescheduleRequestInput {
  proposedStartAt: string;
  proposedEndAt: string;
  reason: string;
}

export interface ResolveRescheduleRequestInput {
  action: 'APPROVE_RESCHEDULE' | 'APPROVE_AS_MAKEUP' | 'REJECT';
  tutorResponseNote?: string | null;
  overrideStartAt?: string;
  overrideEndAt?: string;
  allowConflictOverride?: boolean;
}

// ============================================================================
// TUTOR & STUDENT LESSON VIEWS & SUMMARY STATS (05-007, 05-024, 05-030)
// ============================================================================

export interface CalendarLessonsFilter {
  classId?: string;
  status?: LessonStatus | 'ALL';
  viewMode?: CalendarViewMode;
  rangeStart?: string; // ISO-8601
  rangeEnd?: string; // ISO-8601
}

export interface TutorLessonSummaryDTO {
  id: string;
  classId: string;
  className: string;
  subjectCode: SubjectCode;
  seriesId: string | null;
  occurrenceType: LessonOccurrenceType;
  makeupForLessonId: string | null;
  title: string;
  scheduledStartAt: string;
  scheduledEndAt: string;
  actualStartedAt: string | null;
  actualEndedAt: string | null;
  timezone: string;
  status: LessonStatus;
  deliveryMode: LessonDeliveryMode;
  locationText: string | null;
  meetingUrl: string | null;
  presentCount: number;
  lateCount: number;
  absentCount: number;
  excusedCount: number;
  totalStudents: number;
  pendingRescheduleCount: number;
  hasPrivateNote: boolean;
}

export interface TutorLessonDetailDTO extends TutorLessonSummaryDTO {
  statusReason: string | null;
  objectives: string[];
  plannedContent: string | null;
  taughtSummary: string | null;
  topicsToReview: string[];
  lessonPlanId: string | null;
  lessonPlanTitle: string | null;
  attachedMaterials: LessonAttachedMaterialRefDTO[];
  linkedAssignments: LessonLinkedAssignmentRefDTO[];
  // Strictly Tutor-only fields (05-017 — NEVER included in Student/Parent/Report DTOs):
  privateNote: string | null;
  privateFollowUp: string | null;
  rosterAttendance: LessonAttendanceRowTutorDTO[];
  rescheduleRequests: LessonRescheduleRequestDTO[];
  createdAt: string;
  updatedAt: string;
}

/**
 * Redacted Student Lesson DTO:
 * Strictly excludes `privateNote`, `privateFollowUp`, and other students' attendance/reasons!
 */
export interface StudentLessonItemDTO {
  id: string;
  classId: string;
  className: string;
  tutorName: string;
  subjectCode: SubjectCode;
  occurrenceType: LessonOccurrenceType;
  title: string;
  scheduledStartAt: string;
  scheduledEndAt: string;
  timezone: string;
  status: LessonStatus;
  deliveryMode: LessonDeliveryMode;
  locationText: string | null;
  meetingUrl: string | null;
  objectives: string[];
  plannedContent: string | null;
  taughtSummary: string | null;
  topicsToReview: string[];
  attachedMaterials: LessonAttachedMaterialRefDTO[];
  linkedAssignments: LessonLinkedAssignmentRefDTO[];
  myAttendance: {
    status: AttendanceStatus | null;
    lateMinutes: number | null;
    reason: string | null;
    // Populated ONLY when `isFeedbackPublished === true`:
    comprehensionRating: number | null;
    comprehensionNotes: string | null;
    participationRating: number | null;
    attitudeNotes: string | null;
    individualTopicsToReview: string[];
    publishedSummaryNote: string | null;
  } | null;
  myRescheduleRequests: LessonRescheduleRequestDTO[];
}

export interface StudentAttendanceRateSummaryDTO {
  enrollmentId: string;
  studentProfileId: string;
  studentName: string;
  classId: string;
  className: string;
  completedLessonsCount: number;
  presentCount: number;
  lateCount: number;
  absentCount: number;
  excusedCount: number;
  attendanceRatePercent: number; // ((presentCount + lateCount) / max(1, recordedCount - excusedCount)) * 100
}

export interface TutorTeachingStatsDTO {
  rangeStart: string | null;
  rangeEnd: string | null;
  scheduledLessonsCount: number;
  completedLessonsCount: number;
  cancelledLessonsCount: number;
  postponedLessonsCount: number;
  makeupLessonsCount: number;
  scheduledHours: number;
  actualTaughtHours: number;
  overallAttendanceRatePercent: number;
  pendingRescheduleRequestsCount: number;
  studentAttendanceRates: StudentAttendanceRateSummaryDTO[];
}

export interface TutorCalendarBundleDTO {
  lessons: TutorLessonSummaryDTO[];
  holidays: TutorHolidayDTO[];
  stats: TutorTeachingStatsDTO;
}

// ============================================================================
// READ-ONLY BRIDGE FOR MODULE 06 (REPORTS & ANALYTICS)
// Strictly excludes PrivateLessonNote (`docs/ARCHITECTURE.md` line 32)!
// ============================================================================

export interface EnrollmentLessonAnalyticsBridgeDTO {
  enrollmentId: string;
  studentProfileId: string;
  classId: string;
  completedLessonsCount: number;
  presentCount: number;
  lateCount: number;
  absentCount: number;
  excusedCount: number;
  unexcusedAbsentCount: number;
  attendanceRatePercent: number;
  totalAttendedMinutes: number;
  attendedLocalDates: string[]; // YYYY-MM-DD in class/learner timezone for streak calculation
  publishedFeedbackHighlights: Array<{
    lessonId: string;
    lessonTitle: string;
    lessonDate: string;
    taughtSummary: string | null;
    comprehensionRating: number | null;
    participationRating: number | null;
    parentSummaryNote: string | null;
    topicsToReview: string[];
  }>;
}
