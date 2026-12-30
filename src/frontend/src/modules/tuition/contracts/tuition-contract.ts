import type { SubjectCode } from '@/modules/classes/contracts/class-contract';
import type { AttachmentDTO } from '@/modules/files/contracts/file-contract';

export type { SubjectCode };

// ============================================================================
// ENUMS & CONSTANTS (Task 08: 08-001 .. 08-040)
// Strict Architectural Rule: Reports MUST NEVER import Tuition!
// Integer minor units: VND exponent = 0, USD exponent = 2 (`docs/DATABASE.md`)
// ============================================================================

export const TUITION_CURRENCIES = ['VND', 'USD'] as const;
export type TuitionCurrencyCode = (typeof TUITION_CURRENCIES)[number];

export const CURRENCY_EXPONENTS: Record<TuitionCurrencyCode, number> = {
  VND: 0,
  USD: 2,
} as const;

export const FEE_PLAN_SCOPES = ['CLASS', 'STUDENT_ENROLLMENT'] as const;
export type FeePlanScope = (typeof FEE_PLAN_SCOPES)[number];

export const FEE_BILLING_MODELS = [
  'PER_SESSION',
  'PER_HOUR',
  'MONTHLY_FIXED',
  'PREPAID_PACKAGE',
] as const;
export type FeeBillingModel = (typeof FEE_BILLING_MODELS)[number];

export const ABSENCE_BILLING_POLICIES = [
  'CHARGE_UNEXCUSED_ONLY',
  'WAIVE_EXCUSED_AND_MAKEUP',
  'CHARGE_ALL_SCHEDULED',
] as const;
export type AbsenceBillingPolicy = (typeof ABSENCE_BILLING_POLICIES)[number];

export const TUITION_CHARGE_SOURCES = [
  'AUTO_COMPLETED_LESSONS',
  'MONTHLY_CYCLE',
  'PREPAID_PACKAGE',
  'MANUAL',
] as const;
export type TuitionChargeSource = (typeof TUITION_CHARGE_SOURCES)[number];

export const TUITION_CHARGE_STATUSES = [
  'UNPAID',
  'PARTIALLY_PAID',
  'PAID',
  'OVERDUE',
] as const;
export type TuitionChargeStatus = (typeof TUITION_CHARGE_STATUSES)[number];

