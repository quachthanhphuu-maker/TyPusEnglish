import 'server-only';

import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db/prisma';
import type {
  AbsenceBillingPolicy,
  FeeBillingModel,
  FeePlanScope,
  PaymentConfirmationStatus,
  PaymentMethod,
  TuitionChargeSource,
  TuitionCurrencyCode,
} from '../contracts/tuition-contract';
import {
  computeNetLedgerAmounts,
  generateChargeCode,
  generateReceiptNumber,
} from '../lib/calculations';
import { TuitionDomainError } from '../lib/errors';
import { bindStagedProofToPaymentTx } from '../services/attachment-service';

const IDEMPOTENCY_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export const FEE_PLAN_INCLUDE = {
  class: { select: { id: true, name: true, status: true, ownerTutorId: true } },
  studentProfile: { select: { id: true, fullName: true } },
  histories: {
    orderBy: { changedAt: 'desc' as const },
  },
} as const;

export const CHARGE_SUMMARY_INCLUDE = {
  class: { select: { id: true, name: true, status: true } },
  studentProfile: { select: { id: true, fullName: true } },
  payments: {
    select: {
      id: true,
      kind: true,
      reversesPaymentId: true,
      confirmationStatus: true,
      amountMinor: true,
      paidAt: true,
    },
  },
  inquiries: {
    select: {
      id: true,
      status: true,
    },
  },
} as const;

export const CHARGE_DETAIL_INCLUDE = {
  class: { select: { id: true, name: true, status: true } },
  studentProfile: { select: { id: true, fullName: true } },
  adjustments: {
    orderBy: { changedAt: 'desc' as const },
  },
  payments: {
    orderBy: { createdAt: 'desc' as const },
    include: {
      proofAttachment: true,
      reversedByPayment: { select: { id: true, confirmationStatus: true } },
    },
  },
  inquiries: {
    orderBy: { createdAt: 'desc' as const },
    include: {
      parentUser: { select: { id: true, name: true, username: true } },
      class: { select: { id: true, name: true } },
      studentProfile: { select: { id: true, fullName: true } },
    },
  },
} as const;

export async function findClassForTutor(classId: string) {
  return prisma.class.findUnique({
    where: { id: classId },
    select: {
      id: true,
      ownerTutorId: true,
      name: true,
      status: true,
    },
  });
}

export async function findEnrollmentForTuition(enrollmentId: string) {
  return prisma.enrollment.findUnique({
    where: { id: enrollmentId },
    select: {
      id: true,
      classId: true,
      ownerTutorId: true,
      studentProfileId: true,
      status: true,
      class: { select: { id: true, name: true, status: true, ownerTutorId: true } },
      studentProfile: { select: { id: true, fullName: true } },
    },
  });
}

export async function findTutorActiveEnrollmentsForSettlement(
  ownerTutorId: string,
  classId?: string,
) {
  return prisma.enrollment.findMany({
    where: {
      ownerTutorId,
      status: 'ACTIVE',
      ...(classId ? { classId } : {}),
      class: { status: 'ACTIVE' },
    },
    select: {
      id: true,
      classId: true,
      ownerTutorId: true,
      studentProfileId: true,
      status: true,
      class: { select: { id: true, name: true, status: true, ownerTutorId: true } },
      studentProfile: { select: { id: true, fullName: true } },
    },
  });
}

export async function findTutorNonCancelledLessonsForClass(
  ownerTutorId: string,
  classId: string,
) {
  return prisma.lesson.findMany({
    where: {
      classId,
      ownerTutorId,
      status: { not: 'CANCELLED' },
    },
    select: {
      id: true,
      classId: true,
      status: true,
      occurrenceType: true,
      scheduledStartAt: true,
      scheduledEndAt: true,
      actualStartedAt: true,
      actualEndedAt: true,
      timezone: true,
      attendances: {
        select: {
          enrollmentId: true,
          status: true,
        },
      },
    },
    orderBy: { scheduledStartAt: 'asc' },
  });
}

