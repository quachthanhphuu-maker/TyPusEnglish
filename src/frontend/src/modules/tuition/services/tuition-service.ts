import 'server-only';

import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db/prisma';
import type { UserDTO } from '@/modules/accounts/contracts/auth-contract';
import { getLessonsBillingSummaryForMonthBridge } from '@/modules/lessons/public-api';
import { getActiveParentLinksForParentUser } from '@/modules/parents/public-api';
import type {
  AdjustTuitionChargeInput,
  ChargeCalculationBreakdownDTO,
  ConfirmParentPaymentInput,
  CreateManualChargeInput,
  CreateTuitionInquiryInput,
  FeePlanDTO,
  GenerateCompletedLessonChargesInput,
  GetMonthlyTuitionSettlementPreviewInput,
  MonthlySettlementPreviewDTO,
  MonthlySettlementSessionDateItemDTO,
  MonthlySettlementStudentPreviewDTO,
  ParentChildTuitionBundleDTO,
  RecordTutorPaymentInput,
  ResolveTuitionInquiryInput,
  ReverseTuitionPaymentInput,
  SubmitParentPaymentProofInput,
  TuitionChargeDetailDTO,
  TuitionChargeStatus,
  TuitionChargeSummaryDTO,
  TuitionInquiryDTO,
  TuitionPaymentDTO,
  TutorBankAccountDTO,
  UpsertFeePlanInput,
  UpsertTutorBankAccountInput,
} from '../contracts/tuition-contract';
import { canTuition } from '../lib/authorization';
import {
  buildVietQrPayload,
  calculateLessonChargeBreakdown,
  computeIdempotencyPayloadHash,
  computeNetLedgerAmounts,
  deriveTuitionChargeStatus,
  formatLocalDateInTimezone,
  getCurrencyExponent,
  round2,
} from '../lib/calculations';
import { TuitionDomainError } from '../lib/errors';
import * as repo from '../repositories/tuition-repository';
import {
  AdjustTuitionChargeSchema,
  assertTuitionZod,
  ConfirmParentPaymentSchema,
  CreateManualChargeSchema,
  CreateTuitionInquirySchema,
  GenerateCompletedLessonChargesSchema,
  GetMonthlyTuitionSettlementPreviewSchema,
  RecordTutorPaymentSchema,
  ResolveTuitionInquirySchema,
  ReverseTuitionPaymentSchema,
  SubmitParentPaymentProofSchema,
  UpsertFeePlanSchema,
  UpsertTutorBankAccountSchema,
} from '../validators/tuition-validators';
import { toTuitionAttachmentDTO } from './attachment-service';

