import 'server-only';

import { prisma } from '@/lib/db/prisma';
import type { UserDTO } from '@/modules/accounts/contracts/auth-contract';
import { getTutorFinanceLessonStatsBridge } from '@/modules/lessons/public-api';
import type {
  ClassRevenueRowDTO,
  RevenuePeriodWindow,
  RevenueSeriesPointDTO,
  StudentDebtRowDTO,
  TuitionCurrencyCode,
  TutorFinanceAnalyticsBundleDTO,
} from '../contracts/tuition-contract';
import { canTuition } from '../lib/authorization';
import { round2 } from '../lib/calculations';
import { TuitionDomainError } from '../lib/errors';
import * as repo from '../repositories/tuition-repository';
import { mapChargeSummaryDTO } from './tuition-service';

const FORMULA_TRIGGER_PREFIX = /^[=+\-@\t\r]/;

export function sanitizeTuitionCsvCell(rawValue: unknown): string {
  const str = rawValue === null || rawValue === undefined ? '' : String(rawValue);
  const neutralized = FORMULA_TRIGGER_PREFIX.test(str) ? `'${str}` : str;
  const escaped = neutralized.replace(/"/g, '""');
  if (/[",\r\n]/.test(escaped)) {
    return `"${escaped}"`;
  }
  return escaped;
}

export function buildUtf8BomCsvBytes(csvBody: string): Uint8Array {
  const bom = Buffer.from([0xef, 0xbb, 0xbf]);
  const content = Buffer.from(csvBody, 'utf8');
  return new Uint8Array(Buffer.concat([bom, content]));
}

function getPeriodBucketLabel(
  charge: { billingMonth: string | null; createdAt: string },
  window: RevenuePeriodWindow,
): string {
  const created = new Date(charge.createdAt);
  if (window === 'YEAR') {
    return charge.billingMonth
      ? charge.billingMonth.slice(0, 4)
      : String(created.getUTCFullYear());
  }
  if (window === 'WEEK') {
    const startOfYear = Date.UTC(created.getUTCFullYear(), 0, 1);
    const dayOfYear = Math.floor((created.getTime() - startOfYear) / 86_400_000);
    const week = Math.max(1, Math.ceil((dayOfYear + 1) / 7));
    return `${created.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
  }
  return (
    charge.billingMonth ??
    `${created.getUTCFullYear()}-${String(created.getUTCMonth() + 1).padStart(2, '0')}`
  );
}

export async function getTutorFinanceAnalytics(
  actor: UserDTO,
  window: RevenuePeriodWindow = 'MONTH',
): Promise<TutorFinanceAnalyticsBundleDTO> {
  if (!canTuition(actor, 'TUTOR_ANALYTICS_READ')) {
    throw new TuitionDomainError('FORBIDDEN');
  }

  const [rawCharges, feePlans, lessonStats, activeEnrollments] =
    await Promise.all([
      repo.findTutorChargesSummary(actor.id),
      repo.findTutorFeePlans(actor.id),
      getTutorFinanceLessonStatsBridge({ ownerTutorId: actor.id }),
      prisma.enrollment.findMany({
        where: {
          ownerTutorId: actor.id,
          status: 'ACTIVE',
          class: { status: 'ACTIVE' },
        },
        select: {
          id: true,
          classId: true,
          class: { select: { name: true } },
        },
      }),
    ]);

  const summaries = rawCharges.map(mapChargeSummaryDTO);
  const currencyCode: TuitionCurrencyCode =
    summaries[0]?.currencyCode ?? feePlans[0]?.currencyCode ?? 'VND';

  let totalChargedMinor = 0;
  let totalCollectedMinor = 0;
  let totalOutstandingMinor = 0;
  let totalOverdueMinor = 0;
  let pendingConfirmationCount = 0;
  let openInquiriesCount = 0;

  const seriesMap = new Map<
    string,
    { chargedMinor: number; collectedMinor: number; outstandingMinor: number }
  >();
  const classAgg = new Map<
    string,
    {
      classId: string;
      className: string;
      currencyCode: TuitionCurrencyCode;
      chargedMinor: number;
      collectedMinor: number;
      outstandingMinor: number;
      overdueMinor: number;
    }
  >();
  const studentAgg = new Map<string, StudentDebtRowDTO>();

  for (let i = 0; i < summaries.length; i += 1) {
    const s = summaries[i]!;
    const raw = rawCharges[i]!;

    totalChargedMinor += s.amountDueMinor;
    totalCollectedMinor += s.confirmedPaidMinor;
    totalOutstandingMinor += s.outstandingBalanceMinor;
    if (s.status === 'OVERDUE') {
      totalOverdueMinor += s.outstandingBalanceMinor;
    }
    openInquiriesCount += s.openInquiryCount;
    pendingConfirmationCount += raw.payments.filter(
      (p) =>
        p.kind === 'PAYMENT' && p.confirmationStatus === 'PENDING_CONFIRMATION',
    ).length;

    const bucketLabel = getPeriodBucketLabel(s, window);
    const prevSeries = seriesMap.get(bucketLabel) ?? {
      chargedMinor: 0,
      collectedMinor: 0,
      outstandingMinor: 0,
    };
    seriesMap.set(bucketLabel, {
      chargedMinor: prevSeries.chargedMinor + s.amountDueMinor,
      collectedMinor: prevSeries.collectedMinor + s.confirmedPaidMinor,
      outstandingMinor: prevSeries.outstandingMinor + s.outstandingBalanceMinor,
    });

    const prevCls = classAgg.get(s.classId) ?? {
      classId: s.classId,
      className: s.className,
      currencyCode: s.currencyCode,
      chargedMinor: 0,
      collectedMinor: 0,
      outstandingMinor: 0,
      overdueMinor: 0,
    };
    classAgg.set(s.classId, {
      ...prevCls,
      chargedMinor: prevCls.chargedMinor + s.amountDueMinor,
      collectedMinor: prevCls.collectedMinor + s.confirmedPaidMinor,
      outstandingMinor: prevCls.outstandingMinor + s.outstandingBalanceMinor,
      overdueMinor:
        prevCls.overdueMinor +
        (s.status === 'OVERDUE' ? s.outstandingBalanceMinor : 0),
    });

    const prevStu = studentAgg.get(s.enrollmentId) ?? {
      enrollmentId: s.enrollmentId,
      studentProfileId: s.studentProfileId,
      studentName: s.studentName,
      classId: s.classId,
      className: s.className,
      currencyCode: s.currencyCode,
      totalChargedMinor: 0,
      totalCollectedMinor: 0,
      outstandingBalanceMinor: 0,
      overdueChargesCount: 0,
    };
    studentAgg.set(s.enrollmentId, {
      ...prevStu,
      totalChargedMinor: prevStu.totalChargedMinor + s.amountDueMinor,
      totalCollectedMinor: prevStu.totalCollectedMinor + s.confirmedPaidMinor,
      outstandingBalanceMinor:
        prevStu.outstandingBalanceMinor + s.outstandingBalanceMinor,
      overdueChargesCount:
        prevStu.overdueChargesCount + (s.status === 'OVERDUE' ? 1 : 0),
    });
  }

  // Ensure classes with taught hours but no charges yet also contribute taughtHours
  for (const enr of activeEnrollments) {
    if (!classAgg.has(enr.classId)) {
      classAgg.set(enr.classId, {
        classId: enr.classId,
        className: enr.class.name,
        currencyCode,
        chargedMinor: 0,
        collectedMinor: 0,
        outstandingMinor: 0,
        overdueMinor: 0,
      });
    }
  }

  const byClass: ClassRevenueRowDTO[] = Array.from(classAgg.values()).map(
    (c) => {
      const taughtHours = lessonStats.taughtHoursByClassId[c.classId] ?? 0;
      return {
        ...c,
        taughtHours,
        effectiveHourlyRateMinor:
          taughtHours > 0 ? Math.round(c.collectedMinor / taughtHours) : null,
      };
    },
  );

  const totalTaughtHours = round2(
    Object.values(lessonStats.taughtHoursByClassId).reduce(
      (sum, h) => sum + h,
      0,
    ),
  );
  const effectiveHourlyRevenueMinor =
    totalTaughtHours > 0
      ? Math.round(totalCollectedMinor / totalTaughtHours)
      : null;

  // 08-039: Projected next month revenue from scheduled lessons & active fee plans
  const activePlans = feePlans.filter((p) => p.isActive);
  let projectedNextMonthRevenueMinor = 0;

  for (const enr of activeEnrollments) {
    const plan =
      activePlans.find((p) => p.enrollmentId === enr.id) ??
      activePlans.find((p) => p.classId === enr.classId && p.enrollmentId === null);
    if (!plan) continue;

    const sched = lessonStats.nextMonthScheduledByClassId[enr.classId] ?? {
      sessionsCount: 0,
      scheduledHours: 0,
    };

    let gross = 0;
    switch (plan.billingModel) {
      case 'PER_SESSION':
        gross = Math.round(sched.sessionsCount * plan.unitRateMinor);
        break;
      case 'PER_HOUR':
        gross = Math.round(sched.scheduledHours * plan.unitRateMinor);
        break;
      case 'MONTHLY_FIXED':
        gross = plan.unitRateMinor;
        break;
      case 'PREPAID_PACKAGE':
        gross =
          sched.sessionsCount > 0
            ? Math.round((plan.packageSessionsCount ?? 1) * plan.unitRateMinor)
            : 0;
        break;
    }

    if (gross > 0) {
      const pctDisc = Math.round((gross * plan.discountPercent) / 100);
      const disc = Math.min(gross, pctDisc + plan.discountFixedMinor);
      projectedNextMonthRevenueMinor += Math.max(0, gross - disc);
    }
  }

  const growthSeries: RevenueSeriesPointDTO[] = Array.from(seriesMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([periodLabel, v]) => ({
      periodLabel,
      ...v,
    }));

  const byStudent = Array.from(studentAgg.values()).sort(
    (a, b) => b.outstandingBalanceMinor - a.outstandingBalanceMinor,
  );

  return {
    window,
    currencyCode,
    totalChargedMinor,
    totalCollectedMinor,
    totalOutstandingMinor,
    totalOverdueMinor,
    pendingConfirmationCount,
    openInquiriesCount,
    totalTaughtHours,
    effectiveHourlyRevenueMinor,
    projectedNextMonthRevenueMinor,
    growthSeries,
    byClass,
    byStudent,
  };
}

export async function exportTutorTuitionCsv(
  actor: UserDTO,
  filters: { classId?: string; billingMonth?: string } = {},
): Promise<{ filename: string; bytes: Uint8Array }> {
  if (!canTuition(actor, 'TUTOR_EXPORT_CSV')) {
    throw new TuitionDomainError('FORBIDDEN');
  }

  const rows = await repo.findTutorChargesSummary(actor.id, {
    classId: filters.classId,
    billingMonth: filters.billingMonth,
  });
  const summaries = rows.map(mapChargeSummaryDTO);

  const headers = [
    'Charge Code',
    'Class Name',
    'Student Name',
    'Billing Month',
    'Title',
    'Source',
    'Currency',
    'Amount Due (Minor)',
    'Confirmed Paid (Minor)',
    'Pending Confirmation (Minor)',
    'Outstanding Balance (Minor)',
    'Due Date',
    'Status',
  ];

  const dataRows = summaries.map((c) => [
    c.chargeCode,
    c.className,
    c.studentName,
    c.billingMonth ?? '',
    c.title,
    c.source,
    c.currencyCode,
    c.amountDueMinor,
    c.confirmedPaidMinor,
    c.pendingConfirmationMinor,
    c.outstandingBalanceMinor,
    c.dueDate,
    c.status,
  ]);

  const csvBody = [headers, ...dataRows]
    .map((r) => r.map((cell) => sanitizeTuitionCsvCell(cell)).join(','))
    .join('\r\n');

  const scope = filters.billingMonth ?? filters.classId ?? 'all';
  return {
    filename: `tuition-statement-${scope}.csv`,
    bytes: buildUtf8BomCsvBytes(csvBody),
  };
}