export async function upsertFeePlanTx(params: {
  ownerTutorId: string;
  actorUserId: string;
  classId: string;
  enrollmentId: string | null;
  studentProfileId: string | null;
  scope: FeePlanScope;
  billingModel: FeeBillingModel;
  currencyCode: TuitionCurrencyCode;
  currencyExponent: number;
  unitRateMinor: number;
  packageSessionsCount: number | null;
  discountPercent: number;
  discountFixedMinor: number;
  absencePolicy: AbsenceBillingPolicy;
  defaultDueDayOfMonth: number;
  notes: string | null;
  changeReason: string | null;
}) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.feePlan.findFirst({
      where: {
        classId: params.classId,
        enrollmentId: params.enrollmentId,
      },
    });

    let planId: string;
    if (existing) {
      const updated = await tx.feePlan.update({
        where: { id: existing.id },
        data: {
          billingModel: params.billingModel,
          currencyCode: params.currencyCode,
          currencyExponent: params.currencyExponent,
          unitRateMinor: params.unitRateMinor,
          packageSessionsCount: params.packageSessionsCount,
          discountPercent: params.discountPercent,
          discountFixedMinor: params.discountFixedMinor,
          absencePolicy: params.absencePolicy,
          defaultDueDayOfMonth: params.defaultDueDayOfMonth,
          notes: params.notes,
          isActive: true,
        },
      });
      planId = updated.id;

      const rateOrDiscountChanged =
        existing.unitRateMinor !== params.unitRateMinor ||
        existing.discountPercent !== params.discountPercent ||
        existing.discountFixedMinor !== params.discountFixedMinor;

      if (rateOrDiscountChanged) {
        await tx.feePlanHistory.create({
          data: {
            feePlanId: planId,
            previousRateMinor: existing.unitRateMinor,
            newRateMinor: params.unitRateMinor,
            previousDiscountPercent: existing.discountPercent,
            newDiscountPercent: params.discountPercent,
            previousDiscountMinor: existing.discountFixedMinor,
            newDiscountMinor: params.discountFixedMinor,
            reason: params.changeReason,
            changedByUserId: params.actorUserId,
          },
        });
      }
    } else {
      const created = await tx.feePlan.create({
        data: {
          ownerTutorId: params.ownerTutorId,
          classId: params.classId,
          enrollmentId: params.enrollmentId,
          studentProfileId: params.studentProfileId,
          scope: params.scope,
          billingModel: params.billingModel,
          currencyCode: params.currencyCode,
          currencyExponent: params.currencyExponent,
          unitRateMinor: params.unitRateMinor,
          packageSessionsCount: params.packageSessionsCount,
          discountPercent: params.discountPercent,
          discountFixedMinor: params.discountFixedMinor,
          absencePolicy: params.absencePolicy,
          defaultDueDayOfMonth: params.defaultDueDayOfMonth,
          notes: params.notes,
          isActive: true,
        },
      });
      planId = created.id;

      await tx.feePlanHistory.create({
        data: {
          feePlanId: planId,
          previousRateMinor: null,
          newRateMinor: params.unitRateMinor,
          previousDiscountPercent: null,
          newDiscountPercent: params.discountPercent,
          previousDiscountMinor: null,
          newDiscountMinor: params.discountFixedMinor,
          reason: params.changeReason ?? 'Initial fee plan setup',
          changedByUserId: params.actorUserId,
        },
      });
    }

    await tx.auditEvent.create({
      data: {
        actorUserId: params.actorUserId,
        module: 'tuition',
        action: 'FEE_PLAN_UPSERTED',
        targetType: 'FeePlan',
        targetId: planId,
        metadata: {
          classId: params.classId,
          enrollmentId: params.enrollmentId,
          billingModel: params.billingModel,
          unitRateMinor: params.unitRateMinor,
        },
      },
    });

    const full = await tx.feePlan.findUnique({
      where: { id: planId },
      include: FEE_PLAN_INCLUDE,
    });
    return full!;
  });
}

