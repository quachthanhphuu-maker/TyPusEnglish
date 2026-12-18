import 'server-only';

import { prisma } from '@/lib/db/prisma';
import type { TuitionCurrencyCode } from './contracts/tuition-contract';
import {
  computeNetLedgerAmounts,
  deriveTuitionChargeStatus,
} from './lib/calculations';

export interface ClassTuitionOverviewBridgeDTO {
  classId: string;
  currencyCode: TuitionCurrencyCode;
  totalChargedMinor: number;
  totalCollectedMinor: number;
  outstandingBalanceMinor: number;
  overdueChargesCount: number;
}

export interface OverdueTuitionReminderBridgeDTO {
  chargeId: string;
  chargeCode: string;
  ownerTutorId: string;
  classId: string;
  className: string;
  enrollmentId: string;
  studentProfileId: string;
  studentName: string;
  currencyCode: TuitionCurrencyCode;
  outstandingBalanceMinor: number;
  dueDate: string;
}

/**
 * Server-only read-only bridge for Dashboards & Notifications (Wave 3).
 * STRICT RULE: `Reports` MUST NEVER import this file (`docs/ARCHITECTURE.md` line 32).
 */
export async function getClassTuitionSummaryBridge(
  ownerTutorId: string,
  classId: string,
): Promise<ClassTuitionOverviewBridgeDTO | null> {
  const cls = await prisma.class.findUnique({
    where: { id: classId },
    select: { id: true, ownerTutorId: true },
  });
  if (!cls || cls.ownerTutorId !== ownerTutorId) {
    return null;
  }

  const charges = await prisma.tuitionCharge.findMany({
    where: { ownerTutorId, classId },
    select: {
      currencyCode: true,
      amountDueMinor: true,
      dueDate: true,
      payments: {
        select: {
          id: true,
          kind: true,
          reversesPaymentId: true,
          confirmationStatus: true,
          amountMinor: true,
        },
      },
    },
  });

  const currencyCode: TuitionCurrencyCode = charges[0]?.currencyCode ?? 'VND';
  let totalChargedMinor = 0;
  let totalCollectedMinor = 0;
  let outstandingBalanceMinor = 0;
  let overdueChargesCount = 0;

  for (const c of charges) {
    const ledger = computeNetLedgerAmounts(c.payments);
    const derived = deriveTuitionChargeStatus({
      amountDueMinor: c.amountDueMinor,
      confirmedPaidMinor: ledger.confirmedPaidMinor,
      dueDate: c.dueDate,
    });
    totalChargedMinor += c.amountDueMinor;
    totalCollectedMinor += ledger.confirmedPaidMinor;
    outstandingBalanceMinor += derived.outstandingBalanceMinor;
    if (derived.status === 'OVERDUE') {
      overdueChargesCount += 1;
    }
  }

  return {
    classId,
    currencyCode,
    totalChargedMinor,
    totalCollectedMinor,
    outstandingBalanceMinor,
    overdueChargesCount,
  };
}

export async function listOverdueTuitionChargesBridge(params: {
  ownerTutorId?: string;
}): Promise<OverdueTuitionReminderBridgeDTO[]> {
  const charges = await prisma.tuitionCharge.findMany({
    where: {
      ...(params.ownerTutorId ? { ownerTutorId: params.ownerTutorId } : {}),
    },
    select: {
      id: true,
      chargeCode: true,
      ownerTutorId: true,
      classId: true,
      enrollmentId: true,
      studentProfileId: true,
      currencyCode: true,
      amountDueMinor: true,
      dueDate: true,
      class: { select: { name: true } },
      studentProfile: { select: { fullName: true } },
      payments: {
        select: {
          id: true,
          kind: true,
          reversesPaymentId: true,
          confirmationStatus: true,
          amountMinor: true,
        },
      },
    },
  });

  const overdue: OverdueTuitionReminderBridgeDTO[] = [];
  for (const c of charges) {
    const ledger = computeNetLedgerAmounts(c.payments);
    const derived = deriveTuitionChargeStatus({
      amountDueMinor: c.amountDueMinor,
      confirmedPaidMinor: ledger.confirmedPaidMinor,
      dueDate: c.dueDate,
    });
    if (derived.status === 'OVERDUE') {
      overdue.push({
        chargeId: c.id,
        chargeCode: c.chargeCode,
        ownerTutorId: c.ownerTutorId,
        classId: c.classId,
        className: c.class.name,
        enrollmentId: c.enrollmentId,
        studentProfileId: c.studentProfileId,
        studentName: c.studentProfile.fullName,
        currencyCode: c.currencyCode,
        outstandingBalanceMinor: derived.outstandingBalanceMinor,
        dueDate: c.dueDate,
      });
    }
  }

  return overdue;
}
