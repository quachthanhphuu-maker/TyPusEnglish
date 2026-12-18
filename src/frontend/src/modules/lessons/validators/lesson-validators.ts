import { z } from 'zod';
import {
  ATTENDANCE_STATUSES,
  LESSON_DELIVERY_MODES,
  LESSON_OCCURRENCE_TYPES,
  LESSON_STATUSES,
} from '../contracts/lesson-contract';
import { LessonDomainError } from '../lib/errors';
import { isValidIanaTimezone } from '../lib/timezone';

const CONTROL_CHARS_RE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;
const DATE_YYYY_MM_DD_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_HH_MM_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

function hasNoControlChars(value: string): boolean {
  return !CONTROL_CHARS_RE.test(value);
}

function isValidCalendarDateStr(value: string): boolean {
  if (!DATE_YYYY_MM_DD_RE.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y!, m! - 1, d!));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m! - 1 &&
    dt.getUTCDate() === d
  );
}

export function isSafeMeetingUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048 || CONTROL_CHARS_RE.test(trimmed)) {
    return false;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    if (!parsed.hostname || parsed.hostname.length > 253) return false;
    return true;
  } catch {
    return false;
  }
}

export function assertSafeMeetingUrlOrNull(
  meetingUrl: string | null | undefined,
): string | null | undefined {
  if (meetingUrl === undefined) return undefined;
  if (meetingUrl === null) return null;
  const trimmed = meetingUrl.trim();
  if (!trimmed) return null;
  if (!isSafeMeetingUrl(trimmed)) {
    throw new LessonDomainError('UNSAFE_MEETING_URL', {
      meetingUrl: 'UNSAFE_MEETING_URL',
    });
  }
  return trimmed;
}

const IsoDateTimeSchema = z
  .string()
  .trim()
  .refine((val) => !Number.isNaN(Date.parse(val)), 'INVALID_DATETIME');

const CalendarDateSchema = z
  .string()
  .trim()
  .refine(isValidCalendarDateStr, 'INVALID_DATE_YYYY_MM_DD');

const TimezoneSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .refine((tz) => hasNoControlChars(tz) && isValidIanaTimezone(tz), 'INVALID_TIMEZONE');

const MeetingUrlSchema = z
  .string()
  .trim()
  .max(2048)
  .nullable()
  .optional();

export const CreateTutorHolidaySchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, 'TITLE_REQUIRED')
      .max(200, 'TITLE_TOO_LONG')
      .refine(hasNoControlChars, 'INVALID_TITLE'),
    startDate: CalendarDateSchema,
    endDate: CalendarDateSchema,
    isRecurringYearly: z.boolean().optional().default(false),
    notes: z.string().max(2000).nullable().optional(),
  })
  .refine((data) => data.endDate >= data.startDate, {
    path: ['endDate'],
    message: 'END_DATE_BEFORE_START_DATE',
  });

export const CreateLessonSeriesSchema = z
  .object({
    classId: z.string().trim().min(1, 'CLASS_ID_REQUIRED'),
    title: z
      .string()
      .trim()
      .min(1, 'TITLE_REQUIRED')
      .max(255, 'TITLE_TOO_LONG')
      .refine(hasNoControlChars, 'INVALID_TITLE'),
    daysOfWeek: z
      .array(z.number().int().min(0).max(6))
      .min(1, 'DAYS_OF_WEEK_REQUIRED')
      .max(7),
    startTimeLocal: z
      .string()
      .trim()
      .regex(TIME_HH_MM_RE, 'INVALID_START_TIME_HH_MM'),
    durationMinutes: z.number().int().min(15).max(480),
    timezone: TimezoneSchema.optional().default('Asia/Ho_Chi_Minh'),
    seriesStartDate: CalendarDateSchema,
    seriesEndDate: CalendarDateSchema,
    deliveryMode: z.enum(LESSON_DELIVERY_MODES),
    locationText: z
      .string()
      .trim()
      .max(500)
      .refine(hasNoControlChars, 'INVALID_LOCATION')
      .nullable()
      .optional(),
    meetingUrl: MeetingUrlSchema,
    objectives: z.array(z.string().trim().min(1).max(300)).max(30).optional().default([]),
    allowConflictOverride: z.boolean().optional().default(false),
  })
  .refine((data) => data.seriesEndDate >= data.seriesStartDate, {
    path: ['seriesEndDate'],
    message: 'SERIES_END_BEFORE_START',
  });