export async function findTutorFeePlans(ownerTutorId: string, classId?: string) {
  return prisma.feePlan.findMany({
    where: {
      ownerTutorId,
      ...(classId ? { classId } : {}),
    },
    include: FEE_PLAN_INCLUDE,
    orderBy: [{ scope: 'asc' }, { updatedAt: 'desc' }],
  });
}

export async function findTutorBankAccounts(ownerTutorId: string) {
  return prisma.tutorBankAccount.findMany({
    where: { ownerTutorId },
    orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
  });
}

export async function findDefaultTutorBankAccount(ownerTutorId: string) {
  const accounts = await findTutorBankAccounts(ownerTutorId);
  return accounts.find((a) => a.isDefault) ?? accounts[0] ?? null;
}

export async function upsertTutorBankAccountTx(params: {
  ownerTutorId: string;
  bankBin: string;
  bankShortName: string;
  accountNumber: string;
  accountHolderName: string;
  isDefault: boolean;
}) {
  return prisma.$transaction(async (tx) => {
    const existingCount = await tx.tutorBankAccount.count({
      where: { ownerTutorId: params.ownerTutorId },
    });
    const effectiveDefault = params.isDefault || existingCount === 0;

    if (effectiveDefault) {
      await tx.tutorBankAccount.updateMany({
        where: { ownerTutorId: params.ownerTutorId, isDefault: true },
        data: { isDefault: false },
      });
    }

    const account = await tx.tutorBankAccount.upsert({
      where: {
        ownerTutorId_bankBin_accountNumber: {
          ownerTutorId: params.ownerTutorId,
          bankBin: params.bankBin,
          accountNumber: params.accountNumber,
        },
      },
      create: {
        ownerTutorId: params.ownerTutorId,
        bankBin: params.bankBin,
        bankShortName: params.bankShortName,
        accountNumber: params.accountNumber,
        accountHolderName: params.accountHolderName,
        isDefault: effectiveDefault,
      },
      update: {
        bankShortName: params.bankShortName,
        accountHolderName: params.accountHolderName,
        isDefault: effectiveDefault,
      },
    });

    await tx.auditEvent.create({
      data: {
        actorUserId: params.ownerTutorId,
        module: 'tuition',
        action: 'BANK_ACCOUNT_UPSERTED',
        targetType: 'TutorBankAccount',
        targetId: account.id,
        metadata: {
          bankBin: params.bankBin,
          isDefault: effectiveDefault,
        },
      },
    });

    return account;
  });
}

export async function deleteTutorBankAccountTx(
  ownerTutorId: string,
  bankAccountId: string,
) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.tutorBankAccount.findUnique({
      where: { id: bankAccountId },
    });
    if (!existing) {
      throw new TuitionDomainError('BANK_ACCOUNT_NOT_FOUND');
    }
    if (existing.ownerTutorId !== ownerTutorId) {
      throw new TuitionDomainError('FORBIDDEN');
    }

    await tx.tutorBankAccount.delete({
      where: { id: bankAccountId },
    });

    if (existing.isDefault) {
      const next = await tx.tutorBankAccount.findFirst({
        where: { ownerTutorId },
        orderBy: { createdAt: 'desc' },
      });
      if (next) {
        await tx.tutorBankAccount.update({
          where: { id: next.id },
          data: { isDefault: true },
        });
      }
    }

    return { id: existing.id };
  });
}

export async function findChargesForEnrollmentInMonth(
  enrollmentId: string,
  billingMonth: string,
) {
  return prisma.tuitionCharge.findMany({
    where: {
      enrollmentId,
      OR: [{ billingMonth }, { billedLessonIds: { isEmpty: false } }],
    },
    select: {
      id: true,
      billingMonth: true,
      source: true,
      billedLessonIds: true,
    },
  });
}

