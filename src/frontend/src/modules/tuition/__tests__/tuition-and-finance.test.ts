import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthStatus, UserDTO } from '@/modules/accounts/contracts/auth-contract';

vi.mock('server-only', () => ({}));

const storedObjects = new Map<string, Buffer>();

vi.mock('@/modules/files/server/storage-provider', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/modules/files/server/storage-provider')>();
  return {
    ...actual,
    getPrivateStorageProvider: () => ({
      driverName: 'local-private' as const,
      putObject: async ({ objectKey, body }: any) => {
        const buf = Buffer.from(body);
        storedObjects.set(objectKey, buf);
        return { objectKey, sizeBytes: buf.byteLength };
      },
      readObject: async (objectKey: string) => {
        const found = storedObjects.get(objectKey);
        if (!found) throw new Error('OBJECT_NOT_FOUND');
        return found;
      },
      deleteObject: async (objectKey: string) => {
        storedObjects.delete(objectKey);
      },
    }),
  };
});

function createInMemoryTuitionDb() {
  let seq = 6000;
  const nextId = (prefix: string) => `${prefix}_${++seq}`;

  const users = new Map<string, any>();
  const classes = new Map<string, any>();
  const profiles = new Map<string, any>();
  const enrollments = new Map<string, any>();
  const parentLinks = new Map<string, any>();

  const lessons = new Map<string, any>();
  const attendances = new Map<string, any>();

  const tuitionUploadStagings = new Map<string, any>();
  const attachments = new Map<string, any>();
  const idempotencyRecords = new Map<string, any>();

  const feePlans = new Map<string, any>();
  const feePlanHistories = new Map<string, any>();
  const bankAccounts = new Map<string, any>();
  const charges = new Map<string, any>();
  const chargeAdjustments = new Map<string, any>();
  const payments = new Map<string, any>();
  const inquiries = new Map<string, any>();

  const auditEvents: any[] = [];
  const outboxEvents: any[] = [];

  const hydrateFeePlan = (p: any) => {
    if (!p) return null;
    return {
      ...p,
      class: classes.get(p.classId) ?? null,
      studentProfile: p.studentProfileId ? profiles.get(p.studentProfileId) ?? null : null,
      histories: Array.from(feePlanHistories.values())
        .filter((h) => h.feePlanId === p.id)
        .sort((a, b) => b.changedAt.getTime() - a.changedAt.getTime()),
    };
  };

  const hydratePayment = (pay: any) => {
    if (!pay) return null;
    const revBy =
      Array.from(payments.values()).find((x) => x.reversesPaymentId === pay.id) ?? null;
    const proof =
      Array.from(attachments.values()).find((a) => a.tuitionPaymentId === pay.id) ?? null;
    return {
      ...pay,
      proofAttachment: proof,
      reversedByPayment: revBy
        ? { id: revBy.id, confirmationStatus: revBy.confirmationStatus }
        : null,
    };
  };

  const hydrateInquiry = (inq: any) => ({
    ...inq,
    parentUser: users.get(inq.parentUserId) ?? null,
    class: classes.get(inq.classId) ?? null,
    studentProfile: profiles.get(inq.studentProfileId) ?? null,
  });

  const hydrateChargeDetail = (c: any) => {
    if (!c) return null;
    return {
      ...c,
      class: classes.get(c.classId) ?? null,
      studentProfile: profiles.get(c.studentProfileId) ?? null,
      adjustments: Array.from(chargeAdjustments.values())
        .filter((a) => a.chargeId === c.id)
        .sort((a, b) => b.changedAt.getTime() - a.changedAt.getTime()),
      payments: Array.from(payments.values())
        .filter((p) => p.chargeId === c.id)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .map(hydratePayment),
      inquiries: Array.from(inquiries.values())
        .filter((i) => i.chargeId === c.id)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .map(hydrateInquiry),
    };
  };

  const prismaMock: any = {
    $transaction: async (fn: (tx: any) => Promise<any>) => fn(prismaMock),

    user: {
      findUnique: async ({ where }: any) => users.get(where.id) ?? null,
    },

    class: {
      findUnique: async ({ where }: any) => classes.get(where.id) ?? null,
    },

    enrollment: {
      findUnique: async ({ where }: any) => {
        const e = enrollments.get(where.id);
        if (!e) return null;
        return {
          ...e,
          class: classes.get(e.classId) ?? null,
          studentProfile: profiles.get(e.studentProfileId) ?? null,
        };
      },
      findMany: async ({ where }: any) => {
        return Array.from(enrollments.values())
          .filter((e) => {
            if (where?.classId && e.classId !== where.classId) return false;
            if (where?.ownerTutorId && e.ownerTutorId !== where.ownerTutorId) return false;
            if (where?.status && e.status !== where.status) return false;
            if (where?.id?.in && !where.id.in.includes(e.id)) return false;
            const cls = classes.get(e.classId);
            if (where?.class?.status && cls?.status !== where.class.status) return false;
            return true;
          })
          .map((e) => ({
            ...e,
            class: classes.get(e.classId) ?? null,
            studentProfile: profiles.get(e.studentProfileId) ?? null,
          }));
      },
    },

    parentLink: {
      findMany: async ({ where }: any) => {
        return Array.from(parentLinks.values())
          .filter((l) => {
            if (where?.parentUserId && l.parentUserId !== where.parentUserId) return false;
            if (where?.enrollmentId && l.enrollmentId !== where.enrollmentId) return false;
            if (where?.status && l.status !== where.status) return false;
            const enr = enrollments.get(l.enrollmentId);
            const cls = classes.get(l.classId);
            if (where?.enrollment?.status && enr?.status !== where.enrollment.status) return false;
            if (where?.class?.status && cls?.status !== where.class.status) return false;
            return true;
          })
          .map((l) => ({
            ...l,
            parentUser: users.get(l.parentUserId) ?? null,
            studentProfile: profiles.get(l.studentProfileId) ?? null,
          }));
      },
      findFirst: async ({ where }: any) => {
        const found = Array.from(parentLinks.values()).find((l) => {
          if (where?.parentUserId && l.parentUserId !== where.parentUserId) return false;
          if (where?.enrollmentId && l.enrollmentId !== where.enrollmentId) return false;
          if (where?.status && l.status !== where.status) return false;
          const enr = enrollments.get(l.enrollmentId);
          const cls = classes.get(l.classId);
          if (where?.enrollment?.status && enr?.status !== where.enrollment.status) return false;
          if (where?.class?.status && cls?.status !== where.class.status) return false;
          return true;
        });
        return found
          ? {
              ...found,
              parentUser: users.get(found.parentUserId) ?? null,
              studentProfile: profiles.get(found.studentProfileId) ?? null,
            }
          : null;
      },
    },

    lesson: {
      findMany: async ({ where }: any) => {
        return Array.from(lessons.values())
          .filter((l) => {
            if (where?.classId && l.classId !== where.classId) return false;
            if (where?.ownerTutorId && l.ownerTutorId !== where.ownerTutorId) return false;
            if (where?.status?.not && l.status === where.status.not) return false;
            return true;
          })
          .map((l) => ({
            ...l,
            attendances: Array.from(attendances.values()).filter(
              (a) => a.lessonId === l.id,
            ),
          }));
      },
    },

    tuitionUploadStaging: {
      create: async ({ data }: any) => {
        const row = { id: nextId('tstage'), ...data, createdAt: new Date() };
        tuitionUploadStagings.set(row.id, row);
        return row;
      },
      findUnique: async ({ where }: any) => tuitionUploadStagings.get(where.id) ?? null,
      delete: async ({ where }: any) => {
        const row = tuitionUploadStagings.get(where.id);
        tuitionUploadStagings.delete(where.id);
        return row;
      },
    },

    attachment: {
      create: async ({ data }: any) => {
        const row = { ...data, createdAt: new Date() };
        attachments.set(row.id, row);
        return row;
      },
      findUnique: async ({ where }: any) => {
        const att = attachments.get(where.id);
        if (!att) return null;
        return {
          ...att,
          tuitionPayment: att.tuitionPaymentId
            ? payments.get(att.tuitionPaymentId) ?? null
            : null,
        };
      },
    },

    idempotencyRecord: {
      findUnique: async ({ where }: any) => {
        const comp = where.actorUserId_operation_idempotencyKey;
        return (
          idempotencyRecords.get(
            `${comp.actorUserId}::${comp.operation}::${comp.idempotencyKey}`,
          ) ?? null
        );
      },
      create: async ({ data }: any) => {
        const row = { id: nextId('idem'), ...data, createdAt: new Date() };
        idempotencyRecords.set(
          `${data.actorUserId}::${data.operation}::${data.idempotencyKey}`,
          row,
        );
        return row;
      },
    },

    feePlan: {
      findFirst: async ({ where }: any) => {
        return (
          Array.from(feePlans.values()).find(
            (p) =>
              p.classId === where.classId &&
              (p.enrollmentId ?? null) === (where.enrollmentId ?? null),
          ) ?? null
        );
      },
      findUnique: async ({ where }: any) => hydrateFeePlan(feePlans.get(where.id)),
      findMany: async ({ where }: any) => {
        return Array.from(feePlans.values())
          .filter(
            (p) =>
              (!where?.ownerTutorId || p.ownerTutorId === where.ownerTutorId) &&
              (!where?.classId || p.classId === where.classId),
          )
          .map(hydrateFeePlan);
      },
      create: async ({ data }: any) => {
        const now = new Date();
        const row = { id: nextId('fp'), ...data, createdAt: now, updatedAt: now };
        feePlans.set(row.id, row);
        return row;
      },
      update: async ({ where, data }: any) => {
        const existing = feePlans.get(where.id);
        const updated = { ...existing, ...data, updatedAt: new Date() };
        feePlans.set(where.id, updated);
        return updated;
      },
    },

    feePlanHistory: {
      create: async ({ data }: any) => {
        const row = { id: nextId('fph'), ...data, changedAt: new Date() };
        feePlanHistories.set(row.id, row);
        return row;
      },
    },

    tutorBankAccount: {
      count: async ({ where }: any) =>
        Array.from(bankAccounts.values()).filter(
          (b) => b.ownerTutorId === where.ownerTutorId,
        ).length,
      findMany: async ({ where }: any) =>
        Array.from(bankAccounts.values())
          .filter((b) => b.ownerTutorId === where.ownerTutorId)
          .sort((a, b) => Number(b.isDefault) - Number(a.isDefault)),
      findUnique: async ({ where }: any) => bankAccounts.get(where.id) ?? null,
      findFirst: async ({ where }: any) =>
        Array.from(bankAccounts.values()).find(
          (b) => b.ownerTutorId === where.ownerTutorId,
        ) ?? null,
      updateMany: async ({ where, data }: any) => {
        for (const [id, b] of Array.from(bankAccounts.entries())) {
          if (b.ownerTutorId === where.ownerTutorId) {
            bankAccounts.set(id, { ...b, ...data });
          }
        }
        return { count: 1 };
      },
      upsert: async ({ where, create, update }: any) => {
        const comp = where.ownerTutorId_bankBin_accountNumber;
        const existing = Array.from(bankAccounts.values()).find(
          (b) =>
            b.ownerTutorId === comp.ownerTutorId &&
            b.bankBin === comp.bankBin &&
            b.accountNumber === comp.accountNumber,
        );
        const now = new Date();
        if (existing) {
          const updated = { ...existing, ...update, updatedAt: now };
          bankAccounts.set(existing.id, updated);
          return updated;
        }
        const created = { id: nextId('bank'), ...create, createdAt: now, updatedAt: now };
        bankAccounts.set(created.id, created);
        return created;
      },
      update: async ({ where, data }: any) => {
        const existing = bankAccounts.get(where.id);
        const updated = { ...existing, ...data, updatedAt: new Date() };
        bankAccounts.set(where.id, updated);
        return updated;
      },
      delete: async ({ where }: any) => {
        const existing = bankAccounts.get(where.id);
        bankAccounts.delete(where.id);
        return existing;
      },
    },

    tuitionCharge: {
      create: async ({ data }: any) => {
        const now = new Date();
        const row = { id: nextId('chg'), ...data, createdAt: now, updatedAt: now };
        charges.set(row.id, row);
        return hydrateChargeDetail(row);
      },
      findUnique: async ({ where }: any) =>
        hydrateChargeDetail(charges.get(where.id)),
      findMany: async ({ where }: any) => {
        return Array.from(charges.values())
          .filter((c) => {
            if (where?.ownerTutorId && c.ownerTutorId !== where.ownerTutorId) return false;
            if (where?.classId && c.classId !== where.classId) return false;
            if (where?.enrollmentId && c.enrollmentId !== where.enrollmentId) return false;
            if (where?.billingMonth && c.billingMonth !== where.billingMonth) return false;
            if (where?.OR) {
              return where.OR.some(
                (cond: any) =>
                  (cond.billingMonth && c.billingMonth === cond.billingMonth) ||
                  (cond.billedLessonIds?.isEmpty === false &&
                    Array.isArray(c.billedLessonIds) &&
                    c.billedLessonIds.length > 0),
              );
            }
            return true;
          })
          .map(hydrateChargeDetail);
      },
      update: async ({ where, data }: any) => {
        const existing = charges.get(where.id);
        const updated = { ...existing, ...data, updatedAt: new Date() };
        charges.set(where.id, updated);
        return hydrateChargeDetail(updated);
      },
    },

    tuitionChargeAdjustment: {
      create: async ({ data }: any) => {
        const row = { id: nextId('adj'), ...data, changedAt: new Date() };
        chargeAdjustments.set(row.id, row);
        return row;
      },
    },

    tuitionPayment: {
      create: async ({ data }: any) => {
        const row = {
          id: nextId('pay'),
          rejectionReason: null,
          ...data,
          createdAt: new Date(),
        };
        payments.set(row.id, row);
        return hydratePayment(row);
      },
      findUnique: async ({ where }: any) =>
        hydratePayment(payments.get(where.id)),
      update: async ({ where, data }: any) => {
        const existing = payments.get(where.id);
        const updated = { ...existing, ...data };
        payments.set(where.id, updated);
        return hydratePayment(updated);
      },
    },

    tuitionInquiry: {
      create: async ({ data }: any) => {
        const now = new Date();
        const row = {
          id: nextId('inq'),
          tutorResponse: null,
          resolvedById: null,
          resolvedAt: null,
          ...data,
          createdAt: now,
          updatedAt: now,
        };
        inquiries.set(row.id, row);
        return hydrateInquiry(row);
      },
      findUnique: async ({ where }: any) => {
        const found = inquiries.get(where.id);
        return found ? hydrateInquiry(found) : null;
      },
      update: async ({ where, data }: any) => {
        const existing = inquiries.get(where.id);
        const updated = { ...existing, ...data, updatedAt: new Date() };
        inquiries.set(where.id, updated);
        return hydrateInquiry(updated);
      },
    },

    auditEvent: {
      create: async ({ data }: any) => {
        const row = { id: nextId('aud'), ...data, createdAt: new Date() };
        auditEvents.push(row);
        return row;
      },
    },

    outboxEvent: {
      create: async ({ data }: any) => {
        const row = {
          id: nextId('out'),
          status: 'PENDING',
          ...data,
          createdAt: new Date(),
        };
        outboxEvents.push(row);
        return row;
      },
    },
  };

  return {
    prismaMock,
    state: {
      users,
      classes,
      profiles,
      enrollments,
      parentLinks,
      lessons,
      attendances,
      charges,
      payments,
      auditEvents,
      outboxEvents,
    },
  };
}

