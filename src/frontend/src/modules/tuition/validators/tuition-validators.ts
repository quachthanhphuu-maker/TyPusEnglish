import { z } from 'zod';
import {
  ABSENCE_BILLING_POLICIES,
  FEE_BILLING_MODELS,
  PAYMENT_METHODS,
  TUITION_CURRENCIES,
} from '../contracts/tuition-contract';
import { TuitionDomainError } from '../lib/errors';

const MAX_SAFE_MINOR_UNITS = 1_000_000_000; // 1B minor units fits 32-bit PostgreSQL INTEGER safely
const YYYY_MM_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const YYYY_MM_DD_RE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

export const UpsertFeePlanSchema = z
  .object({
    classId: z.string().trim().min(1, 'CLASS_ID_REQUIRED'),
    enrollmentId: z.string().trim().min(1).nullable().optional(),
    billingModel: z.enum(FEE_BILLING_MODELS),
    currencyCode: z.enum(TUITION_CURRENCIES).optional(),
    unitRateMinor: z
      .number()
      .int('INTEGER_MINOR_UNITS_REQUIRED')
      .min(0)
      .max(MAX_SAFE_MINOR_UNITS),
    packageSessionsCount: z.number().int().min(1).max(200).nullable().optional(),
    discountPercent: z.number().int().min(0).max(100).optional(),
    discountFixedMinor: z
      .number()
      .int('INTEGER_MINOR_UNITS_REQUIRED')
      .min(0)
      .max(MAX_SAFE_MINOR_UNITS)
      .optional(),
    absencePolicy: z.enum(ABSENCE_BILLING_POLICIES).optional(),
    defaultDueDayOfMonth: z.number().int().min(1).max(28).optional(),
    notes: z.string().trim().max(2000).nullable().optional(),
    changeReason: z.string().trim().max(500).nullable().optional(),
  })
  .superRefine((val, ctx) => {
    if (
      val.billingModel === 'PREPAID_PACKAGE' &&
      (!val.packageSessionsCount || val.packageSessionsCount < 1)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['packageSessionsCount'],
        message: 'PACKAGE_SESSIONS_REQUIRED',
      });
    }
  });

export const CreateManualChargeSchema = z.object({
  enrollmentId: z.string().trim().min(1, 'ENROLLMENT_ID_REQUIRED'),
  title: z.string().trim().min(1, 'CHARGE_TITLE_REQUIRED').max(200),
  description: z.string().trim().max(2000).nullable().optional(),
  billingMonth: z
    .string()
    .trim()
    .regex(YYYY_MM_RE, 'INVALID_BILLING_MONTH')
    .nullable()
    .optional(),
  currencyCode: z.enum(TUITION_CURRENCIES).optional(),
  amountDueMinor: z
    .number()
    .int('INTEGER_MINOR_UNITS_REQUIRED')
    .min(1, 'AMOUNT_MUST_BE_POSITIVE')
    .max(MAX_SAFE_MINOR_UNITS),
  dueDate: z.string().trim().regex(YYYY_MM_DD_RE, 'INVALID_DUE_DATE'),
});

export const GenerateCompletedLessonChargesSchema = z.object({
  classId: z.string().trim().min(1, 'CLASS_ID_REQUIRED'),
  billingMonth: z.string().trim().regex(YYYY_MM_RE, 'INVALID_BILLING_MONTH'),
  dueDate: z.string().trim().regex(YYYY_MM_DD_RE, 'INVALID_DUE_DATE'),
  enrollmentIds: z.array(z.string().trim().min(1)).optional(),
});

export const GetMonthlyTuitionSettlementPreviewSchema = z.object({
  month: z.string().trim().regex(YYYY_MM_RE, 'INVALID_BILLING_MONTH'),
  classId: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
});

export const AdjustTuitionChargeSchema = z.object({
  newAmountDueMinor: z
    .number()
    .int('INTEGER_MINOR_UNITS_REQUIRED')
    .min(0)
    .max(MAX_SAFE_MINOR_UNITS),
  reason: z.string().trim().min(1, 'ADJUSTMENT_REASON_REQUIRED').max(1000),
  dueDate: z.string().trim().regex(YYYY_MM_DD_RE, 'INVALID_DUE_DATE').optional(),
});

export const RecordTutorPaymentSchema = z.object({
  idempotencyKey: z.string().trim().min(4, 'IDEMPOTENCY_KEY_REQUIRED').max(128),
  amountMinor: z
    .number()
    .int('INTEGER_MINOR_UNITS_REQUIRED')
    .min(1, 'AMOUNT_MUST_BE_POSITIVE')
    .max(MAX_SAFE_MINOR_UNITS),
  method: z.enum(PAYMENT_METHODS),
  paidAt: z.string().trim().min(1).optional(),
  referenceNote: z.string().trim().max(500).nullable().optional(),
  proofAttachmentId: z.string().trim().min(1).nullable().optional(),
});

export const ReverseTuitionPaymentSchema = z.object({
  idempotencyKey: z.string().trim().min(4, 'IDEMPOTENCY_KEY_REQUIRED').max(128),
  reason: z.string().trim().min(1, 'REVERSAL_REASON_REQUIRED').max(1000),
});

export const SubmitParentPaymentProofSchema = z.object({
  idempotencyKey: z.string().trim().min(4, 'IDEMPOTENCY_KEY_REQUIRED').max(128),
  parentLinkId: z.string().trim().min(1, 'PARENT_LINK_ID_REQUIRED'),
  amountMinor: z
    .number()
    .int('INTEGER_MINOR_UNITS_REQUIRED')
    .min(1, 'AMOUNT_MUST_BE_POSITIVE')
    .max(MAX_SAFE_MINOR_UNITS),
  paidAt: z.string().trim().min(1).optional(),
  referenceNote: z.string().trim().max(500).nullable().optional(),
  proofAttachmentId: z.string().trim().min(1, 'PROOF_ATTACHMENT_REQUIRED'),
});

export const ConfirmParentPaymentSchema = z
  .object({
    action: z.enum(['CONFIRM', 'REJECT']),
    rejectionReason: z.string().trim().max(500).nullable().optional(),
  })
  .superRefine((val, ctx) => {
    if (val.action === 'REJECT' && !val.rejectionReason) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['rejectionReason'],
        message: 'REJECTION_REASON_REQUIRED',
      });
    }
  });

export const UpsertTutorBankAccountSchema = z.object({
  bankBin: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'INVALID_BANK_BIN'),
  bankShortName: z.string().trim().min(2).max(40),
  accountNumber: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9]{4,30}$/, 'INVALID_ACCOUNT_NUMBER'),
  accountHolderName: z.string().trim().min(2).max(120),
  isDefault: z.boolean().optional(),
});

export const CreateTuitionInquirySchema = z.object({
  parentLinkId: z.string().trim().min(1, 'PARENT_LINK_ID_REQUIRED'),
  chargeId: z.string().trim().min(1, 'CHARGE_ID_REQUIRED'),
  message: z.string().trim().min(1, 'INQUIRY_MESSAGE_REQUIRED').max(2000),
});

export const ResolveTuitionInquirySchema = z.object({
  tutorResponse: z.string().trim().min(1, 'TUTOR_RESPONSE_REQUIRED').max(2000),
});

export function assertTuitionZod<T>(schema: z.ZodType<T>, input: unknown): T {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Partial<Record<string, string>> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.length > 0 ? issue.path.join('.') : '_root';
      if (!fieldErrors[key]) {
        fieldErrors[key] = issue.message;
      }
    }
    throw new TuitionDomainError('VALIDATION_ERROR', fieldErrors);
  }
  return parsed.data;
}