export async function createTuitionChargeTx(params: {
  actorUserId: string;
  ownerTutorId: string;
  classId: string;
  enrollmentId: string;
  studentProfileId: string;
  feePlanId: string | null;
  billingMonth: string | null;
  title: string;
  description: string | null;
  source: TuitionChargeSource;
  currencyCode: TuitionCurrencyCode;
  currencyExponent: number;
  amountDueMinor: number;
  dueDate: string;
  breakdown: Prisma.InputJsonValue;
  billedLessonIds: string[];
}) {
  const chargeCode = generateChargeCode();
  return prisma.$transaction(async (tx) => {
    const created = await tx.tuitionCharge.create({
      data: {
        chargeCode,
        ownerTutorId: params.ownerTutorId,
        classId: params.classId,
        enrollmentId: params.enrollmentId,
        studentProfileId: params.studentProfileId,
        feePlanId: params.feePlanId,
        billingMonth: params.billingMonth,
        title: params.title,
        description: params.description,
        source: params.source,
        currencyCode: params.currencyCode,
        currencyExponent: params.currencyExponent,
        amountDueMinor: params.amountDueMinor,
        dueDate: params.dueDate,
        breakdown: params.breakdown,
        billedLessonIds: params.billedLessonIds,
      },
      include: CHARGE_DETAIL_INCLUDE,
    });

    await tx.auditEvent.create({
      data: {
        actorUserId: params.actorUserId,
        module: 'tuition',
        action: 'TUITION_CHARGE_CREATED',
        targetType: 'TuitionCharge',
        targetId: created.id,
        metadata: {
          chargeCode: created.chargeCode,
          enrollmentId: params.enrollmentId,
          amountDueMinor: params.amountDueMinor,
          currencyCode: params.currencyCode,
          source: params.source,
        },
      },
    });

    await tx.outboxEvent.create({
      data: {
        topic: 'TUITION_CHARGE_CREATED',
        aggregateType: 'TuitionCharge',
        aggregateId: created.id,
        payload: {
          chargeId: created.id,
          chargeCode: created.chargeCode,
          ownerTutorId: params.ownerTutorId,
          classId: params.classId,
          enrollmentId: params.enrollmentId,
          studentProfileId: params.studentProfileId,
          title: params.title,
          amountDueMinor: params.amountDueMinor,
          currencyCode: params.currencyCode,
          dueDate: params.dueDate,
        },
      },
    });

    return created;
  });
}

export async function findTutorChargesSummary(
  ownerTutorId: string,
  filters: {
    classId?: string;
    enrollmentId?: string;
    billingMonth?: string;
  } = {},
) {
  return prisma.tuitionCharge.findMany({
    where: {
      ownerTutorId,
      ...(filters.classId ? { classId: filters.classId } : {}),
      ...(filters.enrollmentId ? { enrollmentId: filters.enrollmentId } : {}),
      ...(filters.billingMonth ? { billingMonth: filters.billingMonth } : {}),
    },
    include: CHARGE_SUMMARY_INCLUDE,
    orderBy: [{ dueDate: 'desc' }, { createdAt: 'desc' }],
  });
}

export async function findChargeDetailById(chargeId: string) {
  return prisma.tuitionCharge.findUnique({
    where: { id: chargeId },
    include: CHARGE_DETAIL_INCLUDE,
  });
}

export async function findChargesDetailByEnrollment(enrollmentId: string) {
  return prisma.tuitionCharge.findMany({
    where: { enrollmentId },
    include: CHARGE_DETAIL_INCLUDE,
    orderBy: [{ dueDate: 'desc' }, { createdAt: 'desc' }],
  });
}