function mapFeePlanDTO(
  row: Awaited<ReturnType<typeof repo.findTutorFeePlans>>[number],
): FeePlanDTO {
  return {
    id: row.id,
    classId: row.classId,
    className: row.class.name,
    enrollmentId: row.enrollmentId ?? null,
    studentProfileId: row.studentProfileId ?? null,
    studentName: row.studentProfile?.fullName ?? null,
    scope: row.scope,
    billingModel: row.billingModel,
    currencyCode: row.currencyCode,
    currencyExponent: row.currencyExponent,
    unitRateMinor: row.unitRateMinor,
    packageSessionsCount: row.packageSessionsCount ?? null,
    discountPercent: row.discountPercent,
    discountFixedMinor: row.discountFixedMinor,
    absencePolicy: row.absencePolicy,
    defaultDueDayOfMonth: row.defaultDueDayOfMonth,
    notes: row.notes ?? null,
    isActive: row.isActive,
    history: row.histories.map((h) => ({
      id: h.id,
      previousRateMinor: h.previousRateMinor ?? null,
      newRateMinor: h.newRateMinor,
      previousDiscountPercent: h.previousDiscountPercent ?? null,
      newDiscountPercent: h.newDiscountPercent,
      previousDiscountMinor: h.previousDiscountMinor ?? null,
      newDiscountMinor: h.newDiscountMinor,
      reason: h.reason ?? null,
      changedByUserId: h.changedByUserId,
      changedAt: h.changedAt.toISOString(),
    })),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapBankAccountDTO(row: {
  id: string;
  bankBin: string;
  bankShortName: string;
  accountNumber: string;
  accountHolderName: string;
  isDefault: boolean;
  createdAt: Date;
}): TutorBankAccountDTO {
  return {
    id: row.id,
    bankBin: row.bankBin,
    bankShortName: row.bankShortName,
    accountNumber: row.accountNumber,
    accountHolderName: row.accountHolderName,
    isDefault: row.isDefault,
    createdAt: row.createdAt.toISOString(),
  };
}

export function mapChargeSummaryDTO(
  row: Awaited<ReturnType<typeof repo.findTutorChargesSummary>>[number],
): TuitionChargeSummaryDTO {
  const ledger = computeNetLedgerAmounts(row.payments);
  const derived = deriveTuitionChargeStatus({
    amountDueMinor: row.amountDueMinor,
    confirmedPaidMinor: ledger.confirmedPaidMinor,
    dueDate: row.dueDate,
  });
  const openInquiryCount = row.inquiries.filter(
    (inq) => inq.status === 'OPEN',
  ).length;

  return {
    id: row.id,
    chargeCode: row.chargeCode,
    classId: row.classId,
    className: row.class.name,
    enrollmentId: row.enrollmentId,
    studentProfileId: row.studentProfileId,
    studentName: row.studentProfile.fullName,
    billingMonth: row.billingMonth ?? null,
    title: row.title,
    source: row.source,
    currencyCode: row.currencyCode,
    currencyExponent: row.currencyExponent,
    amountDueMinor: row.amountDueMinor,
    confirmedPaidMinor: ledger.confirmedPaidMinor,
    pendingConfirmationMinor: ledger.pendingConfirmationMinor,
    outstandingBalanceMinor: derived.outstandingBalanceMinor,
    dueDate: row.dueDate,
    status: derived.status,
    openInquiryCount,
    createdAt: row.createdAt.toISOString(),
  };
}

function mapInquiryDTO(row: {
  id: string;
  chargeId: string;
  enrollmentId: string;
  parentUserId: string;
  message: string;
  status: TuitionInquiryDTO['status'];
  tutorResponse: string | null;
  resolvedAt: Date | null;
  createdAt: Date;
  studentProfile: { fullName: string };
  class: { name: string };
  parentUser: { name: string | null; username: string | null };
}): TuitionInquiryDTO {
  return {
    id: row.id,
    chargeId: row.chargeId,
    enrollmentId: row.enrollmentId,
    studentName: row.studentProfile.fullName,
    className: row.class.name,
    parentUserId: row.parentUserId,
    parentName: row.parentUser.name ?? row.parentUser.username ?? 'Parent',
    message: row.message,
    status: row.status,
    tutorResponse: row.tutorResponse ?? null,
    resolvedAt: row.resolvedAt ? row.resolvedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

export function mapChargeDetailDTO(
  row: NonNullable<Awaited<ReturnType<typeof repo.findChargeDetailById>>>,
  defaultBankAccount: {
    bankBin: string;
    bankShortName: string;
    accountNumber: string;
    accountHolderName: string;
  } | null,
): TuitionChargeDetailDTO {
  const ledger = computeNetLedgerAmounts(row.payments);
  const derived = deriveTuitionChargeStatus({
    amountDueMinor: row.amountDueMinor,
    confirmedPaidMinor: ledger.confirmedPaidMinor,
    dueDate: row.dueDate,
  });
  const openInquiryCount = row.inquiries.filter(
    (inq) => inq.status === 'OPEN',
  ).length;

  const payments: TuitionPaymentDTO[] = row.payments.map((p) => ({
    id: p.id,
    receiptNumber: p.receiptNumber,
    chargeId: p.chargeId,
    kind: p.kind,
    reversesPaymentId: p.reversesPaymentId ?? null,
    isReversed:
      ledger.reversedPaymentIds.has(p.id) || Boolean(p.reversedByPayment),
    method: p.method,
    confirmationStatus: p.confirmationStatus,
    currencyCode: p.currencyCode,
    currencyExponent: p.currencyExponent,
    amountMinor: p.amountMinor,
    paidAt: p.paidAt.toISOString(),
    referenceNote: p.referenceNote ?? null,
    proofAttachment: p.proofAttachment
      ? toTuitionAttachmentDTO(p.proofAttachment)
      : null,
    enteredByUserId: p.enteredByUserId,
    enteredByRole: p.enteredByRole === 'PARENT' ? 'PARENT' : 'TUTOR',
    confirmedByUserId: p.confirmedByUserId ?? null,
    confirmedAt: p.confirmedAt ? p.confirmedAt.toISOString() : null,
    rejectionReason: p.rejectionReason ?? null,
    createdAt: p.createdAt.toISOString(),
  }));

  const vietQr = buildVietQrPayload({
    bankAccount: defaultBankAccount,
    chargeCode: row.chargeCode,
    outstandingBalanceMinor: derived.outstandingBalanceMinor,
    currencyCode: row.currencyCode,
  });

  return {
    id: row.id,
    chargeCode: row.chargeCode,
    classId: row.classId,
    className: row.class.name,
    enrollmentId: row.enrollmentId,
    studentProfileId: row.studentProfileId,
    studentName: row.studentProfile.fullName,
    billingMonth: row.billingMonth ?? null,
    title: row.title,
    source: row.source,
    currencyCode: row.currencyCode,
    currencyExponent: row.currencyExponent,
    amountDueMinor: row.amountDueMinor,
    confirmedPaidMinor: ledger.confirmedPaidMinor,
    pendingConfirmationMinor: ledger.pendingConfirmationMinor,
    outstandingBalanceMinor: derived.outstandingBalanceMinor,
    dueDate: row.dueDate,
    status: derived.status,
    openInquiryCount,
    createdAt: row.createdAt.toISOString(),
    description: row.description ?? null,
    breakdown: row.breakdown as unknown as ChargeCalculationBreakdownDTO,
    adjustments: row.adjustments.map((adj) => ({
      id: adj.id,
      previousAmountMinor: adj.previousAmountMinor,
      newAmountMinor: adj.newAmountMinor,
      deltaMinor: adj.deltaMinor,
      reason: adj.reason,
      changedByUserId: adj.changedByUserId,
      changedAt: adj.changedAt.toISOString(),
    })),
    payments,
    inquiries: row.inquiries.map(mapInquiryDTO),
    vietQr,
  };
}

export async function listTutorFeePlans(
  actor: UserDTO,
  classId?: string,
): Promise<FeePlanDTO[]> {
  if (!canTuition(actor, 'TUTOR_FEE_PLAN_LIST')) {
    throw new TuitionDomainError('FORBIDDEN');
  }

  if (classId) {
    const cls = await repo.findClassForTutor(classId);
    if (!cls) throw new TuitionDomainError('CLASS_NOT_FOUND');
    if (cls.ownerTutorId !== actor.id) {
      throw new TuitionDomainError('FORBIDDEN');
    }
  }

  const rows = await repo.findTutorFeePlans(actor.id, classId);
  return rows.map(mapFeePlanDTO);
}

export async function upsertFeePlan(
  actor: UserDTO,
  rawInput: UpsertFeePlanInput,
): Promise<FeePlanDTO> {
  const input = assertTuitionZod(UpsertFeePlanSchema, rawInput);
  const cls = await repo.findClassForTutor(input.classId);
  if (!cls) {
    throw new TuitionDomainError('CLASS_NOT_FOUND');
  }
  if (!canTuition(actor, 'TUTOR_FEE_PLAN_WRITE', { ownerTutorId: cls.ownerTutorId })) {
    throw new TuitionDomainError('FORBIDDEN');
  }

  let enrollmentId: string | null = null;
  let studentProfileId: string | null = null;
  if (input.enrollmentId) {
    const enrollment = await repo.findEnrollmentForTuition(input.enrollmentId);
    if (!enrollment || enrollment.classId !== cls.id) {
      throw new TuitionDomainError('ENROLLMENT_NOT_FOUND');
    }
    if (enrollment.ownerTutorId !== actor.id) {
      throw new TuitionDomainError('FORBIDDEN');
    }
    enrollmentId = enrollment.id;
    studentProfileId = enrollment.studentProfileId;
  }

  const currencyCode = input.currencyCode ?? 'VND';
  const currencyExponent = getCurrencyExponent(currencyCode);

  const upserted = await repo.upsertFeePlanTx({
    ownerTutorId: actor.id,
    actorUserId: actor.id,
    classId: cls.id,
    enrollmentId,
    studentProfileId,
    scope: enrollmentId ? 'STUDENT_ENROLLMENT' : 'CLASS',
    billingModel: input.billingModel,
    currencyCode,
    currencyExponent,
    unitRateMinor: input.unitRateMinor,
    packageSessionsCount:
      input.billingModel === 'PREPAID_PACKAGE'
        ? input.packageSessionsCount ?? 1
        : null,
    discountPercent: input.discountPercent ?? 0,
    discountFixedMinor: input.discountFixedMinor ?? 0,
    absencePolicy: input.absencePolicy ?? 'CHARGE_UNEXCUSED_ONLY',
    defaultDueDayOfMonth: input.defaultDueDayOfMonth ?? 10,
    notes: input.notes ?? null,
    changeReason: input.changeReason ?? null,
  });

  return mapFeePlanDTO(upserted);
}

export async function listTutorBankAccounts(
  actor: UserDTO,
): Promise<TutorBankAccountDTO[]> {
  if (!canTuition(actor, 'TUTOR_BANK_LIST')) {
    throw new TuitionDomainError('FORBIDDEN');
  }
  const rows = await repo.findTutorBankAccounts(actor.id);
  return rows.map(mapBankAccountDTO);
}

export async function upsertTutorBankAccount(
  actor: UserDTO,
  rawInput: UpsertTutorBankAccountInput,
): Promise<TutorBankAccountDTO> {
  if (!canTuition(actor, 'TUTOR_BANK_WRITE', { ownerTutorId: actor.id })) {
    throw new TuitionDomainError('FORBIDDEN');
  }
  const input = assertTuitionZod(UpsertTutorBankAccountSchema, rawInput);
  const upserted = await repo.upsertTutorBankAccountTx({
    ownerTutorId: actor.id,
    bankBin: input.bankBin,
    bankShortName: input.bankShortName,
    accountNumber: input.accountNumber,
    accountHolderName: input.accountHolderName.toUpperCase(),
    isDefault: input.isDefault ?? false,
  });
  return mapBankAccountDTO(upserted);
}

export async function deleteTutorBankAccount(
  actor: UserDTO,
  bankAccountId: string,
): Promise<{ id: string }> {
  if (!canTuition(actor, 'TUTOR_BANK_WRITE', { ownerTutorId: actor.id })) {
    throw new TuitionDomainError('FORBIDDEN');
  }
  return repo.deleteTutorBankAccountTx(actor.id, bankAccountId);
}

export async function createManualCharge(
  actor: UserDTO,
  rawInput: CreateManualChargeInput,
): Promise<TuitionChargeDetailDTO> {
  const input = assertTuitionZod(CreateManualChargeSchema, rawInput);
  const enrollment = await repo.findEnrollmentForTuition(input.enrollmentId);
  if (!enrollment) {
    throw new TuitionDomainError('ENROLLMENT_NOT_FOUND');
  }
  if (
    !canTuition(actor, 'TUTOR_CHARGE_WRITE', {
      ownerTutorId: enrollment.ownerTutorId,
    })
  ) {
    throw new TuitionDomainError('FORBIDDEN');
  }

  const currencyCode = input.currencyCode ?? 'VND';
  const currencyExponent = getCurrencyExponent(currencyCode);

  const breakdown: ChargeCalculationBreakdownDTO = {
    billingModel: 'MONTHLY_FIXED',
    unitRateMinor: input.amountDueMinor,
    billableSessionsCount: 0,
    billableHours: 0,
    excusedWaivedCount: 0,
    makeupSessionsCount: 0,
    subtotalMinor: input.amountDueMinor,
    discountPercent: 0,
    discountMinor: 0,
    adjustmentMinor: 0,
    finalAmountMinor: input.amountDueMinor,
    includedLessonIds: [],
    notes: input.description ?? null,
  };

  const [created, defaultBank] = await Promise.all([
    repo.createTuitionChargeTx({
      actorUserId: actor.id,
      ownerTutorId: actor.id,
      classId: enrollment.classId,
      enrollmentId: enrollment.id,
      studentProfileId: enrollment.studentProfileId,
      feePlanId: null,
      billingMonth: input.billingMonth ?? null,
      title: input.title,
      description: input.description ?? null,
      source: 'MANUAL',
      currencyCode,
      currencyExponent,
      amountDueMinor: input.amountDueMinor,
      dueDate: input.dueDate,
      breakdown: breakdown as unknown as Prisma.InputJsonValue,
      billedLessonIds: [],
    }),
    repo.findDefaultTutorBankAccount(actor.id),
  ]);

  return mapChargeDetailDTO(created, defaultBank);
}

export async function generateCompletedLessonCharges(
  actor: UserDTO,
  rawInput: GenerateCompletedLessonChargesInput,
): Promise<{ createdCount: number; charges: TuitionChargeSummaryDTO[] }> {
  const input = assertTuitionZod(GenerateCompletedLessonChargesSchema, rawInput);
  const cls = await repo.findClassForTutor(input.classId);
  if (!cls) {
    throw new TuitionDomainError('CLASS_NOT_FOUND');
  }
  if (!canTuition(actor, 'TUTOR_CHARGE_WRITE', { ownerTutorId: cls.ownerTutorId })) {
    throw new TuitionDomainError('FORBIDDEN');
  }

  const feePlans = await repo.findTutorFeePlans(actor.id, cls.id);
  const activePlans = feePlans.filter((p) => p.isActive);
  if (activePlans.length === 0) {
    throw new TuitionDomainError('FEE_PLAN_NOT_FOUND');
  }

  const classDefaultPlan = activePlans.find((p) => p.enrollmentId === null) ?? null;
  const overrideByEnrollment = new Map(
    activePlans
      .filter((p) => p.enrollmentId !== null)
      .map((p) => [p.enrollmentId!, p]),
  );

  const enrollmentSummaries = await getLessonsBillingSummaryForMonthBridge({
    ownerTutorId: actor.id,
    classId: cls.id,
    billingMonth: input.billingMonth,
    enrollmentIds: input.enrollmentIds,
  });

  const createdSummaries: TuitionChargeSummaryDTO[] = [];

  for (const summary of enrollmentSummaries) {
    const plan =
      overrideByEnrollment.get(summary.enrollmentId) ?? classDefaultPlan;
    if (!plan) {
      continue;
    }

    const existingCharges = await repo.findChargesForEnrollmentInMonth(
      summary.enrollmentId,
      input.billingMonth,
    );

    if (
      plan.billingModel === 'MONTHLY_FIXED' ||
      plan.billingModel === 'PREPAID_PACKAGE'
    ) {
      const alreadyBilledCycle = existingCharges.some(
        (c) =>
          c.billingMonth === input.billingMonth &&
          c.source !== 'MANUAL',
      );
      if (alreadyBilledCycle) {
        continue;
      }
    }

    const alreadyBilledLessonIds = new Set<string>();
    for (const c of existingCharges) {
      for (const lid of c.billedLessonIds) {
        alreadyBilledLessonIds.add(lid);
      }
    }

    const breakdown = calculateLessonChargeBreakdown({
      billingModel: plan.billingModel,
      unitRateMinor: plan.unitRateMinor,
      packageSessionsCount: plan.packageSessionsCount ?? null,
      discountPercent: plan.discountPercent,
      discountFixedMinor: plan.discountFixedMinor,
      absencePolicy: plan.absencePolicy,
      lessons: summary.lessons,
      alreadyBilledLessonIds,
      notes: plan.notes ?? null,
    });

    if (
      (plan.billingModel === 'PER_SESSION' || plan.billingModel === 'PER_HOUR') &&
      breakdown.includedLessonIds.length === 0
    ) {
      continue;
    }

    const source =
      plan.billingModel === 'MONTHLY_FIXED'
        ? 'MONTHLY_CYCLE'
        : plan.billingModel === 'PREPAID_PACKAGE'
          ? 'PREPAID_PACKAGE'
          : 'AUTO_COMPLETED_LESSONS';

    const title = `${summary.className} — Tuition ${input.billingMonth}`;

    const created = await repo.createTuitionChargeTx({
      actorUserId: actor.id,
      ownerTutorId: actor.id,
      classId: cls.id,
      enrollmentId: summary.enrollmentId,
      studentProfileId: summary.studentProfileId,
      feePlanId: plan.id,
      billingMonth: input.billingMonth,
      title,
      description: plan.notes ?? null,
      source,
      currencyCode: plan.currencyCode,
      currencyExponent: plan.currencyExponent,
      amountDueMinor: breakdown.finalAmountMinor,
      dueDate: input.dueDate,
      breakdown: breakdown as unknown as Prisma.InputJsonValue,
      billedLessonIds: breakdown.includedLessonIds,
    });

    createdSummaries.push(mapChargeSummaryDTO(created));
  }

  return {
    createdCount: createdSummaries.length,
    charges: createdSummaries,
  };
}

export async function getMonthlyTuitionSettlementPreview(
  actor: UserDTO,
  rawInput: GetMonthlyTuitionSettlementPreviewInput,
): Promise<MonthlySettlementPreviewDTO> {
  if (!canTuition(actor, 'TUTOR_CHARGE_LIST')) {
    throw new TuitionDomainError('FORBIDDEN');
  }

  const input = assertTuitionZod(
    GetMonthlyTuitionSettlementPreviewSchema,
    rawInput,
  );

  if (input.classId) {
    const cls = await repo.findClassForTutor(input.classId);
    if (!cls) {
      throw new TuitionDomainError('CLASS_NOT_FOUND');
    }
    if (cls.ownerTutorId !== actor.id) {
      throw new TuitionDomainError('FORBIDDEN');
    }
  }

  const [enrollments, feePlans, rawMonthCharges] = await Promise.all([
    repo.findTutorActiveEnrollmentsForSettlement(actor.id, input.classId),
    repo.findTutorFeePlans(actor.id, input.classId),
    repo.findTutorChargesSummary(actor.id, {
      classId: input.classId,
      billingMonth: input.month,
    }),
  ]);

  if (enrollments.length === 0) {
    return {
      month: input.month,
      items: [],
    };
  }

  const activePlans = feePlans.filter((p) => p.isActive);
  const classDefaultByClassId = new Map<
    string,
    (typeof activePlans)[number]
  >();
  const overrideByEnrollmentId = new Map<
    string,
    (typeof activePlans)[number]
  >();

  for (const plan of activePlans) {
    if (plan.enrollmentId) {
      overrideByEnrollmentId.set(plan.enrollmentId, plan);
    } else if (!classDefaultByClassId.has(plan.classId)) {
      classDefaultByClassId.set(plan.classId, plan);
    }
  }

  const monthChargeSummaries = rawMonthCharges.map(mapChargeSummaryDTO);
  const uniqueClassIds = Array.from(
    new Set(enrollments.map((e) => e.classId)),
  );

  const prefix = `${input.month}-`;
  const lessonsByClassId = new Map<
    string,
    Array<{
      id: string;
      status: 'COMPLETED' | 'SCHEDULED' | 'POSTPONED';
      occurrenceType: 'SINGLE' | 'RECURRING' | 'MAKEUP';
      durationHours: number;
      localDate: string;
      scheduledStartMs: number;
      attendances: Array<{
        enrollmentId: string;
        status: 'PRESENT' | 'LATE' | 'ABSENT' | 'EXCUSED';
      }>;
    }>
  >();

  await Promise.all(
    uniqueClassIds.map(async (cid) => {
      const rawLessons = await repo.findTutorNonCancelledLessonsForClass(
        actor.id,
        cid,
      );
      const monthLessons = rawLessons
        .map((lesson) => {
          const scheduledStart = new Date(lesson.scheduledStartAt);
          const localDate = formatLocalDateInTimezone(
            scheduledStart,
            lesson.timezone || 'Asia/Ho_Chi_Minh',
          );
          const start =
            lesson.status === 'COMPLETED' && lesson.actualStartedAt
              ? new Date(lesson.actualStartedAt)
              : scheduledStart;
          const end =
            lesson.status === 'COMPLETED' && lesson.actualEndedAt
              ? new Date(lesson.actualEndedAt)
              : new Date(lesson.scheduledEndAt);
          const durationHours = round2(
            Math.max(0, end.getTime() - start.getTime()) / 3_600_000,
          );
          return {
            id: lesson.id,
            status: lesson.status as 'COMPLETED' | 'SCHEDULED' | 'POSTPONED',
            occurrenceType: lesson.occurrenceType,
            durationHours,
            localDate,
            scheduledStartMs: scheduledStart.getTime(),
            attendances: lesson.attendances,
          };
        })
        .filter((l) => l.localDate.startsWith(prefix))
        .sort(
          (a, b) =>
            a.localDate.localeCompare(b.localDate) ||
            a.scheduledStartMs - b.scheduledStartMs ||
            a.id.localeCompare(b.id),
        );
      lessonsByClassId.set(cid, monthLessons);
    }),
  );

  const sortedEnrollments = [...enrollments].sort(
    (a, b) =>
      a.class.name.localeCompare(b.class.name) ||
      a.studentProfile.fullName.localeCompare(b.studentProfile.fullName),
  );

  const items: MonthlySettlementStudentPreviewDTO[] = [];

  for (const enrollment of sortedEnrollments) {
    const plan =
      overrideByEnrollmentId.get(enrollment.id) ??
      classDefaultByClassId.get(enrollment.classId);
    if (!plan) {
      continue;
    }

    const enrollmentMonthCharges = monthChargeSummaries.filter(
      (c) => c.enrollmentId === enrollment.id,
    );
    const existingCharge =
      enrollmentMonthCharges.find((c) => c.source !== 'MANUAL') ??
      enrollmentMonthCharges[0] ??
      null;

    const allChargesForEnrollment = await repo.findChargesForEnrollmentInMonth(
      enrollment.id,
      input.month,
    );
    const alreadyBilledByOtherCharges = new Set<string>();
    for (const c of allChargesForEnrollment) {
      if (existingCharge && c.id === existingCharge.id) {
        continue;
      }
      for (const lid of c.billedLessonIds) {
        alreadyBilledByOtherCharges.add(lid);
      }
    }

    const classLessons = lessonsByClassId.get(enrollment.classId) ?? [];
    const billableLessonInputs = classLessons.map((lesson) => {
      const att = lesson.attendances.find(
        (a) => a.enrollmentId === enrollment.id,
      );
      return {
        lessonId: lesson.id,
        status: lesson.status,
        occurrenceType: lesson.occurrenceType,
        durationHours: lesson.durationHours,
        attendanceStatus: att?.status ?? null,
      };
    });

    const breakdown = calculateLessonChargeBreakdown({
      billingModel: plan.billingModel,
      unitRateMinor: plan.unitRateMinor,
      packageSessionsCount: plan.packageSessionsCount ?? null,
      discountPercent: plan.discountPercent,
      discountFixedMinor: plan.discountFixedMinor,
      absencePolicy: plan.absencePolicy,
      lessons: billableLessonInputs,
      alreadyBilledLessonIds: alreadyBilledByOtherCharges,
      notes: plan.notes ?? null,
    });

    const includedLessonIds = new Set(breakdown.includedLessonIds);
    let excusedSessionsCount = 0;
    let unexcusedSessionsCount = 0;

    const sessionDates: MonthlySettlementSessionDateItemDTO[] = classLessons.map(
      (lesson) => {
        const att = lesson.attendances.find(
          (a) => a.enrollmentId === enrollment.id,
        );
        const attStatus = att?.status ?? null;

        if (lesson.status === 'COMPLETED') {
          if (attStatus === 'EXCUSED') {
            excusedSessionsCount += 1;
          } else if (attStatus === 'ABSENT') {
            unexcusedSessionsCount += 1;
          }
        }

        const displayStatus =
          lesson.status === 'COMPLETED'
            ? attStatus ?? 'COMPLETED'
            : attStatus ?? lesson.status;

        return {
          lessonId: lesson.id,
          date: lesson.localDate,
          status: displayStatus,
          billable: includedLessonIds.has(lesson.id),
        };
      },
    );

    items.push({
      enrollmentId: enrollment.id,
      studentName: enrollment.studentProfile.fullName,
      classId: enrollment.classId,
      className: enrollment.class.name,
      feePlanId: plan.id,
      billingModel: plan.billingModel,
      rateMinor: plan.unitRateMinor,
      currency: plan.currencyCode,
      billableSessionsCount: breakdown.billableSessionsCount,
      excusedSessionsCount,
      unexcusedSessionsCount,
      estimatedTotalMinor: existingCharge
        ? existingCharge.amountDueMinor
        : breakdown.finalAmountMinor,
      sessionDates,
      existingChargeId: existingCharge?.id ?? null,
      existingChargeStatus: existingCharge?.status ?? null,
    });
  }

  return {
    month: input.month,
    items,
  };
}

export async function listTutorTuitionCharges(
  actor: UserDTO,
  filters: {
    classId?: string;
    enrollmentId?: string;
    billingMonth?: string;
    status?: TuitionChargeStatus | 'ALL';
  } = {},
): Promise<TuitionChargeSummaryDTO[]> {
  if (!canTuition(actor, 'TUTOR_CHARGE_LIST')) {
    throw new TuitionDomainError('FORBIDDEN');
  }

  if (filters.classId) {
    const cls = await repo.findClassForTutor(filters.classId);
    if (!cls) throw new TuitionDomainError('CLASS_NOT_FOUND');
    if (cls.ownerTutorId !== actor.id) {
      throw new TuitionDomainError('FORBIDDEN');
    }
  }

  const rows = await repo.findTutorChargesSummary(actor.id, {
    classId: filters.classId,
    enrollmentId: filters.enrollmentId,
    billingMonth: filters.billingMonth,
  });

  const mapped = rows.map(mapChargeSummaryDTO);
  if (filters.status && filters.status !== 'ALL') {
    return mapped.filter((c) => c.status === filters.status);
  }
  return mapped;
}

export async function getTutorTuitionChargeDetail(
  actor: UserDTO,
  chargeId: string,
): Promise<TuitionChargeDetailDTO | null> {
  if (!actor || !actor.roles.includes('tutor')) {
    throw new TuitionDomainError('FORBIDDEN');
  }

  const row = await repo.findChargeDetailById(chargeId);
  if (!row) {
    return null;
  }
  if (!canTuition(actor, 'TUTOR_CHARGE_READ', { ownerTutorId: row.ownerTutorId })) {
    throw new TuitionDomainError('FORBIDDEN');
  }

  const defaultBank = await repo.findDefaultTutorBankAccount(actor.id);
  return mapChargeDetailDTO(row, defaultBank);
}

export async function adjustTuitionCharge(
  actor: UserDTO,
  chargeId: string,
  rawInput: AdjustTuitionChargeInput,
): Promise<TuitionChargeDetailDTO> {
  const existing = await repo.findChargeDetailById(chargeId);
  if (!existing) {
    throw new TuitionDomainError('CHARGE_NOT_FOUND');
  }
  if (!canTuition(actor, 'TUTOR_CHARGE_WRITE', { ownerTutorId: existing.ownerTutorId })) {
    throw new TuitionDomainError('FORBIDDEN');
  }

  const input = assertTuitionZod(AdjustTuitionChargeSchema, rawInput);
  const [updated, defaultBank] = await Promise.all([
    repo.adjustTuitionChargeTx({
      chargeId: existing.id,
      actorUserId: actor.id,
      newAmountDueMinor: input.newAmountDueMinor,
      reason: input.reason,
      dueDate: input.dueDate,
    }),
    repo.findDefaultTutorBankAccount(actor.id),
  ]);

  return mapChargeDetailDTO(updated, defaultBank);
}

export async function recordTutorPayment(
  actor: UserDTO,
  chargeId: string,
  rawInput: RecordTutorPaymentInput,
): Promise<TuitionChargeDetailDTO> {
  const existing = await repo.findChargeDetailById(chargeId);
  if (!existing) {
    throw new TuitionDomainError('CHARGE_NOT_FOUND');
  }
  if (!canTuition(actor, 'TUTOR_PAYMENT_WRITE', { ownerTutorId: existing.ownerTutorId })) {
    throw new TuitionDomainError('FORBIDDEN');
  }

  const input = assertTuitionZod(RecordTutorPaymentSchema, rawInput);
  const paidAt = input.paidAt ? new Date(input.paidAt) : new Date();
  if (Number.isNaN(paidAt.getTime())) {
    throw new TuitionDomainError('VALIDATION_ERROR', { paidAt: 'INVALID_PAID_AT' });
  }

  const requestHash = computeIdempotencyPayloadHash({
    chargeId: existing.id,
    amountMinor: input.amountMinor,
    method: input.method,
    referenceNote: input.referenceNote ?? null,
    proofAttachmentId: input.proofAttachmentId ?? null,
  });

  const [updated, defaultBank] = await Promise.all([
    repo.recordPaymentTx({
      actorUserId: actor.id,
      actorRole: 'TUTOR',
      operation: `TUTOR_RECORD_PAYMENT:${existing.id}`,
      idempotencyKey: input.idempotencyKey,
      requestHash,
      chargeId: existing.id,
      amountMinor: input.amountMinor,
      method: input.method,
      confirmationStatus: 'CONFIRMED',
      paidAt,
      referenceNote: input.referenceNote ?? null,
      proofAttachmentId: input.proofAttachmentId ?? null,
    }),
    repo.findDefaultTutorBankAccount(actor.id),
  ]);

  return mapChargeDetailDTO(updated, defaultBank);
}

export async function reverseTuitionPayment(
  actor: UserDTO,
  paymentId: string,
  rawInput: ReverseTuitionPaymentInput,
): Promise<TuitionChargeDetailDTO> {
  if (!actor || !actor.roles.includes('tutor')) {
    throw new TuitionDomainError('FORBIDDEN');
  }
  const input = assertTuitionZod(ReverseTuitionPaymentSchema, rawInput);
  const requestHash = computeIdempotencyPayloadHash({
    paymentId,
    reason: input.reason,
  });

  const [updated, defaultBank] = await Promise.all([
    repo.reverseTuitionPaymentTx({
      paymentId,
      actorUserId: actor.id,
      operation: `TUTOR_REVERSE_PAYMENT:${paymentId}`,
      idempotencyKey: input.idempotencyKey,
      requestHash,
      reason: input.reason,
    }),
    repo.findDefaultTutorBankAccount(actor.id),
  ]);

  return mapChargeDetailDTO(updated, defaultBank);
}

export async function submitParentPaymentProof(
  actor: UserDTO,
  chargeId: string,
  rawInput: SubmitParentPaymentProofInput,
): Promise<TuitionChargeDetailDTO> {
  if (!actor || !actor.roles.includes('parent')) {
    throw new TuitionDomainError('FORBIDDEN');
  }
  const input = assertTuitionZod(SubmitParentPaymentProofSchema, rawInput);

  const activeLinks = await getActiveParentLinksForParentUser(actor.id);
  const activeLink = activeLinks.find(
    (l) => l.parentLinkId === input.parentLinkId,
  );
  if (
    !activeLink ||
    !canTuition(actor, 'PARENT_PROOF_SUBMIT', { hasActiveParentLink: true })
  ) {
    throw new TuitionDomainError('FORBIDDEN');
  }

  const charge = await repo.findChargeDetailById(chargeId);
  if (!charge) {
    throw new TuitionDomainError('CHARGE_NOT_FOUND');
  }
  if (charge.enrollmentId !== activeLink.enrollmentId) {
    throw new TuitionDomainError('FORBIDDEN');
  }

  const paidAt = input.paidAt ? new Date(input.paidAt) : new Date();
  if (Number.isNaN(paidAt.getTime())) {
    throw new TuitionDomainError('VALIDATION_ERROR', { paidAt: 'INVALID_PAID_AT' });
  }

  const requestHash = computeIdempotencyPayloadHash({
    chargeId: charge.id,
    parentLinkId: activeLink.parentLinkId,
    amountMinor: input.amountMinor,
    referenceNote: input.referenceNote ?? null,
    proofAttachmentId: input.proofAttachmentId,
  });

  const [updated, defaultBank] = await Promise.all([
    repo.recordPaymentTx({
      actorUserId: actor.id,
      actorRole: 'PARENT',
      operation: `PARENT_SUBMIT_PROOF:${charge.id}`,
      idempotencyKey: input.idempotencyKey,
      requestHash,
      chargeId: charge.id,
      amountMinor: input.amountMinor,
      method: 'BANK_TRANSFER',
      confirmationStatus: 'PENDING_CONFIRMATION',
      paidAt,
      referenceNote: input.referenceNote ?? null,
      proofAttachmentId: input.proofAttachmentId,
    }),
    repo.findDefaultTutorBankAccount(charge.ownerTutorId),
  ]);

  return mapChargeDetailDTO(updated, defaultBank);
}

export async function confirmParentPayment(
  actor: UserDTO,
  paymentId: string,
  rawInput: ConfirmParentPaymentInput,
): Promise<TuitionChargeDetailDTO> {
  if (!actor || !actor.roles.includes('tutor')) {
    throw new TuitionDomainError('FORBIDDEN');
  }
  const input = assertTuitionZod(ConfirmParentPaymentSchema, rawInput);

  const [updated, defaultBank] = await Promise.all([
    repo.confirmParentPaymentTx({
      paymentId,
      actorUserId: actor.id,
      action: input.action,
      rejectionReason: input.rejectionReason ?? null,
    }),
    repo.findDefaultTutorBankAccount(actor.id),
  ]);

  return mapChargeDetailDTO(updated, defaultBank);
}

export async function createTuitionInquiry(
  actor: UserDTO,
  rawInput: CreateTuitionInquiryInput,
): Promise<TuitionInquiryDTO> {
  if (!actor || !actor.roles.includes('parent')) {
    throw new TuitionDomainError('FORBIDDEN');
  }
  const input = assertTuitionZod(CreateTuitionInquirySchema, rawInput);

  const activeLinks = await getActiveParentLinksForParentUser(actor.id);
  const activeLink = activeLinks.find(
    (l) => l.parentLinkId === input.parentLinkId,
  );
  if (
    !activeLink ||
    !canTuition(actor, 'PARENT_INQUIRY_CREATE', { hasActiveParentLink: true })
  ) {
    throw new TuitionDomainError('FORBIDDEN');
  }

  const charge = await repo.findChargeDetailById(input.chargeId);
  if (!charge) {
    throw new TuitionDomainError('CHARGE_NOT_FOUND');
  }
  if (charge.enrollmentId !== activeLink.enrollmentId) {
    throw new TuitionDomainError('FORBIDDEN');
  }

  const created = await repo.createTuitionInquiryTx({
    ownerTutorId: charge.ownerTutorId,
    classId: charge.classId,
    enrollmentId: charge.enrollmentId,
    studentProfileId: charge.studentProfileId,
    chargeId: charge.id,
    parentLinkId: activeLink.parentLinkId,
    parentUserId: actor.id,
    message: input.message,
  });

  return mapInquiryDTO(created);
}

export async function resolveTuitionInquiry(
  actor: UserDTO,
  inquiryId: string,
  rawInput: ResolveTuitionInquiryInput,
): Promise<TuitionInquiryDTO> {
  if (!actor || !actor.roles.includes('tutor')) {
    throw new TuitionDomainError('FORBIDDEN');
  }
  const input = assertTuitionZod(ResolveTuitionInquirySchema, rawInput);
  const updated = await repo.resolveTuitionInquiryTx({
    inquiryId,
    actorUserId: actor.id,
    tutorResponse: input.tutorResponse,
  });
  return mapInquiryDTO(updated);
}

export async function getParentChildTuitionBundle(
  actor: UserDTO,
  parentLinkId?: string,
): Promise<ParentChildTuitionBundleDTO | null> {
  if (!canTuition(actor, 'PARENT_TUITION_READ')) {
    throw new TuitionDomainError('FORBIDDEN');
  }

  const activeLinks = await getActiveParentLinksForParentUser(actor.id);
  if (parentLinkId) {
    const matched = activeLinks.find((l) => l.parentLinkId === parentLinkId);
    if (!matched) {
      throw new TuitionDomainError('FORBIDDEN');
    }
  }

  if (activeLinks.length === 0) {
    return null;
  }

  const selectedLink = parentLinkId
    ? activeLinks.find((l) => l.parentLinkId === parentLinkId)!
    : activeLinks[0]!;

  const [enrollment, tutorUser, defaultBank, rawCharges] = await Promise.all([
    repo.findEnrollmentForTuition(selectedLink.enrollmentId),
    prisma.user.findUnique({
      where: { id: selectedLink.ownerTutorId },
      select: { name: true, username: true },
    }),
    repo.findDefaultTutorBankAccount(selectedLink.ownerTutorId),
    repo.findChargesDetailByEnrollment(selectedLink.enrollmentId),
  ]);

  if (!enrollment || enrollment.status !== 'ACTIVE') {
    throw new TuitionDomainError('FORBIDDEN');
  }

  const charges = rawCharges.map((c) => mapChargeDetailDTO(c, defaultBank));

  let totalChargedMinor = 0;
  let totalPaidMinor = 0;
  let outstandingBalanceMinor = 0;
  let overdueChargesCount = 0;

  for (const c of charges) {
    totalChargedMinor += c.amountDueMinor;
    totalPaidMinor += c.confirmedPaidMinor;
    outstandingBalanceMinor += c.outstandingBalanceMinor;
    if (c.status === 'OVERDUE') {
      overdueChargesCount += 1;
    }
  }

  const currencyCode = charges[0]?.currencyCode ?? 'VND';

  return {
    parentLinkId: selectedLink.parentLinkId,
    enrollmentId: selectedLink.enrollmentId,
    studentProfileId: selectedLink.studentProfileId,
    studentName: selectedLink.studentName,
    classId: selectedLink.classId,
    className: enrollment.class.name,
    tutorName: tutorUser?.name ?? tutorUser?.username ?? 'Tutor',
    currencyCode,
    totalChargedMinor,
    totalPaidMinor,
    outstandingBalanceMinor,
    overdueChargesCount,
    charges,
  };
}