let currentDb = createInMemoryTuitionDb();
let currentActor: UserDTO | null = null;

vi.mock('@/lib/db/prisma', () => ({
  get prisma() {
    return currentDb.prismaMock;
  },
}));

vi.mock('@/modules/accounts/auth', () => ({
  getAuthStatus: vi.fn(async (): Promise<AuthStatus> => {
    if (!currentActor) {
      return { status: 'unauthenticated' };
    }
    return {
      status: 'authenticated',
      session: {
        user: currentActor,
        expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
      },
    };
  }),
}));

import {
  adjustTuitionChargeAction,
  confirmParentPaymentAction,
  createManualChargeAction,
  createTuitionInquiryAction,
  generateCompletedLessonChargesAction,
  getMonthlyTuitionSettlementPreviewAction,
  recordTutorPaymentAction,
  resolveTuitionInquiryAction,
  reverseTuitionPaymentAction,
  submitParentPaymentProofAction,
  upsertFeePlanAction,
  upsertTutorBankAccountAction,
} from '../actions';
import {
  getMonthlyTuitionSettlementPreviewQuery,
  getParentChildTuitionBundleQuery,
  getTutorFinanceAnalyticsQuery,
  listTutorFeePlansQuery,
} from '../queries';
import { uploadTuitionProofAttachment } from '../services/attachment-service';
import { GET as downloadProofRoute } from '@/app/api/v1/tuition/attachments/[attachmentId]/download/route';
import { POST as postChargeRoute } from '@/app/api/v1/tuition/charges/route';
import { GET as exportTuitionCsvRoute } from '@/app/api/v1/tuition/export/route';
import { tutorService } from '@/services/api-client';