export async function adjustTuitionChargeTx(params: {
  chargeId: string;
  actorUserId: string;
  newAmountDueMinor: number;
  reason: string;
  dueDate?: string;
}) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.tuitionCharge.findUnique({
      where: { id: params.chargeId },
      include: CHARGE_DETAIL_INCLUDE,
    });
    if (!existing) {
      throw new TuitionDomainError('CHARGE_NOT_FOUND');
    }

    const ledger = computeNetLedgerAmounts(existing.payments);
    if (params.newAmountDueMinor < ledger.confirmedPaidMinor) {
      throw new TuitionDomainError('OVERPAYMENT_NOT_ALLOWED', {
        newAmountDueMinor: 'BELOW_ALREADY_CONFIRMED_PAID_AMOUNT',
      });
    }

    const deltaMinor = params.newAmountDueMinor - existing.amountDueMinor;
    const prevBreakdown = (existing.breakdown ?? {}) as Record<string, unknown>;
    const prevAdjustment =
      typeof prevBreakdown.adjustmentMinor === 'number'
        ? prevBreakdown.adjustmentMinor
        : 0;
    const updatedBreakdown = {
      ...prevBreakdown,
      adjustmentMinor: prevAdjustment + deltaMinor,
      finalAmountMinor: params.newAmountDueMinor,
    };

    await tx.tuitionCharge.update({
      where: { id: existing.id },
      data: {
        amountDueMinor: params.newAmountDueMinor,
        ...(params.dueDate ? { dueDate: params.dueDate } : {}),
        breakdown: updatedBreakdown as Prisma.InputJsonValue,
      },
    });

    await tx.tuitionChargeAdjustment.create({
      data: {
        chargeId: existing.id,
        previousAmountMinor: existing.amountDueMinor,
        newAmountMinor: params.newAmountDueMinor,
        deltaMinor,
        reason: params.reason,
        changedByUserId: params.actorUserId,
      },
    });

    await tx.auditEvent.create({
      data: {
        actorUserId: params.actorUserId,
        module: 'tuition',
        action: 'TUITION_CHARGE_ADJUSTED',
        targetType: 'TuitionCharge',
        targetId: existing.id,
        metadata: {
          previousAmountMinor: existing.amountDueMinor,
          newAmountMinor: params.newAmountDueMinor,
          deltaMinor,
          reason: params.reason,
        },
      },
    });

    const refreshed = await tx.tuitionCharge.findUnique({
      where: { id: existing.id },
      include: CHARGE_DETAIL_INCLUDE,
    });
    return refreshed!;
  });
}

export async function findIdempotencyRecord(
  actorUserId: string,
  operation: string,
  idempotencyKey: string,
) {
  return prisma.idempotencyRecord.findUnique({
    where: {
      actorUserId_operation_idempotencyKey: {
        actorUserId,
        operation,
        idempotencyKey,
      },
    },
  });
}

