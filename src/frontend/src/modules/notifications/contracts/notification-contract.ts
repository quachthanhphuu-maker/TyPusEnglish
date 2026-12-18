import type { AttachmentDTO } from '@/modules/files/contracts/file-contract';

// ============================================================================
// ENUMS & CONSTANTS (Task 09: 09-001..029 + 07-024..030 + 08-030..031)
// Note: 09-015 Voice/Video Call uses verified external HTTPS room handoff;
// native WebRTC SFU media server remains out-of-scope on serverless.
// ============================================================================

export const CHAT_THREAD_TYPES = [
  'DIRECT_TUTOR_STUDENT', // 09-001
  'DIRECT_TUTOR_PARENT', // 09-002
  'CLASS_GROUP', // 09-003
  'TRIAD_GROUP', // 09-004 (Tutor + Student + Linked Parent(s))
] as const;
export type ChatThreadType = (typeof CHAT_THREAD_TYPES)[number];

export const CHAT_MESSAGE_TYPES = [
  'TEXT', // 09-005
  'IMAGE', // 09-006
  'FILE', // 09-006
  'VOICE_NOTE', // 09-007
  'CALL_LINK', // 09-015 external HTTPS meeting/call handoff
] as const;
export type ChatMessageType = (typeof CHAT_MESSAGE_TYPES)[number];

export const ANNOUNCEMENT_SCOPES = [
  'CLASS', // 09-016
  'INDIVIDUAL_STUDENTS', // 09-017
  'CLASS_PARENTS', // 09-017
  'INDIVIDUAL_PARENTS', // 09-017
] as const;
export type AnnouncementScope = (typeof ANNOUNCEMENT_SCOPES)[number];

export const NOTIFICATION_CATEGORIES = [
  'NEW_ASSIGNMENT', // 09-020
  'ASSIGNMENT_DEADLINE', // 09-021, 07-026
  'STUDENT_SUBMITTED', // 09-022
  'GRADE_PUBLISHED', // 09-023, 07-027
  'LESSON_REMINDER', // 09-024, 07-024
  'LESSON_RESCHEDULED_OR_CANCELLED', // 09-025, 07-025
  'STUDENT_ABSENT', // 09-026, 07-028
  'NEW_REPORT', // 09-027, 07-029
  'INVITATION_OR_LINK', // 09-028
  'LEAVE_OR_RESCHEDULE_RESULT', // 09-029
  'TUITION_NEW_CHARGE', // 08-030
  'TUITION_DUE_REMINDER', // 08-031
  'ANNOUNCEMENT', // 09-016..017
] as const;
export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number];

export type NotificationErrorCode =
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'VALIDATION_ERROR'
  | 'CLASS_NOT_FOUND'
  | 'ENROLLMENT_NOT_FOUND'
  | 'PARENT_LINK_INACTIVE'
  | 'THREAD_NOT_FOUND'
  | 'MESSAGE_NOT_FOUND'
  | 'MESSAGE_ALREADY_REVOKED'
  | 'ANNOUNCEMENT_NOT_FOUND'
  | 'NOTIFICATION_NOT_FOUND'
  | 'ATTACHMENT_NOT_FOUND'
  | 'UNSAFE_CALL_URL'
  | 'UNSUPPORTED_FILE_TYPE'
  | 'FILE_SIGNATURE_MISMATCH'
  | 'FILE_TOO_LARGE'
  | 'RATE_LIMITED'
  | 'INTERNAL_ERROR';

export type NotificationActionResult<T> =
  | { success: true; data: T }
  | {
      success: false;
      errorCode: NotificationErrorCode;
      fieldErrors?: Partial<Record<string, string>>;
    };

// ============================================================================
// CHAT THREADS, MESSAGES, PRESENCE, PIN, MUTE & SEARCH (09-001 .. 09-015)
// ============================================================================

export interface ChatParticipantDTO {
  userId: string;
  displayName: string;
  role: 'TUTOR' | 'STUDENT' | 'PARENT';
  isOnline: boolean; // 09-011 (active heartbeat within last 90s)
  isTyping: boolean; // 09-011 (typing heartbeat within last 10s)
  lastReadAt: string | null; // 09-010
}

export interface ChatReplyPreviewDTO {
  id: string;
  senderName: string;
  messageType: ChatMessageType;
  bodyPreview: string;
  isRevoked: boolean;
}

