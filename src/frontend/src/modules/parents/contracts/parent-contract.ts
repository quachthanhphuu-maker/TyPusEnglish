import type {
  ProficiencyLevel,
  SubjectCode,
} from '@/modules/classes/contracts/class-contract';
import type { StudentMaterialDetailDTO } from '@/modules/materials/contracts/material-contract';
import type { StudentAssignmentListItemDTO } from '@/modules/assessments/contracts/assessment-contract';
import type {
  AttendanceStatus,
  LessonDeliveryMode,
  LessonOccurrenceType,
  LessonRescheduleRequestDTO,
  LessonStatus,
} from '@/modules/lessons/contracts/lesson-contract';
import type {
  LearningGoalDTO,
  LearningStreakSummaryDTO,
  PublishedGradeHistoryItemDTO,
  ReportSummaryDTO,
  ReportVersionDTO,
  SkillPerformanceItemDTO,
} from '@/modules/reports/contracts/report-contract';

export type { ProficiencyLevel, SubjectCode };

// ============================================================================
// ENUMS & CONSTANTS (Task 07: 07-001 .. 07-030)
// Note: Legal minor GuardianConsent remains separate & unspecified per DATABASE.md
// ============================================================================

export const PARENT_LINK_STATUSES = ['ACTIVE', 'REVOKED'] as const;
export type ParentLinkStatus = (typeof PARENT_LINK_STATUSES)[number];

export const PARENT_INVITATION_MODES = ['DIRECT_INVITE', 'LINK_CODE'] as const;
export type ParentInvitationMode = (typeof PARENT_INVITATION_MODES)[number];

export const PARENT_LINK_REQUEST_STATUSES = [
  'PENDING',
  'APPROVED',
  'REJECTED',
  'CANCELLED',
] as const;
export type ParentLinkRequestStatus = (typeof PARENT_LINK_REQUEST_STATUSES)[number];

export const PARENT_LEAVE_REQUEST_STATUSES = [
  'PENDING',
  'APPROVED',
  'REJECTED',
] as const;
export type ParentLeaveRequestStatus = (typeof PARENT_LEAVE_REQUEST_STATUSES)[number];

export type ParentErrorCode =
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'VALIDATION_ERROR'
  | 'CLASS_NOT_FOUND'
  | 'CLASS_ARCHIVED'
  | 'ENROLLMENT_NOT_FOUND'
  | 'ENROLLMENT_INACTIVE'
  | 'STUDENT_PROFILE_NOT_FOUND'
  | 'INVITATION_NOT_FOUND'
  | 'INVITATION_EXPIRED'
  | 'INVITATION_REVOKED'
  | 'INVITATION_ALREADY_REDEEMED'
  | 'EMAIL_MISSING_OR_UNVERIFIED'
  | 'EMAIL_MISMATCH'
  | 'LINK_ALREADY_ACTIVE'
  | 'LINK_NOT_FOUND'
  | 'REQUEST_NOT_FOUND'
  | 'REQUEST_ALREADY_RESOLVED'
  | 'LESSON_NOT_FOUND'
  | 'REPORT_NOT_FOUND'
  | 'MATERIAL_NOT_FOUND'
  | 'RATE_LIMITED'
  | 'INTERNAL_ERROR';

export type ParentActionResult<T> =
  | { success: true; data: T }
  | {
      success: false;
      errorCode: ParentErrorCode;
      fieldErrors?: Partial<Record<string, string>>;
    };

// ============================================================================
// INVITATIONS, REQUESTS & ACTIVE LINKS (07-001 .. 07-008)
// ============================================================================

export interface ParentInvitationSummaryDTO {
  id: string;
  enrollmentId: string;
  classId: string;
  className: string;
  studentProfileId: string;
  studentName: string;
  mode: ParentInvitationMode;
  recipientEmailMasked: string | null;
  relationshipLabel: string | null;
  codeHint: string | null;
  expiresAt: string;
  revokedAt: string | null;
  redeemedAt: string | null;
  createdAt: string;
}

export interface IssuedParentInvitationDTO {
  invitation: ParentInvitationSummaryDTO;
  rawTokenOrCode: string;
  inviteUrl: string;
}

export interface IssueParentInviteInput {
  enrollmentId: string;
  mode: ParentInvitationMode;
  recipientEmail?: string | null; // Required for DIRECT_INVITE
  relationshipLabel?: string | null; // e.g. Mother, Father, Guardian
  expiresInDays?: number; // 1..30, default 7
}

export interface RedeemParentInviteInput {
  tokenOrCode: string;
  relationshipLabel?: string | null;
}

export interface SubmitParentLinkRequestInput {
  linkCode: string;
  relationshipLabel?: string | null;
  message?: string | null;
}

export interface ParentLinkRequestDTO {
  id: string;
  invitationId: string;
  enrollmentId: string;
  classId: string;
  className: string;
  studentProfileId: string;
  studentName: string;
  parentUserId: string;
  parentName: string;
  parentEmail: string | null;
  relationshipLabel: string | null;
  message: string | null;
  status: ParentLinkRequestStatus;
  resolvedAt: string | null;
  createdAt: string;
}

export interface ResolveParentLinkRequestInput {
  action: 'APPROVE' | 'REJECT';
  responseNote?: string | null;
}

