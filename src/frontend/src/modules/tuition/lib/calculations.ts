import crypto from 'node:crypto';
import type {
  AbsenceBillingPolicy,
  ChargeCalculationBreakdownDTO,
  FeeBillingModel,
  TuitionChargeStatus,
  TuitionCurrencyCode,
  VietQrPayloadDTO,
} from '../contracts/tuition-contract';
import { CURRENCY_EXPONENTS } from '../contracts/tuition-contract';

export function getCurrencyExponent(currencyCode: TuitionCurrencyCode): number {
  return CURRENCY_EXPONENTS[currencyCode];
}

export function formatLocalDateInTimezone(
  date: Date = new Date(),
  timeZone = 'Asia/Ho_Chi_Minh',
): string {
  try {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    return formatter.format(date);
  } catch {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    return formatter.format(date);
  }
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Dynamically derives TuitionChargeStatus from `amountDueMinor`, `confirmedPaidMinor`,
 * and `dueDate` (`YYYY-MM-DD`) compared against `todayLocal` (`DATABASE.md` line 16).
 */
export function deriveTuitionChargeStatus(params: {
  amountDueMinor: number;
  confirmedPaidMinor: number;
  dueDate: string; // YYYY-MM-DD
  todayLocal?: string; // YYYY-MM-DD
}): {
  outstandingBalanceMinor: number;
  status: TuitionChargeStatus;
} {
  const outstandingBalanceMinor = Math.max(
    0,
    params.amountDueMinor - params.confirmedPaidMinor,
  );
  const today = params.todayLocal ?? formatLocalDateInTimezone();

  if (outstandingBalanceMinor <= 0) {
    return { outstandingBalanceMinor: 0, status: 'PAID' };
  }
  if (params.dueDate < today) {
    return { outstandingBalanceMinor, status: 'OVERDUE' };
  }
  if (params.confirmedPaidMinor > 0) {
    return { outstandingBalanceMinor, status: 'PARTIALLY_PAID' };
  }
  return { outstandingBalanceMinor, status: 'UNPAID' };
}

export function computeNetLedgerAmounts(
  payments: Array<{
    id: string;
    kind: 'PAYMENT' | 'REVERSAL';
    reversesPaymentId: string | null;
    confirmationStatus: 'PENDING_CONFIRMATION' | 'CONFIRMED' | 'REJECTED';
    amountMinor: number;
  }>,
): {
  confirmedPaidMinor: number;
  pendingConfirmationMinor: number;
  reversedPaymentIds: Set<string>;
} {
  const reversedPaymentIds = new Set<string>();
  let confirmedPaidMinor = 0;
  let pendingConfirmationMinor = 0;

  for (const entry of payments) {
    if (entry.kind === 'REVERSAL' && entry.reversesPaymentId) {
      if (entry.confirmationStatus === 'CONFIRMED') {
        reversedPaymentIds.add(entry.reversesPaymentId);
        confirmedPaidMinor -= entry.amountMinor;
      }
    } else if (entry.kind === 'PAYMENT') {
      if (entry.confirmationStatus === 'CONFIRMED') {
        confirmedPaidMinor += entry.amountMinor;
      } else if (entry.confirmationStatus === 'PENDING_CONFIRMATION') {
        pendingConfirmationMinor += entry.amountMinor;
      }
    }
  }

  return {
    confirmedPaidMinor: Math.max(0, confirmedPaidMinor),
    pendingConfirmationMinor: Math.max(0, pendingConfirmationMinor),
    reversedPaymentIds,
  };
}

export interface BillableLessonInput {
  lessonId: string;
  status: 'COMPLETED' | 'SCHEDULED' | 'POSTPONED';
  occurrenceType: 'SINGLE' | 'RECURRING' | 'MAKEUP';
  durationHours: number;
  attendanceStatus: 'PRESENT' | 'LATE' | 'ABSENT' | 'EXCUSED' | null;
}

export function calculateLessonChargeBreakdown(params: {
  billingModel: FeeBillingModel;
  unitRateMinor: number;
  packageSessionsCount: number | null;
  discountPercent: number;
  discountFixedMinor: number;
  absencePolicy: AbsenceBillingPolicy;
  lessons: BillableLessonInput[];
  alreadyBilledLessonIds: Set<string>;
  notes: string | null;
}): ChargeCalculationBreakdownDTO {
  let billableSessionsCount = 0;
  let billableHours = 0;
  let excusedWaivedCount = 0;
  let makeupSessionsCount = 0;
  const includedLessonIds: string[] = [];

  for (const lesson of params.lessons) {
    if (params.alreadyBilledLessonIds.has(lesson.lessonId)) {
      continue;
    }

    if (params.absencePolicy === 'CHARGE_ALL_SCHEDULED') {
      // Charges all non-cancelled lessons in the period
      billableSessionsCount += 1;
      billableHours += lesson.durationHours;
      if (lesson.occurrenceType === 'MAKEUP') makeupSessionsCount += 1;
      includedLessonIds.push(lesson.lessonId);
      continue;
    }

    // Completed-only billing policies
    if (lesson.status !== 'COMPLETED') {
      continue;
    }

    if (lesson.attendanceStatus === 'EXCUSED') {
      excusedWaivedCount += 1;
      continue;
    }

    if (params.absencePolicy === 'WAIVE_EXCUSED_AND_MAKEUP') {
      const isAttended =
        lesson.attendanceStatus === 'PRESENT' ||
        lesson.attendanceStatus === 'LATE';
      const isMakeup = lesson.occurrenceType === 'MAKEUP';
      if (!isAttended && !isMakeup) {
        continue;
      }
      billableSessionsCount += 1;
      billableHours += lesson.durationHours;
      if (isMakeup) makeupSessionsCount += 1;
      includedLessonIds.push(lesson.lessonId);
      continue;
    }

    // Default: CHARGE_UNEXCUSED_ONLY (charges PRESENT + LATE + unexcused ABSENT)
    const isBillableUnexcused =
      lesson.attendanceStatus === 'PRESENT' ||
      lesson.attendanceStatus === 'LATE' ||
      lesson.attendanceStatus === 'ABSENT';
    if (isBillableUnexcused) {
      billableSessionsCount += 1;
      billableHours += lesson.durationHours;
      if (lesson.occurrenceType === 'MAKEUP') makeupSessionsCount += 1;
      includedLessonIds.push(lesson.lessonId);
    }
  }

  billableHours = round2(billableHours);

  let subtotalMinor = 0;
  switch (params.billingModel) {
    case 'PER_SESSION':
      subtotalMinor = Math.round(billableSessionsCount * params.unitRateMinor);
      break;
    case 'PER_HOUR':
      subtotalMinor = Math.round(billableHours * params.unitRateMinor);
      break;
    case 'MONTHLY_FIXED':
      subtotalMinor = params.unitRateMinor;
      break;
    case 'PREPAID_PACKAGE': {
      const pkgCount = params.packageSessionsCount ?? 1;
      subtotalMinor = Math.round(pkgCount * params.unitRateMinor);
      break;
    }
  }

  const percentDiscount = Math.round(
    (subtotalMinor * Math.min(100, Math.max(0, params.discountPercent))) / 100,
  );
  const discountMinor = Math.min(
    subtotalMinor,
    percentDiscount + Math.max(0, params.discountFixedMinor),
  );
  const finalAmountMinor = Math.max(0, subtotalMinor - discountMinor);

  return {
    billingModel: params.billingModel,
    unitRateMinor: params.unitRateMinor,
    billableSessionsCount,
    billableHours,
    excusedWaivedCount,
    makeupSessionsCount,
    subtotalMinor,
    discountPercent: params.discountPercent,
    discountMinor,
    adjustmentMinor: 0,
    finalAmountMinor,
    includedLessonIds,
    notes: params.notes,
  };
}

export function buildVietQrPayload(params: {
  bankAccount: {
    bankBin: string;
    bankShortName: string;
    accountNumber: string;
    accountHolderName: string;
  } | null;
  chargeCode: string;
  outstandingBalanceMinor: number;
  currencyCode: TuitionCurrencyCode;
}): VietQrPayloadDTO | null {
  if (
    !params.bankAccount ||
    params.outstandingBalanceMinor <= 0 ||
    params.currencyCode !== 'VND'
  ) {
    return null;
  }

  const transferContent = `TPE ${params.chargeCode}`;
  const amount = params.outstandingBalanceMinor;
  const qrImageUrl = `https://img.vietqr.io/image/${params.bankAccount.bankBin}-${params.bankAccount.accountNumber}-compact2.png?amount=${amount}&addInfo=${encodeURIComponent(transferContent)}&accountName=${encodeURIComponent(params.bankAccount.accountHolderName)}`;

  return {
    bankBin: params.bankAccount.bankBin,
    bankShortName: params.bankAccount.bankShortName,
    accountNumber: params.bankAccount.accountNumber,
    accountHolderName: params.bankAccount.accountHolderName,
    amountMinor: amount,
    transferContent,
    qrImageUrl,
  };
}

export function generateChargeCode(now: Date = new Date()): string {
  const ym = `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `CHG-${ym}-${suffix}`;
}

export function generateReceiptNumber(now: Date = new Date()): string {
  const ym = `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `RCP-${ym}-${suffix}`;
}

export function computeIdempotencyPayloadHash(payload: unknown): string {
  const canonical = JSON.stringify(payload);
  return crypto.createHash('sha256').update(canonical).digest('hex');
}