export interface ChatMessageDTO {
  id: string;
  threadId: string;
  senderUserId: string;
  senderName: string;
  senderRole: 'TUTOR' | 'STUDENT' | 'PARENT';
  messageType: ChatMessageType;
  body: string | null; // null when isRevoked === true
  attachment: AttachmentDTO | null; // 09-006, 09-007
  durationSeconds: number | null; // for VOICE_NOTE (09-007)
  callRoomUrl: string | null; // for CALL_LINK (09-015)
  replyTo: ChatReplyPreviewDTO | null; // 09-008
  isPinned: boolean; // 09-013
  isRevoked: boolean; // 09-009
  editedAt: string | null; // 09-009
  readByUserIds: string[]; // 09-010
  createdAt: string;
}

export interface ChatThreadSummaryDTO {
  id: string;
  threadType: ChatThreadType;
  title: string;
  classId: string | null;
  className: string | null;
  enrollmentId: string | null;
  isMuted: boolean; // 09-014
  unreadCount: number;
  pinnedMessagesCount: number;
  participants: ChatParticipantDTO[];
  lastMessagePreview: string | null;
  lastMessageAt: string | null;
  updatedAt: string;
}

export interface ChatThreadDetailDTO extends ChatThreadSummaryDTO {
  messages: ChatMessageDTO[];
  pinnedMessages: ChatMessageDTO[];
}

export interface CreateOrGetChatThreadInput {
  threadType: ChatThreadType;
  classId?: string | null; // required for CLASS_GROUP
  enrollmentId?: string | null; // required for DIRECT_TUTOR_STUDENT, DIRECT_TUTOR_PARENT, TRIAD_GROUP
  parentLinkId?: string | null; // required for DIRECT_TUTOR_PARENT when multiple parents exist
}

export interface SendChatMessageInput {
  messageType?: ChatMessageType;
  body?: string | null;
  attachmentId?: string | null;
  durationSeconds?: number | null;
  callRoomUrl?: string | null; // 09-015 https:// allowlisted call link
  replyToMessageId?: string | null; // 09-008
}

export interface EditChatMessageInput {
  body: string;
}

export interface UpdateThreadStateInput {
  markRead?: boolean;
  isTyping?: boolean;
  isMuted?: boolean;
}

// ============================================================================
// ANNOUNCEMENTS WITH AUDIENCE PREVIEW, PIN & READ TRACKING (09-016 .. 09-019)
// ============================================================================

export interface AnnouncementReadReceiptDTO {
  recipientUserId: string;
  recipientName: string;
  recipientRole: 'STUDENT' | 'PARENT';
  readAt: string | null;
}

export interface AnnouncementDTO {
  id: string;
  classId: string;
  className: string;
  authorTutorId: string;
  authorTutorName: string;
  scope: AnnouncementScope;
  title: string;
  content: string;
  isPinned: boolean; // 09-018
  recipientCount: number; // PRD SCH-02 audience preview count
  readCount: number; // 09-019
  isReadByMe: boolean;
  receipts?: AnnouncementReadReceiptDTO[]; // Tutor-only read tracking (09-019)
  createdAt: string;
  updatedAt: string;
}

export interface CreateAnnouncementInput {
  classId: string;
  scope: AnnouncementScope;
  targetUserIds?: string[]; // for INDIVIDUAL_STUDENTS / INDIVIDUAL_PARENTS
  title: string;
  content: string;
  isPinned?: boolean;
}

// ============================================================================
// SYSTEM NOTIFICATIONS & RECIPIENT PREFERENCES (09-020..029, 07-024..030)
// ============================================================================

export interface NotificationItemDTO {
  id: string;
  category: NotificationCategory;
  title: string;
  body: string;
  actionHref: string | null;
  classId: string | null;
  studentProfileId: string | null;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationPreferenceDTO {
  userId: string;
  inAppEnabled: boolean;
  emailDigestEnabled: boolean;
  mutedCategories: NotificationCategory[]; // 07-030 customizable categories
  quietHoursStart: string | null; // HH:mm
  quietHoursEnd: string | null; // HH:mm
  updatedAt: string;
}

export interface UpdateNotificationPreferenceInput {
  inAppEnabled?: boolean;
  emailDigestEnabled?: boolean;
  mutedCategories?: NotificationCategory[];
  quietHoursStart?: string | null;
  quietHoursEnd?: string | null;
}

export interface NotificationInboxBundleDTO {
  unreadCount: number;
  items: NotificationItemDTO[];
  preferences: NotificationPreferenceDTO;
}