export async function recordPaymentTx(params: {
  actorUserId: string;
  actorRole: 'TUTOR' | 'PARENT';
  operation: string;
  idempotencyKey: string;
  requestHash: string;
  chargeId: string;
  amountMinor: number;
  method: PaymentMethod;
  confirmationStatus: PaymentConfirmationStatus;
  paidAt: Date;
  referenceNote: string | null;
  proofAttachmentId: string | null;
}) {
  const now = new Date();
  const receiptNumber = generateReceiptNumber(now);

  return prisma.$transaction(async (tx) => {
    const idem = await tx.idempotencyRecord.findUnique({
      where: {
        actorUserId_operation_idempotencyKey: {
          actorUserId: params.actorUserId,
          operation: params.operation,
          idempotencyKey: params.idempotencyKey,
        },
      },
    });

    if (idem) {
      if (idem.requestHash !== params.requestHash) {
        throw new TuitionDomainError('IDEMPOTENCY_KEY_REUSED_DIFFERENT_PAYLOAD');
      }
      const replayCharge = await tx.tuitionCharge.findUnique({
        where: { id: params.chargeId },
        include: CHARGE_DETAIL_INCLUDE,
      });
      if (!replayCharge) {
        throw new TuitionDomainError('CHARGE_NOT_FOUND');
      }
      return replayCharge;
    }

    const charge = await tx.tuitionCharge.findUnique({
      where: { id: params.chargeId },
      include: CHARGE_DETAIL_INCLUDE,
    });
    if (!charge) {
      throw new TuitionDomainError('CHARGE_NOT_FOUND');
    }

    const ledger = computeNetLedgerAmounts(charge.payments);
    const outstanding = Math.max(
      0,
      charge.amountDueMinor - ledger.confirmedPaidMinor,
    );
    if (params.amountMinor > outstanding) {
      throw new TuitionDomainError('OVERPAYMENT_NOT_ALLOWED');
    }

    const createdPayment = await tx.tuitionPayment.create({
      data: {
        receiptNumber,
        ownerTutorId: charge.ownerTutorId,
        chargeId: charge.id,
        enrollmentId: charge.enrollmentId,
        kind: 'PAYMENT',
        reversesPaymentId: null,
        method: params.method,
        confirmationStatus: params.confirmationStatus,
        currencyCode: charge.currencyCode,
        currencyExponent: charge.currencyExponent,
        amountMinor: params.amountMinor,
        paidAt: params.paidAt,
        referenceNote: params.referenceNote,
        enteredByUserId: params.actorUserId,
        enteredByRole: params.actorRole,
        confirmedByUserId:
          params.confirmationStatus === 'CONFIRMED' ? params.actorUserId : null,
        confirmedAt: params.confirmationStatus === 'CONFIRMED' ? now : null,
      },
    });

    if (params.proofAttachmentId) {
      await bindStagedProofToPaymentTx(tx, {
        stagingOrAttachmentId: params.proofAttachmentId,
        uploadedByUserId: params.actorUserId,
        tuitionPaymentId: createdPayment.id,
      });
    }

    await tx.idempotencyRecord.create({
      data: {
        actorUserId: params.actorUserId,
        operation: params.operation,
        idempotencyKey: params.idempotencyKey,
        requestHash: params.requestHash,
        resultRef: createdPayment.id,
        expiresAt: new Date(now.getTime() + IDEMPOTENCY_TTL_MS),
      },
    });

    await tx.auditEvent.create({
      data: {
        actorUserId: params.actorUserId,
        module: 'tuition',
        action:
          params.actorRole === 'PARENT'
            ? 'PARENT_PAYMENT_PROOF_SUBMITTED'
            : 'TUTOR_PAYMENT_RECORDED',
        targetType: 'TuitionPayment',
        targetId: createdPayment.id,
        metadata: {
          chargeId: charge.id,
          receiptNumber,
          amountMinor: params.amountMinor,
          confirmationStatus: params.confirmationStatus,
        },
      },
    });

    const refreshed = await tx.tuitionCharge.findUnique({
      where: { id: charge.id },
      include: CHARGE_DETAIL_INCLUDE,
    });
    return refreshed!;
  });
}