function makeActor(
  id: string,
  name: string,
  roles: Array<'tutor' | 'student' | 'parent'>,
): UserDTO {
  return {
    id,
    email: `${id}@example.com`,
    name,
    username: id,
    roles,
    authMethods: ['password'],
    onboardingStatus: 'COMPLETE',
    activeWorkspace: roles[0] ?? null,
  };
}

const VALID_PNG_BYTES = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);

describe('Module 08 — Tuition, Fee Plans, Append-Only Ledger, VietQR & Parent Statements', () => {
  const tutorA = makeActor('tutor_a', 'Cô Minh Anh', ['tutor']);
  const tutorB = makeActor('tutor_b', 'Thầy Bảo', ['tutor']);
  const parent1 = makeActor('par_1', 'Mẹ Hoa', ['parent']);
  const student1 = makeActor('stu_1', 'Minh An', ['student']);

  beforeEach(() => {
    currentDb = createInMemoryTuitionDb();
    currentActor = null;
    storedObjects.clear();
    vi.unstubAllEnvs();

    const { state } = currentDb;
    state.users.set(tutorA.id, tutorA);
    state.users.set(tutorB.id, tutorB);
    state.users.set(parent1.id, parent1);
    state.users.set(student1.id, student1);

    state.classes.set('cls_1', {
      id: 'cls_1',
      ownerTutorId: tutorA.id,
      name: 'IELTS Intensive',
      status: 'ACTIVE',
    });

    state.profiles.set('sp_1', {
      id: 'sp_1',
      ownerTutorId: tutorA.id,
      userId: student1.id,
      fullName: 'Bé Minh An',
    });
    state.profiles.set('sp_2', {
      id: 'sp_2',
      ownerTutorId: tutorA.id,
      userId: null,
      fullName: '=CMD("calc")',
    });

    state.enrollments.set('enr_1', {
      id: 'enr_1',
      classId: 'cls_1',
      ownerTutorId: tutorA.id,
      studentProfileId: 'sp_1',
      status: 'ACTIVE',
    });
    state.enrollments.set('enr_2', {
      id: 'enr_2',
      classId: 'cls_1',
      ownerTutorId: tutorA.id,
      studentProfileId: 'sp_2',
      status: 'ACTIVE',
    });

    state.parentLinks.set('plink_1', {
      id: 'plink_1',
      parentUserId: parent1.id,
      ownerTutorId: tutorA.id,
      classId: 'cls_1',
      enrollmentId: 'enr_1',
      studentProfileId: 'sp_1',
      relationshipLabel: 'Mother',
      status: 'ACTIVE',
    });

    // Completed lessons in 2026-11: les_1 (2h PRESENT), les_2 (2h EXCUSED), les_3 (2h ABSENT unexcused)
    const mkLesson = (id: string, day: string, status = 'COMPLETED') => {
      const start = new Date(`${day}T10:00:00.000Z`);
      const end = new Date(`${day}T12:00:00.000Z`);
      state.lessons.set(id, {
        id,
        ownerTutorId: tutorA.id,
        classId: 'cls_1',
        occurrenceType: 'SINGLE',
        status,
        scheduledStartAt: start,
        scheduledEndAt: end,
        actualStartedAt: status === 'COMPLETED' ? start : null,
        actualEndedAt: status === 'COMPLETED' ? end : null,
        timezone: 'Asia/Ho_Chi_Minh',
      });
    };
    mkLesson('les_1', '2026-11-05');
    mkLesson('les_2', '2026-11-12');
    mkLesson('les_3', '2026-11-19');

    // Next month scheduled lesson for 08-039 projection
    const now = new Date();
    const nextMonthDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 10, 10, 0, 0));
    state.lessons.set('les_next', {
      id: 'les_next',
      ownerTutorId: tutorA.id,
      classId: 'cls_1',
      occurrenceType: 'RECURRING',
      status: 'SCHEDULED',
      scheduledStartAt: nextMonthDate,
      scheduledEndAt: new Date(nextMonthDate.getTime() + 2 * 3_600_000),
      actualStartedAt: null,
      actualEndedAt: null,
      timezone: 'Asia/Ho_Chi_Minh',
    });

    // Attendance for enr_1 & enr_2
    state.attendances.set('a1', { id: 'a1', lessonId: 'les_1', enrollmentId: 'enr_1', status: 'PRESENT' });
    state.attendances.set('a2', { id: 'a2', lessonId: 'les_2', enrollmentId: 'enr_1', status: 'EXCUSED' });
    state.attendances.set('a3', { id: 'a3', lessonId: 'les_3', enrollmentId: 'enr_1', status: 'ABSENT' });

    state.attendances.set('b1', { id: 'b1', lessonId: 'les_1', enrollmentId: 'enr_2', status: 'PRESENT' });
    state.attendances.set('b2', { id: 'b2', lessonId: 'les_2', enrollmentId: 'enr_2', status: 'EXCUSED' });
    state.attendances.set('b3', { id: 'b3', lessonId: 'les_3', enrollmentId: 'enr_2', status: 'ABSENT' });
  });

  it('Scenario 1: manages Class & Student override FeePlans, FeePlanHistory, AbsenceBillingPolicy & double-billing guard', async () => {
    currentActor = tutorA;

    // Class default PER_SESSION (200,000 -> updated to 250,000, 10% discount, CHARGE_UNEXCUSED_ONLY)
    const p1 = await upsertFeePlanAction({
      classId: 'cls_1',
      billingModel: 'PER_SESSION',
      unitRateMinor: 200_000,
    });
    expect(p1.success).toBe(true);

    const p1Updated = await upsertFeePlanAction({
      classId: 'cls_1',
      billingModel: 'PER_SESSION',
      unitRateMinor: 250_000,
      discountPercent: 10,
      absencePolicy: 'CHARGE_UNEXCUSED_ONLY',
      changeReason: 'New term rate',
    });
    expect(p1Updated.success).toBe(true);
    if (!p1Updated.success) throw new Error('Expected updated class plan');
    expect(p1Updated.data.history).toHaveLength(2);
    expect(p1Updated.data.history[0]?.previousRateMinor).toBe(200_000);
    expect(p1Updated.data.history[0]?.newRateMinor).toBe(250_000);

    // Student override for enr_2: PER_HOUR (150,000/hr, WAIVE_EXCUSED_AND_MAKEUP -> charges ONLY les_1 = 2h = 300,000 - 30,000 fixed = 270,000)
    const overridePlan = await upsertFeePlanAction({
      classId: 'cls_1',
      enrollmentId: 'enr_2',
      billingModel: 'PER_HOUR',
      unitRateMinor: 150_000,
      discountFixedMinor: 30_000,
      absencePolicy: 'WAIVE_EXCUSED_AND_MAKEUP',
    });
    expect(overridePlan.success).toBe(true);
    expect(await listTutorFeePlansQuery('cls_1')).toHaveLength(2);

    // Auto-generate for 2026-11
    const gen1 = await generateCompletedLessonChargesAction({
      classId: 'cls_1',
      billingMonth: '2026-11',
      dueDate: '2026-11-28',
    });
    expect(gen1.success).toBe(true);
    if (!gen1.success) throw new Error('Expected charge generation');
    expect(gen1.data.createdCount).toBe(2);

    // enr_1 (class default): les_1 (PRESENT) + les_3 (ABSENT unexcused) = 2 sessions * 250,000 = 500,000 - 10% = 450,000; les_2 EXCUSED waived!
    const chg1 = gen1.data.charges.find((c) => c.enrollmentId === 'enr_1')!;
    expect(chg1.amountDueMinor).toBe(450_000);
    expect(chg1.status).toBe('OVERDUE'); // 2026-11-28 is past today!

    // enr_2 (student override): WAIVE_EXCUSED_AND_MAKEUP -> only attended les_1 (2h) * 150,000 = 300,000 - 30,000 = 270,000
    const chg2 = gen1.data.charges.find((c) => c.enrollmentId === 'enr_2')!;
    expect(chg2.amountDueMinor).toBe(270_000);

    // Outbox event TUITION_CHARGE_CREATED emitted
    expect(
      currentDb.state.outboxEvents.filter((e) => e.topic === 'TUITION_CHARGE_CREATED'),
    ).toHaveLength(2);

    // Running again for same month produces 0 duplicate charges!
    const gen2 = await generateCompletedLessonChargesAction({
      classId: 'cls_1',
      billingMonth: '2026-11',
      dueDate: '2026-11-28',
    });
    expect(gen2.success).toBe(true);
    if (gen2.success) {
      expect(gen2.data.createdCount).toBe(0);
    }
  });

  it('Scenario 2: enforces append-only payments, derived status, idempotency, linked reversals & adjustments', async () => {
    currentActor = tutorA;

    const futureDue = '2099-12-31';
    const created = await createManualChargeAction({
      enrollmentId: 'enr_1',
      title: 'Prepaid IELTS Package',
      amountDueMinor: 1_000_000,
      dueDate: futureDue,
    });
    expect(created.success).toBe(true);
    if (!created.success) throw new Error('Expected manual charge');
    expect(created.data.status).toBe('UNPAID');

    // Partial payment -> PARTIALLY_PAID
    const pay1 = await recordTutorPaymentAction(created.data.id, {
      idempotencyKey: 'idem_pay_001',
      amountMinor: 400_000,
      method: 'CASH',
      referenceNote: 'Installment 1',
    });
    expect(pay1.success).toBe(true);
    if (!pay1.success) throw new Error('Expected payment 1');
    expect(pay1.data.status).toBe('PARTIALLY_PAID');
    expect(pay1.data.outstandingBalanceMinor).toBe(600_000);

    // Idempotent replay with identical payload returns same state without duplicating payment
    const replaySame = await recordTutorPaymentAction(created.data.id, {
      idempotencyKey: 'idem_pay_001',
      amountMinor: 400_000,
      method: 'CASH',
      referenceNote: 'Installment 1',
    });
    expect(replaySame.success).toBe(true);
    if (replaySame.success) {
      expect(replaySame.data.payments).toHaveLength(1);
    }

    // Reusing same idempotencyKey with different payload -> IDEMPOTENCY_KEY_REUSED_DIFFERENT_PAYLOAD
    const replayMismatch = await recordTutorPaymentAction(created.data.id, {
      idempotencyKey: 'idem_pay_001',
      amountMinor: 500_000,
      method: 'CASH',
      referenceNote: 'Installment 1',
    });
    expect(replayMismatch).toMatchObject({
      success: false,
      errorCode: 'IDEMPOTENCY_KEY_REUSED_DIFFERENT_PAYLOAD',
    });

    // Overpayment rejected
    const overpay = await recordTutorPaymentAction(created.data.id, {
      idempotencyKey: 'idem_overpay',
      amountMinor: 700_000,
      method: 'BANK_TRANSFER',
    });
    expect(overpay).toMatchObject({
      success: false,
      errorCode: 'OVERPAYMENT_NOT_ALLOWED',
    });

    // Linked Reversal restores balance; duplicate reversal & reversing a reversal are rejected!
    const firstPaymentId = pay1.data.payments[0]!.id;
    const rev1 = await reverseTuitionPaymentAction(firstPaymentId, {
      idempotencyKey: 'idem_rev_001',
      reason: 'Entered wrong student',
    });
    expect(rev1.success).toBe(true);
    if (!rev1.success) throw new Error('Expected reversal');
    expect(rev1.data.confirmedPaidMinor).toBe(0);
    expect(rev1.data.outstandingBalanceMinor).toBe(1_000_000);
    expect(rev1.data.status).toBe('UNPAID');

    const dupRev = await reverseTuitionPaymentAction(firstPaymentId, {
      idempotencyKey: 'idem_rev_dup',
      reason: 'Duplicate reversal',
    });
    expect(dupRev).toMatchObject({
      success: false,
      errorCode: 'DUPLICATE_REVERSAL',
    });

    const reversalEntry = rev1.data.payments.find((p) => p.kind === 'REVERSAL')!;
    const reverseOfReversal = await reverseTuitionPaymentAction(reversalEntry.id, {
      idempotencyKey: 'idem_rev_bad',
      reason: 'Cannot reverse a reversal',
    });
    expect(reverseOfReversal).toMatchObject({
      success: false,
      errorCode: 'MISMATCHED_REVERSAL',
    });

    // Adjust charge & pay in full -> PAID
    const adjusted = await adjustTuitionChargeAction(created.data.id, {
      newAmountDueMinor: 900_000,
      reason: 'Scholarship discount 100k',
    });
    expect(adjusted.success).toBe(true);
    if (adjusted.success) {
      expect(adjusted.data.adjustments[0]?.deltaMinor).toBe(-100_000);
    }

    const fullPay = await recordTutorPaymentAction(created.data.id, {
      idempotencyKey: 'idem_pay_full',
      amountMinor: 900_000,
      method: 'BANK_TRANSFER',
    });
    expect(fullPay.success).toBe(true);
    if (fullPay.success) {
      expect(fullPay.data.status).toBe('PAID');
      expect(fullPay.data.outstandingBalanceMinor).toBe(0);
    }
  });

  it('Scenario 3: builds VietQR, verifies private proof uploads, and handles Tutor confirm/reject workflow', async () => {
    currentActor = tutorA;

    const bankRes = await upsertTutorBankAccountAction({
      bankBin: '970436',
      bankShortName: 'Vietcombank',
      accountNumber: '0123456789',
      accountHolderName: 'Nguyen Minh Anh',
      isDefault: true,
    });
    expect(bankRes.success).toBe(true);

    const chg = await createManualChargeAction({
      enrollmentId: 'enr_1',
      title: 'December Tuition',
      amountDueMinor: 800_000,
      dueDate: '2099-12-15',
    });
    if (!chg.success) throw new Error('Expected charge');
    expect(chg.data.vietQr?.qrImageUrl).toContain(
      'https://img.vietqr.io/image/970436-0123456789-compact2.png?amount=800000',
    );
    expect(chg.data.vietQr?.transferContent).toBe(`TPE ${chg.data.chargeCode}`);

    // Spoofed file signature rejected
    await expect(
      uploadTuitionProofAttachment(parent1, {
        fileBuffer: Buffer.from('NOT-A-REAL-PNG'),
        fileName: 'fake.png',
        declaredMimeType: 'image/png',
      }),
    ).rejects.toMatchObject({ code: 'FILE_SIGNATURE_MISMATCH' });

    // Valid PNG proof uploaded by Parent, submitted as PENDING_CONFIRMATION
    const stagedProof = await uploadTuitionProofAttachment(parent1, {
      fileBuffer: VALID_PNG_BYTES,
      fileName: 'receipt.png',
      declaredMimeType: 'image/png',
    });

    currentActor = parent1;
    const submitted = await submitParentPaymentProofAction(chg.data.id, {
      idempotencyKey: 'parent_proof_1',
      parentLinkId: 'plink_1',
      amountMinor: 800_000,
      proofAttachmentId: stagedProof.id,
      referenceNote: 'VCB transfer',
    });
    expect(submitted.success).toBe(true);
    if (!submitted.success) throw new Error('Expected proof submission');
    expect(submitted.data.pendingConfirmationMinor).toBe(800_000);
    expect(submitted.data.confirmedPaidMinor).toBe(0);

    const pendingPay = submitted.data.payments[0]!;
    expect(pendingPay.confirmationStatus).toBe('PENDING_CONFIRMATION');
    expect(pendingPay.proofAttachment?.id).toBe(stagedProof.id);

    // Tutor downloads private proof with nosniff & no-store
    currentActor = tutorA;
    const dlResp = await downloadProofRoute(
      new Request(
        `http://localhost/api/v1/tuition/attachments/${stagedProof.id}/download`,
      ),
      { params: { attachmentId: stagedProof.id } },
    );
    expect(dlResp.status).toBe(200);
    expect(dlResp.headers.get('x-content-type-options')).toBe('nosniff');
    expect(dlResp.headers.get('cache-control')).toBe(
      'private, no-store, max-age=0',
    );

    // Tutor confirms payment -> PAID & VietQR disappears (0 balance)
    const confirmed = await confirmParentPaymentAction(pendingPay.id, {
      action: 'CONFIRM',
    });
    expect(confirmed.success).toBe(true);
    if (confirmed.success) {
      expect(confirmed.data.status).toBe('PAID');
      expect(confirmed.data.confirmedPaidMinor).toBe(800_000);
      expect(confirmed.data.vietQr).toBeNull();
    }
  });

  it('Scenario 4: serves Parent Tuition bundle, inquiries, immediate revocation block, Tutor Finance analytics & safe UTF-8 BOM CSV', async () => {
    currentActor = tutorA;
    await upsertFeePlanAction({
      classId: 'cls_1',
      billingModel: 'PER_SESSION',
      unitRateMinor: 200_000,
    });
    const gen = await generateCompletedLessonChargesAction({
      classId: 'cls_1',
      billingMonth: '2026-11',
      dueDate: '2026-11-25',
    });
    if (!gen.success) throw new Error('Expected charges');
    const enr1Charge = gen.data.charges.find((c) => c.enrollmentId === 'enr_1')!;
    await recordTutorPaymentAction(enr1Charge.id, {
      idempotencyKey: 'pay_analytics_1',
      amountMinor: 400_000,
      method: 'CASH',
    });

    // Parent reads child-scoped tuition bundle & submits fee inquiry
    currentActor = parent1;
    const parentBundle = await getParentChildTuitionBundleQuery('plink_1');
    expect(parentBundle).not.toBeNull();
    expect(parentBundle!.charges).toHaveLength(1);
    expect(parentBundle!.charges[0]?.breakdown.excusedWaivedCount).toBe(1);

    const inq = await createTuitionInquiryAction({
      parentLinkId: 'plink_1',
      chargeId: enr1Charge.id,
      message: 'Xin cô giải thích buổi nghỉ ngày 12/11',
    });
    expect(inq.success).toBe(true);
    if (!inq.success) throw new Error('Expected inquiry');

    currentActor = tutorA;
    const resolvedInq = await resolveTuitionInquiryAction(inq.data.id, {
      tutorResponse: 'Buổi 12/11 nghỉ có phép nên đã được miễn học phí ạ.',
    });
    expect(resolvedInq.success).toBe(true);
    if (resolvedInq.success) {
      expect(resolvedInq.data.status).toBe('RESOLVED');
    }

    // Immediate revocation termination: once ParentLink is REVOKED, Parent is immediately FORBIDDEN!
    currentDb.state.parentLinks.get('plink_1').status = 'REVOKED';
    currentActor = parent1;
    await expect(getParentChildTuitionBundleQuery('plink_1')).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    const postRevokeInq = await createTuitionInquiryAction({
      parentLinkId: 'plink_1',
      chargeId: enr1Charge.id,
      message: 'Blocked after revoke',
    });
    expect(postRevokeInq).toMatchObject({ success: false, errorCode: 'FORBIDDEN' });

    // Student & cross-tutor isolation
    currentActor = student1;
    await expect(getTutorFinanceAnalyticsQuery()).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    currentActor = tutorB;
    await expect(listTutorFeePlansQuery('cls_1')).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });

    // Tutor Finance Analytics (08-034..039) & api-client getTuitionSummary
    currentActor = tutorA;
    const analytics = await getTutorFinanceAnalyticsQuery('MONTH');
    expect(analytics.totalChargedMinor).toBe(800_000);
    expect(analytics.totalCollectedMinor).toBe(400_000);
    expect(analytics.totalOutstandingMinor).toBe(400_000);
    expect(analytics.totalTaughtHours).toBe(6); // 3 completed lessons * 2h
    expect(analytics.effectiveHourlyRevenueMinor).toBe(66_667);
    expect(analytics.projectedNextMonthRevenueMinor).toBe(400_000); // 1 next-month scheduled session * 2 active students * 200k

    vi.stubEnv('NEXT_PUBLIC_USE_MOCK', 'false');
    const summary = await tutorService.getTuitionSummary('cls_1');
    expect(summary).toEqual({
      classId: 'cls_1',
      totalCharged: 800_000,
      totalPaid: 400_000,
      outstandingBalance: 400_000,
      currency: 'VND',
      overdueCount: 1,
    });

    // CSRF check on POST route
    const csrfResp = await postChargeRoute(
      new Request('http://localhost/api/v1/tuition/charges', {
        method: 'POST',
        headers: {
          host: 'localhost',
          origin: 'https://evil.example',
          'content-type': 'application/json',
        },
        body: JSON.stringify({}),
      }),
    );
    expect(csrfResp.status).toBe(403);

    // CSV export: UTF-8 BOM raw bytes + formula-injection neutralization ('=CMD("calc"))
    const csvResp = await exportTuitionCsvRoute(
      new Request('http://localhost/api/v1/tuition/export?classId=cls_1'),
    );
    expect(csvResp.status).toBe(200);
    expect(csvResp.headers.get('x-content-type-options')).toBe('nosniff');
    const rawBytes = new Uint8Array(await csvResp.arrayBuffer());
    expect(rawBytes[0]).toBe(0xef);
    expect(rawBytes[1]).toBe(0xbb);
    expect(rawBytes[2]).toBe(0xbf);
    const csvText = new TextDecoder('utf-8').decode(rawBytes.slice(3));
    expect(csvText).toContain('\'=CMD(""calc"")');
  });

  it('Scenario 5: previews monthly tuition settlement from Attendance & absenceBillingPolicy with sorted sessionDates and strict Tutor RBAC', async () => {
    const { state } = currentDb;

    // Add an earlier lesson inserted out-of-order to verify ascending sessionDates sort
    const earlyStart = new Date('2026-11-01T10:00:00.000Z');
    const earlyEnd = new Date('2026-11-01T12:00:00.000Z');
    state.lessons.set('les_0', {
      id: 'les_0',
      ownerTutorId: tutorA.id,
      classId: 'cls_1',
      occurrenceType: 'SINGLE',
      status: 'COMPLETED',
      scheduledStartAt: earlyStart,
      scheduledEndAt: earlyEnd,
      actualStartedAt: earlyStart,
      actualEndedAt: earlyEnd,
      timezone: 'Asia/Ho_Chi_Minh',
    });
    state.attendances.set('a0', {
      id: 'a0',
      lessonId: 'les_0',
      enrollmentId: 'enr_1',
      status: 'PRESENT',
    });
    state.attendances.set('b0', {
      id: 'b0',
      lessonId: 'les_0',
      enrollmentId: 'enr_2',
      status: 'EXCUSED',
    });

    // Denied: unauthenticated, student, parent
    currentActor = null;
    expect(
      await getMonthlyTuitionSettlementPreviewAction({
        month: '2026-11',
        classId: 'cls_1',
      }),
    ).toEqual({ success: false, errorCode: 'UNAUTHENTICATED' });

    currentActor = student1;
    expect(
      await getMonthlyTuitionSettlementPreviewAction({
        month: '2026-11',
        classId: 'cls_1',
      }),
    ).toEqual({ success: false, errorCode: 'FORBIDDEN' });

    currentActor = parent1;
    expect(
      await getMonthlyTuitionSettlementPreviewAction({
        month: '2026-11',
        classId: 'cls_1',
      }),
    ).toEqual({ success: false, errorCode: 'FORBIDDEN' });

    // Setup class default FeePlan (CHARGE_UNEXCUSED_ONLY, 200k) and student override on enr_2 (WAIVE_EXCUSED_AND_MAKEUP, 250k)
    currentActor = tutorA;
    const classPlan = await upsertFeePlanAction({
      classId: 'cls_1',
      billingModel: 'PER_SESSION',
      currencyCode: 'VND',
      unitRateMinor: 200_000,
      absencePolicy: 'CHARGE_UNEXCUSED_ONLY',
    });
    expect(classPlan.success).toBe(true);

    const overridePlan = await upsertFeePlanAction({
      classId: 'cls_1',
      enrollmentId: 'enr_2',
      billingModel: 'PER_SESSION',
      currencyCode: 'VND',
      unitRateMinor: 250_000,
      absencePolicy: 'WAIVE_EXCUSED_AND_MAKEUP',
    });
    expect(overridePlan.success).toBe(true);

    // Denied: cross-tutor tutorB cannot preview tutorA's class
    currentActor = tutorB;
    expect(
      await getMonthlyTuitionSettlementPreviewAction({
        month: '2026-11',
        classId: 'cls_1',
      }),
    ).toEqual({ success: false, errorCode: 'FORBIDDEN' });

    const tutorBAll = await getMonthlyTuitionSettlementPreviewQuery({
      month: '2026-11',
    });
    expect(tutorBAll.items).toHaveLength(0);

    // Allowed: owning tutorA previews 2026-11 before charge generation
    currentActor = tutorA;
    const previewRes = await getMonthlyTuitionSettlementPreviewAction({
      month: '2026-11',
      classId: 'cls_1',
    });
    expect(previewRes.success).toBe(true);
    if (!previewRes.success) throw new Error('Expected settlement preview');

    expect(previewRes.data.month).toBe('2026-11');
    expect(previewRes.data.items).toHaveLength(2);

    const enr1Item = previewRes.data.items.find((i) => i.enrollmentId === 'enr_1')!;
    expect(enr1Item.sessionDates.map((s) => s.date)).toEqual([
      '2026-11-01',
      '2026-11-05',
      '2026-11-12',
      '2026-11-19',
    ]);
    expect(enr1Item.billableSessionsCount).toBe(3); // 01 PRESENT, 05 PRESENT, 19 ABSENT unexcused
    expect(enr1Item.excusedSessionsCount).toBe(1); // 12 EXCUSED
    expect(enr1Item.unexcusedSessionsCount).toBe(1); // 19 ABSENT
    expect(enr1Item.estimatedTotalMinor).toBe(600_000);
    expect(enr1Item.sessionDates.map((s) => s.billable)).toEqual([
      true,
      true,
      false,
      true,
    ]);
    expect(enr1Item.existingChargeId).toBeNull();
    expect(enr1Item.existingChargeStatus).toBeNull();

    const enr2Item = previewRes.data.items.find((i) => i.enrollmentId === 'enr_2')!;
    expect(enr2Item.billableSessionsCount).toBe(1); // only 05 PRESENT (01 & 12 EXCUSED, 19 ABSENT waived under WAIVE_EXCUSED_AND_MAKEUP)
    expect(enr2Item.excusedSessionsCount).toBe(2);
    expect(enr2Item.unexcusedSessionsCount).toBe(1);
    expect(enr2Item.estimatedTotalMinor).toBe(250_000);

    // After generating charges, existingChargeId and existingChargeStatus are populated while keeping statement breakdown
    const generated = await generateCompletedLessonChargesAction({
      classId: 'cls_1',
      billingMonth: '2026-11',
      dueDate: '2099-12-10',
    });
    expect(generated.success).toBe(true);

    const afterPreview = await getMonthlyTuitionSettlementPreviewQuery({
      month: '2026-11',
      classId: 'cls_1',
    });
    const enr1After = afterPreview.items.find((i) => i.enrollmentId === 'enr_1')!;
    expect(enr1After.existingChargeId).toBeTruthy();
    expect(enr1After.existingChargeStatus).toBe('UNPAID');
    expect(enr1After.billableSessionsCount).toBe(3);
    expect(enr1After.estimatedTotalMinor).toBe(600_000);
  });
});