export const PAYMENT_METHODS = ['CASH', 'BANK_TRANSFER'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_ENTRY_KINDS = ['PAYMENT', 'REVERSAL'] as const;
export type PaymentEntryKind = (typeof PAYMENT_ENTRY_KINDS)[number];

export const PAYMENT_CONFIRMATION_STATUSES = [
  'PENDING_CONFIRMATION',
  'CONFIRMED',
  'REJECTED',
] as const;
export type PaymentConfirmationStatus = (typeof PAYMENT_CONFIRMATION_STATUSES)[number];

export const TUITION_INQUIRY_STATUSES = ['OPEN', 'RESOLVED'] as const;
export type TuitionInquiryStatus = (typeof TUITION_INQUIRY_STATUSES)[number];

export const REVENUE_PERIOD_WINDOWS = ['WEEK', 'MONTH', 'YEAR'] as const;
export type RevenuePeriodWindow = (typeof REVENUE_PERIOD_WINDOWS)[number];

export type TuitionErrorCode =
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'VALIDATION_ERROR'
  | 'CLASS_NOT_FOUND'
  | 'ENROLLMENT_NOT_FOUND'
  | 'FEE_PLAN_NOT_FOUND'
  | 'CHARGE_NOT_FOUND'
  | 'PAYMENT_NOT_FOUND'
  | 'BANK_ACCOUNT_NOT_FOUND'
  | 'INQUIRY_NOT_FOUND'
  | 'ATTACHMENT_NOT_FOUND'
  | 'OVERPAYMENT_NOT_ALLOWED'
  | 'DUPLICATE_REVERSAL'
  | 'MISMATCHED_REVERSAL'
  | 'PAYMENT_NOT_CONFIRMED'
  | 'IDEMPOTENCY_KEY_REUSED_DIFFERENT_PAYLOAD'
  | 'UNSUPPORTED_FILE_TYPE'
  | 'FILE_SIGNATURE_MISMATCH'
  | 'FILE_TOO_LARGE'
  | 'RATE_LIMITED'
  | 'INTERNAL_ERROR';

export type TuitionActionResult<T> =
  | { success: true; data: T }
  | {
      success: false;
      errorCode: TuitionErrorCode;
      fieldErrors?: Partial<Record<string, string>>;
    };

// ============================================================================
// FEE PLANS, DISCOUNTS, ABSENCE RULES & RATE HISTORY (08-001 .. 08-009)
// ============================================================================

export interface FeePlanHistoryItemDTO {
  id: string;
  previousRateMinor: number | null;
  newRateMinor: number;
  previousDiscountPercent: number | null;
  newDiscountPercent: number;
  previousDiscountMinor: number | null;
  newDiscountMinor: number;
  reason: string | null;
  changedByUserId: string;
  changedAt: string;
}

export interface FeePlanDTO {
  id: string;
  classId: string;
  className: string;
  enrollmentId: string | null; // null = CLASS default (08-002); non-null = per-student override (08-001)
  studentProfileId: string | null;
  studentName: string | null;
  scope: FeePlanScope;
  billingModel: FeeBillingModel; // PER_SESSION | PER_HOUR | MONTHLY_FIXED | PREPAID_PACKAGE
  currencyCode: TuitionCurrencyCode;
  currencyExponent: number;
  unitRateMinor: number; // integer minor units
  packageSessionsCount: number | null; // for PREPAID_PACKAGE (08-006)
  discountPercent: number; // 0..100 (08-007)
  discountFixedMinor: number; // >= 0 (08-007)
  absencePolicy: AbsenceBillingPolicy; // 08-009
  defaultDueDayOfMonth: number; // 1..28
  notes: string | null;
  isActive: boolean;
  history: FeePlanHistoryItemDTO[]; // 08-008
  updatedAt: string;
}

export interface UpsertFeePlanInput {
  classId: string;
  enrollmentId?: string | null;
  billingModel: FeeBillingModel;
  currencyCode?: TuitionCurrencyCode;
  unitRateMinor: number;
  packageSessionsCount?: number | null;
  discountPercent?: number;
  discountFixedMinor?: number;
  absencePolicy?: AbsenceBillingPolicy;
  defaultDueDayOfMonth?: number;
  notes?: string | null;
  changeReason?: string | null;
}

// ============================================================================
// CHARGES, MONTHLY BILLING SHEET & CALCULATION BREAKDOWN (08-010 .. 08-019, 08-028)
// ============================================================================

export interface ChargeCalculationBreakdownDTO {
  billingModel: FeeBillingModel;
  unitRateMinor: number;
  billableSessionsCount: number;
  billableHours: number;
  excusedWaivedCount: number;
  makeupSessionsCount: number;
  subtotalMinor: number;
  discountPercent: number;
  discountMinor: number;
  adjustmentMinor: number; // +/- manual tutor adjustment (08-019)
  finalAmountMinor: number;
  includedLessonIds: string[];
  notes: string | null;
}

export interface ChargeAdjustmentHistoryItemDTO {
  id: string;
  previousAmountMinor: number;
  newAmountMinor: number;
  deltaMinor: number;
  reason: string;
  changedByUserId: string;
  changedAt: string;
}

export interface TuitionPaymentDTO {
  id: string;
  receiptNumber: string; // e.g. RCP-202612-0001
  chargeId: string;
  kind: PaymentEntryKind; // PAYMENT | REVERSAL (append-only per DATABASE.md line 16)
  reversesPaymentId: string | null;
  isReversed: boolean;
  method: PaymentMethod; // CASH | BANK_TRANSFER
  confirmationStatus: PaymentConfirmationStatus; // PENDING_CONFIRMATION | CONFIRMED | REJECTED
  currencyCode: TuitionCurrencyCode;
  currencyExponent: number;
  amountMinor: number; // positive integer minor units
  paidAt: string;
  referenceNote: string | null;
  proofAttachment: AttachmentDTO | null; // 08-025 private storage proof
  enteredByUserId: string;
  enteredByRole: 'TUTOR' | 'PARENT';
  confirmedByUserId: string | null;
  confirmedAt: string | null;
  rejectionReason: string | null;
  createdAt: string;
}

export interface TutorBankAccountDTO {
  id: string;
  bankBin: string; // e.g. 970436 (Vietcombank), 970422 (MBBank), 970407 (Techcombank)
  bankShortName: string;
  accountNumber: string;
  accountHolderName: string;
  isDefault: boolean;
  createdAt: string;
}

export interface VietQrPayloadDTO {
  bankBin: string;
  bankShortName: string;
  accountNumber: string;
  accountHolderName: string;
  amountMinor: number;
  transferContent: string;
  qrImageUrl: string; // https://img.vietqr.io/image/<BIN>-<ACC>-compact2.png?amount=...&addInfo=...
}

export interface TuitionInquiryDTO {
  id: string;
  chargeId: string;
  enrollmentId: string;
  studentName: string;
  className: string;
  parentUserId: string;
  parentName: string;
  message: string;
  status: TuitionInquiryStatus;
  tutorResponse: string | null;
  resolvedAt: string | null;
  createdAt: string;
}

export interface TuitionChargeSummaryDTO {
  id: string;
  chargeCode: string;
  classId: string;
  className: string;
  enrollmentId: string;
  studentProfileId: string;
  studentName: string;
  billingMonth: string | null; // YYYY-MM (08-012)
  title: string;
  source: TuitionChargeSource;
  currencyCode: TuitionCurrencyCode;
  currencyExponent: number;
  amountDueMinor: number;
  confirmedPaidMinor: number;
  pendingConfirmationMinor: number;
  outstandingBalanceMinor: number; // max(0, amountDueMinor - confirmedPaidMinor)
  dueDate: string; // YYYY-MM-DD (08-013, DATABASE.md line 16)
  status: TuitionChargeStatus; // UNPAID | PARTIALLY_PAID | PAID | OVERDUE (derived!)
  openInquiryCount: number;
  createdAt: string;
}

export interface TuitionChargeDetailDTO extends TuitionChargeSummaryDTO {
  description: string | null;
  breakdown: ChargeCalculationBreakdownDTO; // 08-028
  adjustments: ChargeAdjustmentHistoryItemDTO[]; // 08-019
  payments: TuitionPaymentDTO[]; // 08-018
  inquiries: TuitionInquiryDTO[]; // 08-033
  vietQr: VietQrPayloadDTO | null; // 08-024
}

// ============================================================================
// INPUTS FOR CHARGES, PAYMENTS, REVERSALS, BANK & INQUIRIES
// ============================================================================

export interface CreateManualChargeInput {
  enrollmentId: string;
  title: string;
  description?: string | null;
  billingMonth?: string | null; // YYYY-MM
  currencyCode?: TuitionCurrencyCode;
  amountDueMinor: number;
  dueDate: string; // YYYY-MM-DD
}

export interface GenerateCompletedLessonChargesInput {
  classId: string;
  billingMonth: string; // YYYY-MM
  dueDate: string; // YYYY-MM-DD
  enrollmentIds?: string[]; // omit = all active enrollments in class
}

export interface GetMonthlyTuitionSettlementPreviewInput {
  month: string; // YYYY-MM
  classId?: string;
}

export interface MonthlySettlementSessionDateItemDTO {
  lessonId: string;
  date: string; // YYYY-MM-DD
  status: string;
  billable: boolean;
}

export interface MonthlySettlementStudentPreviewDTO {
  enrollmentId: string;
  studentName: string;
  classId: string;
  className: string;
  feePlanId: string;
  billingModel: FeeBillingModel;
  rateMinor: number;
  currency: TuitionCurrencyCode;
  billableSessionsCount: number;
  excusedSessionsCount: number;
  unexcusedSessionsCount: number;
  estimatedTotalMinor: number;
  sessionDates: MonthlySettlementSessionDateItemDTO[];
  existingChargeId: string | null;
  existingChargeStatus: TuitionChargeStatus | null;
}

export interface MonthlySettlementPreviewDTO {
  month: string; // YYYY-MM
  items: MonthlySettlementStudentPreviewDTO[];
}

export interface AdjustTuitionChargeInput {
  newAmountDueMinor: number;
  reason: string;
  dueDate?: string;
}

export interface RecordTutorPaymentInput {
  idempotencyKey: string;
  amountMinor: number;
  method: PaymentMethod;
  paidAt?: string;
  referenceNote?: string | null;
  proofAttachmentId?: string | null;
}

export interface ReverseTuitionPaymentInput {
  idempotencyKey: string;
  reason: string;
}

export interface SubmitParentPaymentProofInput {
  idempotencyKey: string;
  parentLinkId: string;
  amountMinor: number;
  paidAt?: string;
  referenceNote?: string | null;
  proofAttachmentId: string;
}

export interface ConfirmParentPaymentInput {
  action: 'CONFIRM' | 'REJECT';
  rejectionReason?: string | null;
}

export interface UpsertTutorBankAccountInput {
  bankBin: string;
  bankShortName: string;
  accountNumber: string;
  accountHolderName: string;
  isDefault?: boolean;
}

export interface CreateTuitionInquiryInput {
  parentLinkId: string;
  chargeId: string;
  message: string;
}

export interface ResolveTuitionInquiryInput {
  tutorResponse: string;
}

// ============================================================================
// TUTOR REVENUE ANALYTICS & PARENT CHILD TUITION BUNDLE (08-027..040)
// ============================================================================

export interface RevenueSeriesPointDTO {
  periodLabel: string; // e.g. 2026-12 or 2026-W49
  chargedMinor: number;
  collectedMinor: number;
  outstandingMinor: number;
}

export interface ClassRevenueRowDTO {
  classId: string;
  className: string;
  currencyCode: TuitionCurrencyCode;
  chargedMinor: number;
  collectedMinor: number;
  outstandingMinor: number;
  overdueMinor: number;
  taughtHours: number;
  effectiveHourlyRateMinor: number | null; // 08-038
}

export interface StudentDebtRowDTO {
  enrollmentId: string;
  studentProfileId: string;
  studentName: string;
  classId: string;
  className: string;
  currencyCode: TuitionCurrencyCode;
  totalChargedMinor: number;
  totalCollectedMinor: number;
  outstandingBalanceMinor: number;
  overdueChargesCount: number;
}

export interface TutorFinanceAnalyticsBundleDTO {
  window: RevenuePeriodWindow; // WEEK | MONTH | YEAR (08-034)
  currencyCode: TuitionCurrencyCode;
  totalChargedMinor: number;
  totalCollectedMinor: number; // 08-036
  totalOutstandingMinor: number; // 08-017, 08-036
  totalOverdueMinor: number;
  pendingConfirmationCount: number;
  openInquiriesCount: number;
  totalTaughtHours: number; // 08-038
  effectiveHourlyRevenueMinor: number | null; // 08-038
  projectedNextMonthRevenueMinor: number; // 08-039
  growthSeries: RevenueSeriesPointDTO[]; // 08-037
  byClass: ClassRevenueRowDTO[]; // 08-035
  byStudent: StudentDebtRowDTO[]; // 08-035, 08-017
}

export interface ParentChildTuitionBundleDTO {
  parentLinkId: string;
  enrollmentId: string;
  studentProfileId: string;
  studentName: string;
  classId: string;
  className: string;
  tutorName: string;
  currencyCode: TuitionCurrencyCode;
  totalChargedMinor: number;
  totalPaidMinor: number;
  outstandingBalanceMinor: number;
  overdueChargesCount: number;
  charges: TuitionChargeDetailDTO[]; // 08-027, 08-028, 08-029, 08-032, 08-033
}