export async function confirmParentPaymentTx(params: {
  paymentId: string;
  actorUserId: string;
  action: 'CONFIRM' | 'REJECT';
  rejectionReason: string | null;
}) {
  const now = new Date();
  return prisma.$transaction(async (tx) => {
    const payment = await tx.tuitionPayment.findUnique({
      where: { id: params.paymentId },
    });
    if (!payment) {
      throw new TuitionDomainError('PAYMENT_NOT_FOUND');
    }
    if (payment.ownerTutorId !== params.actorUserId) {
      throw new TuitionDomainError('FORBIDDEN');
    }
    if (
      payment.kind !== 'PAYMENT' ||
      payment.confirmationStatus !== 'PENDING_CONFIRMATION'
    ) {
      throw new TuitionDomainError('VALIDATION_ERROR', {
        paymentId: 'PAYMENT_NOT_PENDING_CONFIRMATION',
      });
    }

    const charge = await tx.tuitionCharge.findUnique({
      where: { id: payment.chargeId },
      include: CHARGE_DETAIL_INCLUDE,
    });
    if (!charge) {
      throw new TuitionDomainError('CHARGE_NOT_FOUND');
    }

    if (params.action === 'CONFIRM') {
      const ledger = computeNetLedgerAmounts(charge.payments);
      const outstanding = Math.max(
        0,
        charge.amountDueMinor - ledger.confirmedPaidMinor,
      );
      if (payment.amountMinor > outstanding) {
        throw new TuitionDomainError('OVERPAYMENT_NOT_ALLOWED');
      }

      await tx.tuitionPayment.update({
        where: { id: payment.id },
        data: {
          confirmationStatus: 'CONFIRMED',
          confirmedByUserId: params.actorUserId,
          confirmedAt: now,
          rejectionReason: null,
        },
      });
    } else {
      await tx.tuitionPayment.update({
        where: { id: payment.id },
        data: {
          confirmationStatus: 'REJECTED',
          confirmedByUserId: params.actorUserId,
          confirmedAt: now,
          rejectionReason: params.rejectionReason,
        },
      });
    }

    await tx.auditEvent.create({
      data: {
        actorUserId: params.actorUserId,
        module: 'tuition',
        action:
          params.action === 'CONFIRM'
            ? 'PARENT_PAYMENT_CONFIRMED'
            : 'PARENT_PAYMENT_REJECTED',
        targetType: 'TuitionPayment',
        targetId: payment.id,
        metadata: {
          chargeId: charge.id,
          action: params.action,
        },
      },
    });

    const refreshed = await tx.tuitionCharge.findUnique({
      where: { id: charge.id },
      include: CHARGE_DETAIL_INCLUDE,
    });
    return refreshed!;
  });
}

export async function reverseTuitionPaymentTx(params: {
  paymentId: string;
  actorUserId: string;
  operation: string;
  idempotencyKey: string;
  requestHash: string;
  reason: string;
}) {
  const now = new Date();
  const receiptNumber = generateReceiptNumber(now);

  return prisma.$transaction(async (tx) => {
    const idem = await tx.idempotencyRecord.findUnique({
      where: {
        actorUserId_operation_idempotencyKey: {
          actorUserId: params.actorUserId,
          operation: params.operation,
          idempotencyKey: params.idempotencyKey,
        },
      },
    });

    if (idem) {
      if (idem.requestHash !== params.requestHash) {
        throw new TuitionDomainError('IDEMPOTENCY_KEY_REUSED_DIFFERENT_PAYLOAD');
      }
      const existingReversal = await tx.tuitionPayment.findUnique({
        where: { id: idem.resultRef },
      });
      if (!existingReversal) {
        throw new TuitionDomainError('PAYMENT_NOT_FOUND');
      }
      const replayCharge = await tx.tuitionCharge.findUnique({
        where: { id: existingReversal.chargeId },
        include: CHARGE_DETAIL_INCLUDE,
      });
      return replayCharge!;
    }

    const targetPayment = await tx.tuitionPayment.findUnique({
      where: { id: params.paymentId },
      include: {
        reversedByPayment: { select: { id: true } },
      },
    });

    if (!targetPayment) {
      throw new TuitionDomainError('PAYMENT_NOT_FOUND');
    }
    if (targetPayment.ownerTutorId !== params.actorUserId) {
      throw new TuitionDomainError('FORBIDDEN');
    }
    if (targetPayment.kind !== 'PAYMENT') {
      throw new TuitionDomainError('MISMATCHED_REVERSAL');
    }
    if (targetPayment.reversedByPayment) {
      throw new TuitionDomainError('DUPLICATE_REVERSAL');
    }
    if (targetPayment.confirmationStatus !== 'CONFIRMED') {
      throw new TuitionDomainError('PAYMENT_NOT_CONFIRMED');
    }

    const reversal = await tx.tuitionPayment.create({
      data: {
        receiptNumber,
        ownerTutorId: targetPayment.ownerTutorId,
        chargeId: targetPayment.chargeId,
        enrollmentId: targetPayment.enrollmentId,
        kind: 'REVERSAL',
        reversesPaymentId: targetPayment.id,
        method: targetPayment.method,
        confirmationStatus: 'CONFIRMED',
        currencyCode: targetPayment.currencyCode,
        currencyExponent: targetPayment.currencyExponent,
        amountMinor: targetPayment.amountMinor,
        paidAt: now,
        referenceNote: params.reason,
        enteredByUserId: params.actorUserId,
        enteredByRole: 'TUTOR',
        confirmedByUserId: params.actorUserId,
        confirmedAt: now,
      },
    });

    await tx.idempotencyRecord.create({
      data: {
        actorUserId: params.actorUserId,
        operation: params.operation,
        idempotencyKey: params.idempotencyKey,
        requestHash: params.requestHash,
        resultRef: reversal.id,
        expiresAt: new Date(now.getTime() + IDEMPOTENCY_TTL_MS),
      },
    });

    await tx.auditEvent.create({
      data: {
        actorUserId: params.actorUserId,
        module: 'tuition',
        action: 'TUITION_PAYMENT_REVERSED',
        targetType: 'TuitionPayment',
        targetId: reversal.id,
        metadata: {
          reversesPaymentId: targetPayment.id,
          chargeId: targetPayment.chargeId,
          amountMinor: targetPayment.amountMinor,
          reason: params.reason,
        },
      },
    });

    const refreshed = await tx.tuitionCharge.findUnique({
      where: { id: targetPayment.chargeId },
      include: CHARGE_DETAIL_INCLUDE,
    });
    return refreshed!;
  });
}