export const CreateLessonSchema = z
  .object({
    classId: z.string().trim().min(1, 'CLASS_ID_REQUIRED'),
    title: z
      .string()
      .trim()
      .min(1, 'TITLE_REQUIRED')
      .max(255, 'TITLE_TOO_LONG')
      .refine(hasNoControlChars, 'INVALID_TITLE'),
    occurrenceType: z.enum(LESSON_OCCURRENCE_TYPES).optional().default('SINGLE'),
    makeupForLessonId: z.string().trim().min(1).nullable().optional(),
    scheduledStartAt: IsoDateTimeSchema,
    scheduledEndAt: IsoDateTimeSchema,
    timezone: TimezoneSchema.optional().default('Asia/Ho_Chi_Minh'),
    deliveryMode: z.enum(LESSON_DELIVERY_MODES),
    locationText: z
      .string()
      .trim()
      .max(500)
      .refine(hasNoControlChars, 'INVALID_LOCATION')
      .nullable()
      .optional(),
    meetingUrl: MeetingUrlSchema,
    objectives: z.array(z.string().trim().min(1).max(300)).max(30).optional().default([]),
    plannedContent: z.string().max(10000).nullable().optional(),
    lessonPlanId: z.string().trim().min(1).nullable().optional(),
    attachedMaterialIds: z.array(z.string().trim().min(1)).max(30).optional().default([]),
    linkedAssignmentIds: z.array(z.string().trim().min(1)).max(30).optional().default([]),
    privateNote: z.string().max(10000).nullable().optional(),
    allowConflictOverride: z.boolean().optional().default(false),
  })
  .refine(
    (data) => Date.parse(data.scheduledEndAt) > Date.parse(data.scheduledStartAt),
    {
      path: ['scheduledEndAt'],
      message: 'SCHEDULED_END_MUST_FOLLOW_START',
    },
  );

export const UpdateLessonSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, 'TITLE_REQUIRED')
      .max(255, 'TITLE_TOO_LONG')
      .refine(hasNoControlChars, 'INVALID_TITLE')
      .optional(),
    scheduledStartAt: IsoDateTimeSchema.optional(),
    scheduledEndAt: IsoDateTimeSchema.optional(),
    actualStartedAt: IsoDateTimeSchema.nullable().optional(),
    actualEndedAt: IsoDateTimeSchema.nullable().optional(),
    status: z.enum(LESSON_STATUSES).optional(),
    statusReason: z.string().max(2000).nullable().optional(),
    deliveryMode: z.enum(LESSON_DELIVERY_MODES).optional(),
    locationText: z
      .string()
      .trim()
      .max(500)
      .refine(hasNoControlChars, 'INVALID_LOCATION')
      .nullable()
      .optional(),
    meetingUrl: MeetingUrlSchema,
    objectives: z.array(z.string().trim().min(1).max(300)).max(30).optional(),
    plannedContent: z.string().max(10000).nullable().optional(),
    taughtSummary: z.string().max(10000).nullable().optional(),
    topicsToReview: z.array(z.string().trim().min(1).max(300)).max(50).optional(),
    lessonPlanId: z.string().trim().min(1).nullable().optional(),
    attachedMaterialIds: z.array(z.string().trim().min(1)).max(30).optional(),
    linkedAssignmentIds: z.array(z.string().trim().min(1)).max(30).optional(),
    privateNote: z.string().max(10000).nullable().optional(),
    privateFollowUp: z.string().max(10000).nullable().optional(),
    allowConflictOverride: z.boolean().optional().default(false),
  })
  .refine(
    (data) =>
      !(data.scheduledStartAt && data.scheduledEndAt) ||
      Date.parse(data.scheduledEndAt) > Date.parse(data.scheduledStartAt),
    {
      path: ['scheduledEndAt'],
      message: 'SCHEDULED_END_MUST_FOLLOW_START',
    },
  );

