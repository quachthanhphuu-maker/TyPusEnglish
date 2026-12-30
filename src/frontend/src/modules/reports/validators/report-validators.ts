import { z } from 'zod';
import {
  LEARNING_GOAL_METRIC_TYPES,
  LEARNING_GOAL_STATUSES,
  REPORT_PERIOD_TYPES,
} from '../contracts/report-contract';
import { ReportDomainError } from '../lib/errors';

function parseIsoOrDateOnly(value: string, isEndOfDay: boolean): Date | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const suffix = isEndOfDay ? 'T23:59:59.999Z' : 'T00:00:00.000Z';
    const d = new Date(`${trimmed}${suffix}`);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export const CreateLearningGoalSchema = z.object({
  studentProfileId: z.string().trim().min(1).nullable().optional(),
  title: z.string().trim().min(1, 'GOAL_TITLE_REQUIRED').max(200),
  description: z.string().trim().max(2000).nullable().optional(),
  metricType: z.enum(LEARNING_GOAL_METRIC_TYPES),
  targetValue: z.number().finite().positive('TARGET_VALUE_MUST_BE_POSITIVE').max(100_000),
  targetDate: z.string().trim().min(1).nullable().optional(),
});

export const UpdateLearningGoalSchema = z
  .object({
    title: z.string().trim().min(1, 'GOAL_TITLE_REQUIRED').max(200).optional(),
    description: z.string().trim().max(2000).nullable().optional(),
    targetValue: z.number().finite().positive('TARGET_VALUE_MUST_BE_POSITIVE').max(100_000).optional(),
    targetDate: z.string().trim().min(1).nullable().optional(),
    status: z.enum(LEARNING_GOAL_STATUSES).optional(),
  })
  .refine(
    (v) =>
      v.title !== undefined ||
      v.description !== undefined ||
      v.targetValue !== undefined ||
      v.targetDate !== undefined ||
      v.status !== undefined,
    { message: 'EMPTY_UPDATE' },
  );

export const CreatePeriodicReportSchema = z
  .object({
    enrollmentId: z.string().trim().min(1, 'ENROLLMENT_ID_REQUIRED'),
    periodType: z.enum(REPORT_PERIOD_TYPES),
    periodStart: z.string().trim().min(1, 'PERIOD_START_REQUIRED'),
    periodEnd: z.string().trim().min(1, 'PERIOD_END_REQUIRED'),
    strengths: z.string().trim().max(4000).nullable().optional(),
    areasForImprovement: z.string().trim().max(4000).nullable().optional(),
    tutorComments: z.string().trim().min(1, 'TUTOR_COMMENTS_REQUIRED').max(8000),
    recommendedNextGoals: z.array(z.string().trim().min(1).max(300)).max(20).optional(),
    publishNow: z.boolean().optional(),
  })
  .superRefine((data, ctx) => {
    const start = parseIsoOrDateOnly(data.periodStart, false);
    const end = parseIsoOrDateOnly(data.periodEnd, true);
    if (!start) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['periodStart'],
        message: 'INVALID_PERIOD_START',
      });
    }
    if (!end) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['periodEnd'],
        message: 'INVALID_PERIOD_END',
      });
    }
    if (start && end && end.getTime() < start.getTime()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['periodEnd'],
        message: 'PERIOD_END_BEFORE_START',
      });
    }
  });

export const UpdatePeriodicReportDraftSchema = z
  .object({
    strengths: z.string().trim().max(4000).nullable().optional(),
    areasForImprovement: z.string().trim().max(4000).nullable().optional(),
    tutorComments: z.string().trim().min(1, 'TUTOR_COMMENTS_REQUIRED').max(8000).optional(),
    recommendedNextGoals: z.array(z.string().trim().min(1).max(300)).max(20).optional(),
    refreshAggregatedMetrics: z.boolean().optional(),
  })
  .refine(
    (v) =>
      v.strengths !== undefined ||
      v.areasForImprovement !== undefined ||
      v.tutorComments !== undefined ||
      v.recommendedNextGoals !== undefined ||
      v.refreshAggregatedMetrics !== undefined,
    { message: 'EMPTY_UPDATE' },
  );

export const PublishPeriodicReportSchema = z.object({
  shareWithLinkedStudent: z.boolean().optional(),
});

export const GenerateZaloReportDraftSchema = z
  .object({
    enrollmentId: z.string().trim().min(1, 'ENROLLMENT_ID_REQUIRED'),
    periodType: z.enum(['WEEKLY', 'MONTHLY']),
    periodStart: z.string().trim().min(1, 'PERIOD_START_REQUIRED'),
    periodEnd: z.string().trim().min(1, 'PERIOD_END_REQUIRED'),
    locale: z.enum(['vi', 'en']),
  })
  .superRefine((data, ctx) => {
    const start = parseIsoOrDateOnly(data.periodStart, false);
    const end = parseIsoOrDateOnly(data.periodEnd, true);
    if (!start) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['periodStart'],
        message: 'INVALID_PERIOD_START',
      });
    }
    if (!end) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['periodEnd'],
        message: 'INVALID_PERIOD_END',
      });
    }
    if (start && end && end.getTime() < start.getTime()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['periodEnd'],
        message: 'PERIOD_END_BEFORE_START',
      });
    }
  });

export function parseReportPeriodBounds(
  periodStartStr: string,
  periodEndStr: string,
): { periodStart: Date; periodEnd: Date } {
  const start = parseIsoOrDateOnly(periodStartStr, false);
  const end = parseIsoOrDateOnly(periodEndStr, true);
  if (!start || !end || end.getTime() < start.getTime()) {
    throw new ReportDomainError('VALIDATION_ERROR', {
      periodEnd: 'INVALID_PERIOD_RANGE',
    });
  }
  return { periodStart: start, periodEnd: end };
}

export function parseOptionalTargetDate(raw?: string | null): Date | null | undefined {
  if (raw === undefined) return undefined;
  if (raw === null) return null;
  const parsed = parseIsoOrDateOnly(raw, true);
  if (!parsed) {
    throw new ReportDomainError('VALIDATION_ERROR', {
      targetDate: 'INVALID_TARGET_DATE',
    });
  }
  return parsed;
}

export function assertZodSchema<T>(schema: z.ZodType<T>, input: unknown): T {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Partial<Record<string, string>> = {};
    for (const issue of parsed.error.issues) {
      const path = issue.path.length > 0 ? issue.path.join('.') : '_root';
      if (!fieldErrors[path]) {
        fieldErrors[path] = issue.message;
      }
    }
    throw new ReportDomainError('VALIDATION_ERROR', fieldErrors);
  }
  return parsed.data;
}