export async function createTuitionInquiryTx(params: {
  ownerTutorId: string;
  classId: string;
  enrollmentId: string;
  studentProfileId: string;
  chargeId: string;
  parentLinkId: string;
  parentUserId: string;
  message: string;
}) {
  return prisma.$transaction(async (tx) => {
    const created = await tx.tuitionInquiry.create({
      data: {
        ...params,
        status: 'OPEN',
      },
      include: {
        parentUser: { select: { id: true, name: true, username: true } },
        class: { select: { id: true, name: true } },
        studentProfile: { select: { id: true, fullName: true } },
      },
    });

    await tx.auditEvent.create({
      data: {
        actorUserId: params.parentUserId,
        module: 'tuition',
        action: 'TUITION_INQUIRY_CREATED',
        targetType: 'TuitionInquiry',
        targetId: created.id,
        metadata: {
          chargeId: params.chargeId,
          enrollmentId: params.enrollmentId,
        },
      },
    });

    return created;
  });
}

export async function resolveTuitionInquiryTx(params: {
  inquiryId: string;
  actorUserId: string;
  tutorResponse: string;
}) {
  const now = new Date();
  return prisma.$transaction(async (tx) => {
    const existing = await tx.tuitionInquiry.findUnique({
      where: { id: params.inquiryId },
    });
    if (!existing) {
      throw new TuitionDomainError('INQUIRY_NOT_FOUND');
    }
    if (existing.ownerTutorId !== params.actorUserId) {
      throw new TuitionDomainError('FORBIDDEN');
    }

    const updated = await tx.tuitionInquiry.update({
      where: { id: existing.id },
      data: {
        status: 'RESOLVED',
        tutorResponse: params.tutorResponse,
        resolvedById: params.actorUserId,
        resolvedAt: now,
      },
      include: {
        parentUser: { select: { id: true, name: true, username: true } },
        class: { select: { id: true, name: true } },
        studentProfile: { select: { id: true, fullName: true } },
      },
    });

    await tx.auditEvent.create({
      data: {
        actorUserId: params.actorUserId,
        module: 'tuition',
        action: 'TUITION_INQUIRY_RESOLVED',
        targetType: 'TuitionInquiry',
        targetId: updated.id,
        metadata: {
          chargeId: updated.chargeId,
        },
      },
    });

    return updated;
  });
}