export const BulkUpsertAttendanceItemSchema = z.object({
  enrollmentId: z.string().trim().min(1, 'ENROLLMENT_ID_REQUIRED'),
  status: z.enum(ATTENDANCE_STATUSES),
  lateMinutes: z.number().int().min(0).max(480).nullable().optional(),
  reason: z.string().max(2000).nullable().optional(),
  comprehensionRating: z.number().int().min(1).max(5).nullable().optional(),
  comprehensionNotes: z.string().max(5000).nullable().optional(),
  participationRating: z.number().int().min(1).max(5).nullable().optional(),
  attitudeNotes: z.string().max(5000).nullable().optional(),
  individualTopicsToReview: z.array(z.string().trim().min(1).max(300)).max(30).optional(),
  parentSummaryNote: z.string().max(5000).nullable().optional(),
  publishFeedback: z.boolean().optional(),
});

export const RecordLessonAttendanceSchema = z
  .object({
    taughtSummary: z.string().max(10000).nullable().optional(),
    topicsToReview: z.array(z.string().trim().min(1).max(300)).max(50).optional(),
    markLessonCompleted: z.boolean().optional().default(false),
    actualStartedAt: IsoDateTimeSchema.nullable().optional(),
    actualEndedAt: IsoDateTimeSchema.nullable().optional(),
    items: z.array(BulkUpsertAttendanceItemSchema).min(1, 'ATTENDANCE_ITEMS_REQUIRED').max(200),
  })
  .refine(
    (data) =>
      !data.actualEndedAt ||
      (Boolean(data.actualStartedAt) &&
        Date.parse(data.actualEndedAt) >= Date.parse(data.actualStartedAt!)),
    {
      path: ['actualEndedAt'],
      message: 'ACTUAL_END_MUST_FOLLOW_ACTUAL_START',
    },
  );

export const CreateRescheduleRequestSchema = z
  .object({
    proposedStartAt: IsoDateTimeSchema,
    proposedEndAt: IsoDateTimeSchema,
    reason: z
      .string()
      .trim()
      .min(3, 'REASON_REQUIRED')
      .max(2000, 'REASON_TOO_LONG')
      .refine(hasNoControlChars, 'INVALID_REASON'),
  })
  .refine(
    (data) => Date.parse(data.proposedEndAt) > Date.parse(data.proposedStartAt),
    {
      path: ['proposedEndAt'],
      message: 'PROPOSED_END_MUST_FOLLOW_START',
    },
  );

export const ResolveRescheduleRequestSchema = z
  .object({
    action: z.enum(['APPROVE_RESCHEDULE', 'APPROVE_AS_MAKEUP', 'REJECT']),
    tutorResponseNote: z.string().max(2000).nullable().optional(),
    overrideStartAt: IsoDateTimeSchema.optional(),
    overrideEndAt: IsoDateTimeSchema.optional(),
    allowConflictOverride: z.boolean().optional().default(false),
  })
  .refine(
    (data) =>
      (!data.overrideStartAt && !data.overrideEndAt) ||
      (Boolean(data.overrideStartAt) &&
        Boolean(data.overrideEndAt) &&
        Date.parse(data.overrideEndAt!) > Date.parse(data.overrideStartAt!)),
    {
      path: ['overrideEndAt'],
      message: 'OVERRIDE_WINDOW_INVALID',
    },
  );

export function parseLessonOrThrow<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of result.error.issues) {
      const field = issue.path.join('.') || '_root';
      if (!fieldErrors[field]) {
        fieldErrors[field] = issue.message;
      }
    }
    throw new LessonDomainError('VALIDATION_ERROR', fieldErrors);
  }
  return result.data;
}