export interface ActiveParentLinkDTO {
  id: string;
  parentUserId: string;
  parentName: string;
  parentEmail: string | null;
  enrollmentId: string;
  classId: string;
  className: string;
  subjectCode: SubjectCode;
  tutorId: string;
  tutorName: string;
  studentProfileId: string;
  studentName: string;
  studentGradeLevel: string | null;
  hasStudentAccount: boolean; // 07-007 works even when false!
  relationshipLabel: string | null;
  status: ParentLinkStatus;
  linkedAt: string;
  revokedAt: string | null;
}

// ============================================================================
// CHILD SWITCHER & LINKED PORTAL DATA (07-008 .. 07-023)
// Unlocks 03-017, 04-029, 05-022, 05-029, 06-023!
// ============================================================================

export interface ParentLinkedChildSummaryDTO {
  parentLinkId: string;
  enrollmentId: string;
  studentProfileId: string;
  studentName: string;
  gradeLevel: string | null;
  hasStudentAccount: boolean;
  classId: string;
  className: string;
  subjectCode: SubjectCode;
  tutorId: string;
  tutorName: string;
  tutorHeadline: string | null;
  relationshipLabel: string | null;
  attendanceRatePercent: number;
  homeworkCompletionRatePercent: number;
  averagePublishedScorePercent: number | null;
  upcomingLessonsCount: number;
  unreadReportsCount: number;
}

export interface ParentLessonViewDTO {
  id: string;
  classId: string;
  className: string;
  tutorName: string;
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
  taughtSummary: string | null;
  topicsToReview: string[];
  // Strictly excludes PrivateLessonNote!
  childAttendance: {
    status: AttendanceStatus | null;
    lateMinutes: number | null;
    reason: string | null;
    comprehensionRating: number | null;
    comprehensionNotes: string | null;
    participationRating: number | null;
    attitudeNotes: string | null;
    publishedSummaryNote: string | null;
  } | null;
}

export interface ParentLeaveRequestDTO {
  id: string;
  parentLinkId: string;
  enrollmentId: string;
  lessonId: string;
  lessonTitle: string;
  lessonStartAt: string;
  classId: string;
  className: string;
  studentName: string;
  parentName: string;
  reason: string;
  requestMakeup: boolean;
  preferredMakeupTimeNote: string | null;
  status: ParentLeaveRequestStatus;
  tutorResponseNote: string | null;
  resolvedAt: string | null;
  createdAt: string;
}

export interface CreateParentLeaveRequestInput {
  parentLinkId: string;
  lessonId: string;
  reason: string;
  requestMakeup?: boolean;
  preferredMakeupTimeNote?: string | null;
}

export interface ResolveParentLeaveRequestInput {
  action: 'APPROVE_EXCUSED' | 'REJECT';
  tutorResponseNote?: string | null;
}

export interface ParentPedagogicalNoteDTO {
  id: string;
  parentLinkId: string;
  enrollmentId: string;
  classId: string;
  className: string;
  studentName: string;
  authorUserId: string;
  authorName: string;
  authorRole: 'PARENT' | 'TUTOR';
  category: 'GOAL_DISCUSSION' | 'TEACHING_FEEDBACK'; // 07-021, 07-022
  goalId: string | null;
  lessonId: string | null;
  content: string;
  tutorReply: string | null;
  repliedAt: string | null;
  createdAt: string;
}

export interface CreateParentPedagogicalNoteInput {
  parentLinkId: string;
  category: 'GOAL_DISCUSSION' | 'TEACHING_FEEDBACK';
  goalId?: string | null;
  lessonId?: string | null;
  content: string;
}

export interface ReplyParentPedagogicalNoteInput {
  tutorReply: string;
}

export interface ParentChildOverviewBundleDTO {
  selectedChild: ParentLinkedChildSummaryDTO;
  allLinkedChildren: ParentLinkedChildSummaryDTO[]; // 07-001, 07-008
  coParentsCount: number; // 07-002 (count only, never leaks other parents' private emails)
  lessons: ParentLessonViewDTO[]; // 07-010, 07-011, unlocks 05-022 & 05-029
  assignments: StudentAssignmentListItemDTO[]; // 07-012, 07-013, 07-014, unlocks 04-029
  gradeHistory: PublishedGradeHistoryItemDTO[]; // 07-014
  skillBreakdown: SkillPerformanceItemDTO[]; // 07-015
  streak: LearningStreakSummaryDTO; // 07-015
  goals: LearningGoalDTO[]; // 07-017
  sharedMaterials: StudentMaterialDetailDTO[]; // 07-016, unlocks 03-017
  publishedReports: Array<
    ReportSummaryDTO & {
      latestVersionId: string | null;
      acknowledgedAt: string | null; // 07-023
    }
  >; // 07-018, unlocks 06-023
  leaveRequests: ParentLeaveRequestDTO[]; // 07-019
  rescheduleRequests: LessonRescheduleRequestDTO[]; // 07-020
  pedagogicalNotes: ParentPedagogicalNoteDTO[]; // 07-021, 07-022
}

export interface ParentReportDetailViewDTO {
  reportId: string;
  studentName: string;
  className: string;
  periodType: string;
  version: ReportVersionDTO;
  acknowledgedAt: string | null;
  acknowledgmentComment: string | null;
}

// ============================================================================
// SERVER-ONLY BRIDGE DTO FOR MODULES 03, 04, 05, 06, 08, 09
// ============================================================================

export interface ActiveParentLinkBridgeDTO {
  parentLinkId: string;
  parentUserId: string;
  parentName: string;
  enrollmentId: string;
  classId: string;
  ownerTutorId: string;
  studentProfileId: string;
  studentName: string;
  relationshipLabel: string | null;
}
