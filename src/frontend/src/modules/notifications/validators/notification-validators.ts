import { z } from 'zod';
import {
  ANNOUNCEMENT_SCOPES,
  CHAT_MESSAGE_TYPES,
  CHAT_THREAD_TYPES,
  NOTIFICATION_CATEGORIES,
} from '../contracts/notification-contract';
import { NotificationDomainError } from '../lib/errors';

const HH_MM_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export const CreateOrGetChatThreadSchema = z
  .object({
    threadType: z.enum(CHAT_THREAD_TYPES),
    classId: z.string().trim().min(1).nullable().optional(),
    enrollmentId: z.string().trim().min(1).nullable().optional(),
    parentLinkId: z.string().trim().min(1).nullable().optional(),
  })
  .superRefine((val, ctx) => {
    if (val.threadType === 'CLASS_GROUP' && !val.classId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['classId'],
        message: 'CLASS_ID_REQUIRED_FOR_CLASS_GROUP',
      });
    }
    if (
      (val.threadType === 'DIRECT_TUTOR_STUDENT' ||
        val.threadType === 'DIRECT_TUTOR_PARENT' ||
        val.threadType === 'TRIAD_GROUP') &&
      !val.enrollmentId &&
      !val.parentLinkId
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['enrollmentId'],
        message: 'ENROLLMENT_REQUIRED_FOR_THREAD',
      });
    }
  });

export const SendChatMessageSchema = z
  .object({
    messageType: z.enum(CHAT_MESSAGE_TYPES).optional(),
    body: z.string().trim().max(4000).nullable().optional(),
    attachmentId: z.string().trim().min(1).nullable().optional(),
    durationSeconds: z.number().int().min(1).max(1800).nullable().optional(),
    callRoomUrl: z.string().trim().max(500).nullable().optional(),
    replyToMessageId: z.string().trim().min(1).nullable().optional(),
  })
  .superRefine((val, ctx) => {
    const type = val.messageType ?? 'TEXT';
    if (type === 'TEXT' && (!val.body || val.body.length === 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['body'],
        message: 'MESSAGE_BODY_REQUIRED',
      });
    }
    if (
      (type === 'IMAGE' || type === 'FILE' || type === 'VOICE_NOTE') &&
      !val.attachmentId
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['attachmentId'],
        message: 'ATTACHMENT_REQUIRED',
      });
    }
    if (type === 'CALL_LINK' && !val.callRoomUrl) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['callRoomUrl'],
        message: 'CALL_ROOM_URL_REQUIRED',
      });
    }
  });

export const EditChatMessageSchema = z.object({
  body: z.string().trim().min(1, 'MESSAGE_BODY_REQUIRED').max(4000),
});

export const UpdateThreadStateSchema = z.object({
  markRead: z.boolean().optional(),
  isTyping: z.boolean().optional(),
  isMuted: z.boolean().optional(),
});

export const CreateAnnouncementSchema = z
  .object({
    classId: z.string().trim().min(1, 'CLASS_ID_REQUIRED'),
    scope: z.enum(ANNOUNCEMENT_SCOPES),
    targetUserIds: z.array(z.string().trim().min(1)).optional(),
    title: z.string().trim().min(1, 'ANNOUNCEMENT_TITLE_REQUIRED').max(200),
    content: z.string().trim().min(1, 'ANNOUNCEMENT_CONTENT_REQUIRED').max(6000),
    isPinned: z.boolean().optional(),
  })
  .superRefine((val, ctx) => {
    if (
      (val.scope === 'INDIVIDUAL_STUDENTS' ||
        val.scope === 'INDIVIDUAL_PARENTS') &&
      (!val.targetUserIds || val.targetUserIds.length === 0)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['targetUserIds'],
        message: 'TARGET_USER_IDS_REQUIRED',
      });
    }
  });

export const UpdateNotificationPreferenceSchema = z.object({
  inAppEnabled: z.boolean().optional(),
  emailDigestEnabled: z.boolean().optional(),
  mutedCategories: z.array(z.enum(NOTIFICATION_CATEGORIES)).optional(),
  quietHoursStart: z
    .string()
    .trim()
    .regex(HH_MM_RE, 'INVALID_QUIET_HOURS')
    .nullable()
    .optional(),
  quietHoursEnd: z
    .string()
    .trim()
    .regex(HH_MM_RE, 'INVALID_QUIET_HOURS')
    .nullable()
    .optional(),
});

export function assertNotificationZod<T>(
  schema: z.ZodType<T>,
  input: unknown,
): T {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Partial<Record<string, string>> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.length > 0 ? issue.path.join('.') : '_root';
      if (!fieldErrors[key]) {
        fieldErrors[key] = issue.message;
      }
    }
    throw new NotificationDomainError('VALIDATION_ERROR', fieldErrors);
  }
  return parsed.data;
}
