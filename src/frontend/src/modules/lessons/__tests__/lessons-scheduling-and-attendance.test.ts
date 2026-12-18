import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthStatus, UserDTO } from '@/modules/accounts/contracts/auth-contract';

vi.mock('server-only', () => ({}));

function createInMemoryLessonsDb() {
  let seq = 2000;
  const nextId = (prefix: string) => `${prefix}_${++seq}`;

  const users = new Map<string, any>();
  const classes = new Map<string, any>();
  const profiles = new Map<string, any>();
  const enrollments = new Map<string, any>();

  const materials = new Map<string, any>();
  const materialShares = new Map<string, any>();
  const lessonPlans = new Map<string, any>();
  const assignments = new Map<string, any>();

  const tutorHolidays = new Map<string, any>();
  const lessonSeries = new Map<string, any>();
  const lessons = new Map<string, any>();
  const privateNotes = new Map<string, any>();
  const attendances = new Map<string, any>();
  const attendanceHistories = new Map<string, any>();
  const parentFeedbacks = new Map<string, any>();
  const rescheduleRequests = new Map<string, any>();
  const outboxEvents = new Map<string, any>();
  const auditEvents: any[] = [];

  const hydrateClass = (cls: any) => {
    if (!cls) return null;
    const ownerTutor = users.get(cls.ownerTutorId) ?? null;
    const enrs = Array.from(enrollments.values())
      .filter((e) => e.classId === cls.id && e.status === 'ACTIVE')
      .map((e) => ({
        ...e,
        studentProfile: profiles.get(e.studentProfileId) ?? null,
      }));
    return {
      ...cls,
      ownerTutor: ownerTutor
        ? { id: ownerTutor.id, name: ownerTutor.name, username: ownerTutor.username }
        : null,
      enrollments: enrs,
    };
  };

  const hydrateLessonFull = (lesson: any) => {
    if (!lesson) return null;
    const cls = hydrateClass(classes.get(lesson.classId));
    const priv =
      Array.from(privateNotes.values()).find((p) => p.lessonId === lesson.id) ?? null;

    const lessonAttendances = Array.from(attendances.values())
      .filter((a) => a.lessonId === lesson.id)
      .map((att) => ({
        ...att,
        histories: Array.from(attendanceHistories.values())
          .filter((h) => h.attendanceId === att.id)
          .sort(
            (a, b) =>
              b.changedAt.getTime() - a.changedAt.getTime() ||
              b.id.localeCompare(a.id),
          )
          .map((h) => ({
            ...h,
            changedBy: users.get(h.changedByUserId) ?? null,
          })),
      }));

    const lessonFeedbacks = Array.from(parentFeedbacks.values()).filter(
      (f) => f.lessonId === lesson.id,
    );

    const lessonReschedules = Array.from(rescheduleRequests.values())
      .filter((r) => r.lessonId === lesson.id)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((r) => ({
        ...r,
        requestedBy: users.get(r.requestedByUserId) ?? null,
      }));

    return {
      ...lesson,
      class: cls,
      privateNote: priv,
      attendances: lessonAttendances,
      parentFeedbacks: lessonFeedbacks,
      rescheduleRequests: lessonReschedules,
    };
  };

  const prismaMock: any = {
    async $transaction<T>(fn: (tx: any) => Promise<T>): Promise<T> {
      return fn(prismaMock);
    },

    auditEvent: {
      async create({ data }: any) {
        const ev = { id: nextId('aud'), ...data, createdAt: new Date() };
        auditEvents.push(ev);
        return ev;
      },
    },

    outboxEvent: {
      async create({ data }: any) {
        const id = nextId('obx');
        const ev = {
          id,
          topic: data.topic,
          aggregateType: data.aggregateType,
          aggregateId: data.aggregateId,
          payload: structuredClone(data.payload),
          status: 'PENDING',
          attempts: 0,
          lastError: null,
          processedAt: null,
          createdAt: new Date(),
        };
        outboxEvents.set(id, ev);
        return ev;
      },
    },

    material: {
      async findMany({ where }: any) {
        return Array.from(materials.values())
          .filter((m) => !where?.id?.in || where.id.in.includes(m.id))
          .map((m) => ({ ...m, attachment: null, flashcardSet: null }));
      },
    },

    materialShare: {
      async findFirst({ where }: any) {
        return (
          Array.from(materialShares.values()).find((s) => {
            if (where?.materialId && s.materialId !== where.materialId) return false;
            if (where?.targetType && s.targetType !== where.targetType) return false;
            if (where?.targetClassId !== undefined && s.targetClassId !== where.targetClassId) {
              return false;
            }
            if (where?.revokedAt === null && s.revokedAt !== null) return false;
            return true;
          }) ?? null
        );
      },
      async create({ data }: any) {
        const id = nextId('mshr');
        const row = { id, ...data, sharedAt: new Date(), revokedAt: null };
        materialShares.set(id, row);
        return row;
      },
    },

    lessonPlan: {
      async findFirst({ where }: any) {
        return (
          Array.from(lessonPlans.values()).find((p) => {
            if (where?.id && p.id !== where.id) return false;
            if (where?.ownerTutorId && p.ownerTutorId !== where.ownerTutorId) return false;
            return true;
          }) ?? null
        );
      },
    },

    assignment: {
      async findMany({ where }: any) {
        return Array.from(assignments.values()).filter(
          (a) => !where?.id?.in || where.id.in.includes(a.id),
        );
      },
    },

    class: {
      async findFirst({ where }: any) {
        const found =
          Array.from(classes.values()).find((c) => {
            if (where?.id && c.id !== where.id) return false;
            if (where?.ownerTutorId && c.ownerTutorId !== where.ownerTutorId) return false;
            return true;
          }) ?? null;
        return hydrateClass(found);
      },
    },

    enrollment: {
      async findMany({ where }: any) {
        return Array.from(enrollments.values())
          .filter((e) => {
            if (where?.status && e.status !== where.status) return false;
            if (where?.id?.in && !where.id.in.includes(e.id)) return false;
            if (where?.classId && e.classId !== where.classId) return false;
            const cls = classes.get(e.classId);
            const prof = profiles.get(e.studentProfileId);
            if (where?.class?.status && (!cls || cls.status !== where.class.status)) {
              return false;
            }
            if (
              where?.class?.ownerTutorId &&
              (!cls || cls.ownerTutorId !== where.class.ownerTutorId)
            ) {
              return false;
            }
            if (where?.studentProfile) {
              if (!prof) return false;
              if (
                where.studentProfile.userId !== undefined &&
                prof.userId !== where.studentProfile.userId
              ) {
                return false;
              }
              if (where.studentProfile.status && prof.status !== where.studentProfile.status) {
                return false;
              }
            }
            return true;
          })
          .map((e) => {
            const cls = classes.get(e.classId);
            const tutor = cls ? users.get(cls.ownerTutorId) : null;
            return {
              ...e,
              class: cls
                ? {
                    ...cls,
                    ownerTutor: tutor
                      ? { id: tutor.id, name: tutor.name, username: tutor.username }
                      : null,
                  }
                : null,
              studentProfile: profiles.get(e.studentProfileId) ?? null,
            };
          });
      },
    },

    tutorHoliday: {
      async findMany({ where }: any) {
        return Array.from(tutorHolidays.values()).filter(
          (h) => !where?.ownerTutorId || h.ownerTutorId === where.ownerTutorId,
        );
      },
      async findFirst({ where }: any) {
        return (
          Array.from(tutorHolidays.values()).find((h) => {
            if (where?.id && h.id !== where.id) return false;
            if (where?.ownerTutorId && h.ownerTutorId !== where.ownerTutorId) return false;
            return true;
          }) ?? null
        );
      },
      async create({ data }: any) {
        const id = nextId('hol');
        const now = new Date();
        const row = { id, ...data, createdAt: now, updatedAt: now };
        tutorHolidays.set(id, row);
        return row;
      },
      async delete({ where }: any) {
        const row = tutorHolidays.get(where.id);
        tutorHolidays.delete(where.id);
        return row;
      },
    },

    lessonSeries: {
      async findMany({ where }: any) {
        return Array.from(lessonSeries.values())
          .filter((s) => {
            if (where?.ownerTutorId && s.ownerTutorId !== where.ownerTutorId) return false;
            if (where?.classId && s.classId !== where.classId) return false;
            return true;
          })
          .map((s) => ({
            ...s,
            class: classes.get(s.classId) ?? null,
          }));
      },
      async findFirst({ where }: any) {
        const found =
          Array.from(lessonSeries.values()).find((s) => {
            if (where?.id && s.id !== where.id) return false;
            if (where?.ownerTutorId && s.ownerTutorId !== where.ownerTutorId) return false;
            return true;
          }) ?? null;
        return found ? { ...found, class: classes.get(found.classId) ?? null } : null;
      },
      async create({ data }: any) {
        const id = nextId('ser');
        const now = new Date();
        const row = { id, isActive: true, ...data, createdAt: now, updatedAt: now };
        lessonSeries.set(id, row);
        return { ...row, class: classes.get(row.classId) ?? null };
      },
      async update({ where, data }: any) {
        const row = lessonSeries.get(where.id);
        if (!row) throw new Error('Series not found');
        Object.assign(row, data, { updatedAt: new Date() });
        return row;
      },
    },

    lesson: {
      async findMany({ where }: any) {
        return Array.from(lessons.values())
          .filter((l) => {
            if (where?.id?.not && l.id === where.id.not) return false;
            if (where?.ownerTutorId && l.ownerTutorId !== where.ownerTutorId) return false;
            if (typeof where?.classId === 'string' && l.classId !== where.classId) return false;
            if (where?.classId?.in && !where.classId.in.includes(l.classId)) return false;
            if (where?.class?.status) {
              const cls = classes.get(l.classId);
              if (!cls || cls.status !== where.class.status) return false;
            }
            if (typeof where?.status === 'string' && l.status !== where.status) return false;
            if (where?.status?.in && !where.status.in.includes(l.status)) return false;
            if (where?.scheduledStartAt?.lt && !(l.scheduledStartAt < where.scheduledStartAt.lt)) {
              return false;
            }
            if (where?.scheduledStartAt?.gte && !(l.scheduledStartAt >= where.scheduledStartAt.gte)) {
              return false;
            }
            if (where?.scheduledEndAt?.gt && !(l.scheduledEndAt > where.scheduledEndAt.gt)) {
              return false;
            }
            if (where?.scheduledEndAt?.lte && !(l.scheduledEndAt <= where.scheduledEndAt.lte)) {
              return false;
            }
            if (where?.OR) {
              const matched = where.OR.some((cond: any) => {
                if (cond.ownerTutorId && l.ownerTutorId === cond.ownerTutorId) return true;
                if (cond.class?.enrollments?.some) {
                  const targetIds =
                    cond.class.enrollments.some.studentProfileId?.in ?? [];
                  return Array.from(enrollments.values()).some(
                    (e) =>
                      e.classId === l.classId &&
                      e.status === 'ACTIVE' &&
                      targetIds.includes(e.studentProfileId),
                  );
                }
                return false;
              });
              if (!matched) return false;
            }
            return true;
          })
          .sort((a, b) => a.scheduledStartAt.getTime() - b.scheduledStartAt.getTime())
          .map(hydrateLessonFull);
      },
      async findFirst({ where }: any) {
        const found =
          Array.from(lessons.values()).find((l) => {
            if (where?.id && l.id !== where.id) return false;
            if (where?.ownerTutorId && l.ownerTutorId !== where.ownerTutorId) return false;
            return true;
          }) ?? null;
        return hydrateLessonFull(found);
      },
      async create({ data }: any) {
        const id = nextId('les');
        const now = new Date();
        const row = {
          id,
          ownerTutorId: data.ownerTutorId,
          classId: data.classId,
          seriesId: data.seriesId ?? null,
          occurrenceType: data.occurrenceType ?? 'SINGLE',
          makeupForLessonId: data.makeupForLessonId ?? null,
          title: data.title,
          scheduledStartAt: data.scheduledStartAt,
          scheduledEndAt: data.scheduledEndAt,
          actualStartedAt: null,
          actualEndedAt: null,
          timezone: data.timezone ?? 'Asia/Ho_Chi_Minh',
          status: data.status ?? 'SCHEDULED',
          statusReason: null,
          deliveryMode: data.deliveryMode,
          locationText: data.locationText ?? null,
          meetingUrl: data.meetingUrl ?? null,
          objectives: data.objectives ?? [],
          plannedContent: data.plannedContent ?? null,
          taughtSummary: null,
          topicsToReview: [],
          lessonPlanId: data.lessonPlanId ?? null,
          attachedMaterialIds: data.attachedMaterialIds ?? [],
          linkedAssignmentIds: data.linkedAssignmentIds ?? [],
          createdAt: now,
          updatedAt: now,
        };
        lessons.set(id, row);

        if (data.privateNote?.create) {
          const pId = nextId('pnote');
          privateNotes.set(pId, {
            id: pId,
            lessonId: id,
            ownerTutorId: data.privateNote.create.ownerTutorId,
            content: data.privateNote.create.content ?? null,
            followUp: data.privateNote.create.followUp ?? null,
            createdAt: now,
            updatedAt: now,
          });
        }

        return hydrateLessonFull(row);
      },
      async update({ where, data }: any) {
        const row = lessons.get(where.id);
        if (!row) throw new Error('Lesson not found');
        Object.assign(
          row,
          Object.fromEntries(
            Object.entries(data).filter(([, val]) => val !== undefined),
          ),
          { updatedAt: new Date() },
        );
        return row;
      },
      async updateMany({ where, data }: any) {
        let count = 0;
        for (const l of Array.from(lessons.values())) {
          if (where?.seriesId && l.seriesId !== where.seriesId) continue;
          if (where?.ownerTutorId && l.ownerTutorId !== where.ownerTutorId) continue;
          if (where?.status && l.status !== where.status) continue;
          if (where?.scheduledStartAt?.gt && !(l.scheduledStartAt > where.scheduledStartAt.gt)) {
            continue;
          }
          Object.assign(l, data, { updatedAt: new Date() });
          count += 1;
        }
        return { count };
      },
    },

    privateLessonNote: {
      async upsert({ where, create, update }: any) {
        const existing = Array.from(privateNotes.values()).find(
          (p) => p.lessonId === where.lessonId,
        );
        if (existing) {
          Object.assign(
            existing,
            Object.fromEntries(
              Object.entries(update).filter(([, v]) => v !== undefined),
            ),
            { updatedAt: new Date() },
          );
          return existing;
        }
        const id = nextId('pnote');
        const now = new Date();
        const row = { id, ...create, createdAt: now, updatedAt: now };
        privateNotes.set(id, row);
        return row;
      },
    },

    attendance: {
      async upsert({ where, create, update }: any) {
        const comp = where.lessonId_enrollmentId;
        const existing = Array.from(attendances.values()).find(
          (a) => a.lessonId === comp.lessonId && a.enrollmentId === comp.enrollmentId,
        );
        if (existing) {
          Object.assign(existing, update, { updatedAt: new Date() });
          return existing;
        }
        const id = nextId('attd');
        const now = new Date();
        const row = { id, ...create, createdAt: now, updatedAt: now };
        attendances.set(id, row);
        return row;
      },
    },

    attendanceHistory: {
      async create({ data }: any) {
        const id = nextId('ath');
        const row = { id, ...data, changedAt: new Date() };
        attendanceHistories.set(id, row);
        return row;
      },
    },

    parentLessonFeedback: {
      async upsert({ where, create, update }: any) {
        const comp = where.lessonId_enrollmentId;
        const existing = Array.from(parentFeedbacks.values()).find(
          (f) => f.lessonId === comp.lessonId && f.enrollmentId === comp.enrollmentId,
        );
        if (existing) {
          Object.assign(
            existing,
            Object.fromEntries(
              Object.entries(update).filter(([, v]) => v !== undefined),
            ),
            { updatedAt: new Date() },
          );
          return existing;
        }
        const id = nextId('plfb');
        const now = new Date();
        const row = { id, ...create, createdAt: now, updatedAt: now };
        parentFeedbacks.set(id, row);
        return row;
      },
    },

    lessonRescheduleRequest: {
      async findMany({ where }: any) {
        return Array.from(rescheduleRequests.values())
          .filter((r) => {
            if (where?.ownerTutorId && r.ownerTutorId !== where.ownerTutorId) return false;
            if (where?.lessonId && r.lessonId !== where.lessonId) return false;
            if (where?.status && r.status !== where.status) return false;
            return true;
          })
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
          .map((r) => ({
            ...r,
            lesson: lessons.get(r.lessonId) ?? null,
            class: classes.get(r.classId) ?? null,
            requestedBy: users.get(r.requestedByUserId) ?? null,
          }));
      },
      async findUnique({ where }: any) {
        const r = rescheduleRequests.get(where.id);
        if (!r) return null;
        return {
          ...r,
          lesson: hydrateLessonFull(lessons.get(r.lessonId)),
          class: classes.get(r.classId) ?? null,
          requestedBy: users.get(r.requestedByUserId) ?? null,
        };
      },
      async create({ data }: any) {
        const id = nextId('rsq');
        const now = new Date();
        const row = {
          id,
          ...data,
          tutorResponseNote: null,
          resolvedById: null,
          resolvedAt: null,
          createdAt: now,
          updatedAt: now,
        };
        rescheduleRequests.set(id, row);
        return {
          ...row,
          lesson: lessons.get(row.lessonId) ?? null,
          class: classes.get(row.classId) ?? null,
          requestedBy: users.get(row.requestedByUserId) ?? null,
        };
      },
      async update({ where, data }: any) {
        const r = rescheduleRequests.get(where.id);
        if (!r) throw new Error('RescheduleRequest not found');
        Object.assign(r, data, { updatedAt: new Date() });
        return {
          ...r,
          lesson: lessons.get(r.lessonId) ?? null,
          class: classes.get(r.classId) ?? null,
          requestedBy: users.get(r.requestedByUserId) ?? null,
        };
      },
    },
  };

  return {
    prismaMock,
    getState: () => ({
      users,
      classes,
      profiles,
      enrollments,
      materials,
      materialShares,
      lessonPlans,
      assignments,
      tutorHolidays,
      lessonSeries,
      lessons,
      privateNotes,
      attendances,
      attendanceHistories,
      parentFeedbacks,
      rescheduleRequests,
      outboxEvents,
      auditEvents,
    }),
  };
}

let db: ReturnType<typeof createInMemoryLessonsDb>;
let currentAuthStatus: AuthStatus;

vi.mock('@/lib/db/prisma', () => ({
  get prisma() {
    return db.prismaMock;
  },
}));

vi.mock('@/modules/accounts/auth', () => ({
  getAuthStatus: vi.fn(async () => currentAuthStatus),
}));

describe('Module 05 — Scheduling, Attendance, Redaction, Outbox & CSV Export Backend', () => {
  const tutorA: UserDTO = {
    id: 'usr_tutor_a',
    email: 'tutor.a@example.test',
    name: 'Tutor Alpha',
    username: 'tutora',
    authMethods: ['password'],
    onboardingStatus: 'COMPLETE',
    roles: ['tutor'],
    activeWorkspace: 'tutor',
  };

  const tutorB: UserDTO = {
    id: 'usr_tutor_b',
    email: 'tutor.b@example.test',
    name: 'Tutor Beta',
    username: 'tutorb',
    authMethods: ['password'],
    onboardingStatus: 'COMPLETE',
    roles: ['tutor'],
    activeWorkspace: 'tutor',
  };

  const student1: UserDTO = {
    id: 'usr_student_1',
    email: 'student1@example.test',
    name: 'Minh Anh',
    username: 'student1',
    authMethods: ['password'],
    onboardingStatus: 'COMPLETE',
    roles: ['student'],
    activeWorkspace: 'student',
  };

  const student2: UserDTO = {
    id: 'usr_student_2',
    email: 'student2@example.test',
    name: 'Hoàng Nam',
    username: 'student2',
    authMethods: ['password'],
    onboardingStatus: 'COMPLETE',
    roles: ['student'],
    activeWorkspace: 'student',
  };

  const parentOnlyUser: UserDTO = {
    id: 'usr_parent_1',
    email: 'parent@example.test',
    name: 'Parent User',
    username: 'parent1',
    authMethods: ['password'],
    onboardingStatus: 'COMPLETE',
    roles: ['parent'],
    activeWorkspace: 'parent',
  };

  beforeEach(() => {
    db = createInMemoryLessonsDb();
    currentAuthStatus = {
      status: 'authenticated',
      session: {
        user: tutorA,
        expiresAt: new Date(Date.now() + 86400_000).toISOString(),
      },
    };

    const state = db.getState();
    for (const u of [tutorA, tutorB, student1, student2, parentOnlyUser]) {
      state.users.set(u.id, { id: u.id, name: u.name, username: u.username, email: u.email });
    }

    // Tutor A owns cls_a1 (Minh Anh + Hoàng Nam) and cls_a2 (Minh Anh only)
    state.classes.set('cls_a1', {
      id: 'cls_a1',
      ownerTutorId: tutorA.id,
      name: 'IELTS Intensive',
      subject: 'ENGLISH',
      status: 'ACTIVE',
    });
    state.classes.set('cls_a2', {
      id: 'cls_a2',
      ownerTutorId: tutorA.id,
      name: 'Grammar 1-1',
      subject: 'ENGLISH',
      status: 'ACTIVE',
    });

    // Tutor B owns cls_b1, ALSO enrolling Minh Anh (student1) to test cross-tutor STUDENT_OVERLAP!
    state.classes.set('cls_b1', {
      id: 'cls_b1',
      ownerTutorId: tutorB.id,
      name: 'Math Olympiad',
      subject: 'MATH',
      status: 'ACTIVE',
    });

    state.profiles.set('prof_a_s1', {
      id: 'prof_a_s1',
      ownerTutorId: tutorA.id,
      userId: student1.id,
      fullName: 'Minh Anh',
      status: 'ACTIVE',
    });
    state.profiles.set('prof_a_s2', {
      id: 'prof_a_s2',
      ownerTutorId: tutorA.id,
      userId: student2.id,
      fullName: 'Hoàng Nam',
      status: 'ACTIVE',
    });

    state.enrollments.set('enr_a1_s1', {
      id: 'enr_a1_s1',
      classId: 'cls_a1',
      studentProfileId: 'prof_a_s1',
      ownerTutorId: tutorA.id,
      status: 'ACTIVE',
    });
    state.enrollments.set('enr_a1_s2', {
      id: 'enr_a1_s2',
      classId: 'cls_a1',
      studentProfileId: 'prof_a_s2',
      ownerTutorId: tutorA.id,
      status: 'ACTIVE',
    });
    state.enrollments.set('enr_a2_s1', {
      id: 'enr_a2_s1',
      classId: 'cls_a2',
      studentProfileId: 'prof_a_s1',
      ownerTutorId: tutorA.id,
      status: 'ACTIVE',
    });
    // Cross-tutor enrollment pointing to prof_a_s1 / same shared profile id scenario
    state.enrollments.set('enr_b1_s1', {
      id: 'enr_b1_s1',
      classId: 'cls_b1',
      studentProfileId: 'prof_a_s1',
      ownerTutorId: tutorB.id,
      status: 'ACTIVE',
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('1. creates Single, Makeup, and Weekly Recurring Series skipping fixed & recurring-yearly Holidays (05-001..004, 05-008)', async () => {
    const {
      createLessonSeries,
      createTutorHoliday,
      createTutorLesson,
      deactivateLessonSeries,
      getTutorCalendarBundle,
    } = await import('../services/lesson-service');

    // Recurring yearly holiday on Dec 24 (stored with year 2025, applies to 2027-12-24 Fri)
    await createTutorHoliday(
      {
        title: 'Winter Break Day',
        startDate: '2025-12-24',
        endDate: '2025-12-24',
        isRecurringYearly: true,
      },
      tutorA,
    );

    // Non-recurring holiday on 2027-12-08 (Wed)
    await createTutorHoliday(
      {
        title: 'Tutor Conference',
        startDate: '2027-12-08',
        endDate: '2027-12-08',
        isRecurringYearly: false,
      },
      tutorA,
    );

    // Mon 2027-12-06 .. Mon 2027-12-27 on Mon/Wed/Fri = 10 dates - 2 holidays (Dec 8, Dec 24) = 8 future lessons
    const seriesRes = await createLessonSeries(
      {
        classId: 'cls_a1',
        title: 'IELTS Core Cohort',
        daysOfWeek: [1, 3, 5],
        startTimeLocal: '19:00', // 19:00 UTC+7 = 12:00 UTC
        durationMinutes: 90,
        timezone: 'Asia/Ho_Chi_Minh',
        seriesStartDate: '2027-12-06',
        seriesEndDate: '2027-12-27',
        deliveryMode: 'ONLINE',
        meetingUrl: 'https://meet.google.com/ielts-cohort',
        objectives: ['Academic Reading', 'Listening Drills'],
      },
      tutorA,
    );

    expect(seriesRes.series.generatedCount).toBe(8);
    expect(seriesRes.series.skippedHolidayCount).toBe(2);
    expect(seriesRes.lessonsCreated).toBe(8);

    const bundle = await getTutorCalendarBundle(undefined, tutorA);
    expect(bundle.lessons).toHaveLength(8);
    // 19:00 Asia/Ho_Chi_Minh on 2027-12-06 === 2027-12-06T12:00:00.000Z
    expect(bundle.lessons[0]!.scheduledStartAt).toBe('2027-12-06T12:00:00.000Z');
    expect(bundle.lessons[0]!.scheduledEndAt).toBe('2027-12-06T13:30:00.000Z');
    expect(bundle.holidays).toHaveLength(2);

    // Single lesson + Makeup lesson linked to first lesson
    const makeupLesson = await createTutorLesson(
      {
        classId: 'cls_a1',
        title: 'Makeup for Dec 8 Holiday',
        occurrenceType: 'MAKEUP',
        makeupForLessonId: bundle.lessons[0]!.id,
        scheduledStartAt: '2027-12-09T12:00:00.000Z',
        scheduledEndAt: '2027-12-09T13:30:00.000Z',
        deliveryMode: 'OFFLINE',
        locationText: 'Room 302',
      },
      tutorA,
    );

    expect(makeupLesson.occurrenceType).toBe('MAKEUP');
    expect(makeupLesson.makeupForLessonId).toBe(bundle.lessons[0]!.id);
    expect(makeupLesson.deliveryMode).toBe('OFFLINE');

    // Deactivating series cancels future SCHEDULED lessons in the series (Year 2026 > now 2026-12-04)
    await deactivateLessonSeries(seriesRes.series.id, tutorA);
    const afterDeactivate = await getTutorCalendarBundle(undefined, tutorA);
    const cancelledSeriesLessons = afterDeactivate.lessons.filter(
      (l) => l.seriesId === seriesRes.series.id && l.status === 'CANCELLED',
    );
    expect(cancelledSeriesLessons).toHaveLength(8);
  });

  it('2. detects TUTOR_OVERLAP and STUDENT_OVERLAP conflicts and honors allowConflictOverride (05-006)', async () => {
    const { createTutorLesson } = await import('../services/lesson-service');

    // Tutor A schedules cls_a1 at 2026-12-12T08:00..09:30Z
    await createTutorLesson(
      {
        classId: 'cls_a1',
        title: 'Morning Writing Session',
        scheduledStartAt: '2026-12-12T08:00:00.000Z',
        scheduledEndAt: '2026-12-12T09:30:00.000Z',
        deliveryMode: 'ONLINE',
        meetingUrl: 'https://zoom.us/j/123456',
      },
      tutorA,
    );

    // Tutor A attempts overlapping cls_a2 at 09:00..10:00Z -> TUTOR_OVERLAP + SCHEDULE_CONFLICT
    let caughtTutorConflict: any = null;
    try {
      await createTutorLesson(
        {
          classId: 'cls_a2',
          title: 'Conflicting 1-1 Session',
          scheduledStartAt: '2026-12-12T09:00:00.000Z',
          scheduledEndAt: '2026-12-12T10:00:00.000Z',
          deliveryMode: 'OFFLINE',
        },
        tutorA,
      );
    } catch (err) {
      caughtTutorConflict = err;
    }
    expect(caughtTutorConflict?.code).toBe('SCHEDULE_CONFLICT');
    expect(caughtTutorConflict?.conflicts).toHaveLength(1);
    expect(caughtTutorConflict?.conflicts[0]?.conflictType).toBe('TUTOR_OVERLAP');
    expect(caughtTutorConflict?.conflicts[0]?.overlappingStudentNames).toContain('Minh Anh');

    // Tutor B (different tutor!) schedules cls_b1 (where Minh Anh is enrolled) overlapping 09:00..10:00Z -> STUDENT_OVERLAP!
    let caughtStudentConflict: any = null;
    try {
      await createTutorLesson(
        {
          classId: 'cls_b1',
          title: 'Math Competition Prep',
          scheduledStartAt: '2026-12-12T09:00:00.000Z',
          scheduledEndAt: '2026-12-12T10:00:00.000Z',
          deliveryMode: 'OFFLINE',
        },
        tutorB,
      );
    } catch (err) {
      caughtStudentConflict = err;
    }
    expect(caughtStudentConflict?.code).toBe('SCHEDULE_CONFLICT');
    expect(caughtStudentConflict?.conflicts[0]?.conflictType).toBe('STUDENT_OVERLAP');
    expect(caughtStudentConflict?.conflicts[0]?.overlappingStudentNames).toEqual(['Minh Anh']);

    // With allowConflictOverride: true -> succeeds
    const forced = await createTutorLesson(
      {
        classId: 'cls_b1',
        title: 'Math Competition Prep (Override)',
        scheduledStartAt: '2026-12-12T09:00:00.000Z',
        scheduledEndAt: '2026-12-12T10:00:00.000Z',
        deliveryMode: 'OFFLINE',
        allowConflictOverride: true,
      },
      tutorB,
    );
    expect(forced.id).toBeTruthy();
  });

  it('3. enforces HTTPS meetingUrl allowlist (05-011) and verifies LessonPlan, Materials, and Assignments across modules (05-013, 05-016)', async () => {
    const { createTutorLesson } = await import('../services/lesson-service');

    const state = db.getState();
    state.lessonPlans.set('lp_a1', { id: 'lp_a1', ownerTutorId: tutorA.id, title: 'Speaking Plan', subjectCode: 'ENGLISH', gradeLevel: '11', durationMinutes: 60, attachedMaterialIds: [] });
    state.lessonPlans.set('lp_b1', { id: 'lp_b1', ownerTutorId: tutorB.id, title: 'Tutor B Plan', subjectCode: 'MATH', gradeLevel: '11', durationMinutes: 60, attachedMaterialIds: [] });
    state.materials.set('mat_a1', { id: 'mat_a1', ownerTutorId: tutorA.id, title: 'Listening Track', materialType: 'AUDIO', mimeType: 'audio/mpeg', fileName: 'track.mp3', fileSize: 2048 });
    state.materials.set('mat_b1', { id: 'mat_b1', ownerTutorId: tutorB.id, title: 'Secret Material', materialType: 'DOCUMENT', mimeType: 'application/pdf', fileName: 'b.pdf', fileSize: 1024 });
    state.assignments.set('asg_a1', { id: 'asg_a1', ownerTutorId: tutorA.id, classId: 'cls_a1', title: 'Unit 1 Homework', status: 'PUBLISHED', dueAt: new Date('2026-12-20T12:00:00Z') });
    state.assignments.set('asg_a2', { id: 'asg_a2', ownerTutorId: tutorA.id, classId: 'cls_a2', title: 'Wrong Class Homework', status: 'PUBLISHED', dueAt: new Date('2026-12-20T12:00:00Z') });

    // Reject javascript: & http: & userinfo embedded meeting URLs with UNSAFE_MEETING_URL
    for (const badUrl of [
      'javascript:alert(1)',
      'http://meet.google.com/abc',
      'https://user:pass@zoom.us/j/123',
    ]) {
      let thrown: any = null;
      try {
        await createTutorLesson(
          {
            classId: 'cls_a1',
            title: 'Unsafe Meeting',
            scheduledStartAt: '2026-12-13T10:00:00.000Z',
            scheduledEndAt: '2026-12-13T11:00:00.000Z',
            deliveryMode: 'ONLINE',
            meetingUrl: badUrl,
          },
          tutorA,
        );
      } catch (e) {
        thrown = e;
      }
      expect(thrown?.code).toBe('UNSAFE_MEETING_URL');
    }

    // Cross-tutor lessonPlanId rejected with FORBIDDEN
    await expect(
      createTutorLesson(
        {
          classId: 'cls_a1',
          title: 'Stolen Plan Lesson',
          scheduledStartAt: '2026-12-13T10:00:00.000Z',
          scheduledEndAt: '2026-12-13T11:00:00.000Z',
          deliveryMode: 'OFFLINE',
          lessonPlanId: 'lp_b1',
        },
        tutorA,
      ),
    ).rejects.toThrow('FORBIDDEN');

    // Cross-tutor material rejected with FORBIDDEN
    await expect(
      createTutorLesson(
        {
          classId: 'cls_a1',
          title: 'Stolen Material Lesson',
          scheduledStartAt: '2026-12-13T10:00:00.000Z',
          scheduledEndAt: '2026-12-13T11:00:00.000Z',
          deliveryMode: 'OFFLINE',
          attachedMaterialIds: ['mat_b1'],
        },
        tutorA,
      ),
    ).rejects.toThrow('FORBIDDEN');

    // Assignment from different class (cls_a2 != cls_a1) rejected with VALIDATION_ERROR
    await expect(
      createTutorLesson(
        {
          classId: 'cls_a1',
          title: 'Mismatched Class Assignment',
          scheduledStartAt: '2026-12-13T10:00:00.000Z',
          scheduledEndAt: '2026-12-13T11:00:00.000Z',
          deliveryMode: 'OFFLINE',
          linkedAssignmentIds: ['asg_a2'],
        },
        tutorA,
      ),
    ).rejects.toThrow('VALIDATION_ERROR');

    // Valid links succeed and hydrate refs
    const validLesson = await createTutorLesson(
      {
        classId: 'cls_a1',
        title: 'Fully Linked Lesson',
        scheduledStartAt: '2026-12-13T10:00:00.000Z',
        scheduledEndAt: '2026-12-13T11:30:00.000Z',
        deliveryMode: 'ONLINE',
        meetingUrl: 'https://meet.google.com/valid-room',
        lessonPlanId: 'lp_a1',
        attachedMaterialIds: ['mat_a1'],
        linkedAssignmentIds: ['asg_a1'],
      },
      tutorA,
    );

    expect(validLesson.lessonPlanTitle).toBe('Speaking Plan');
    expect(validLesson.attachedMaterials).toHaveLength(1);
    expect(validLesson.linkedAssignments).toHaveLength(1);
  });

  it('4. records bulk attendance, writes append-only AttendanceHistory, queues LESSON_STUDENT_ABSENT OutboxEvent, and computes teaching hours & rates (05-018..024, 05-030)', async () => {
    const { createTutorLesson, getTutorCalendarBundle } = await import(
      '../services/lesson-service'
    );
    const { recordLessonAttendance } = await import('../services/attendance-service');

    const lesson = await createTutorLesson(
      {
        classId: 'cls_a1',
        title: 'Lesson 1 — Speaking Drills',
        scheduledStartAt: '2026-12-14T12:00:00.000Z',
        scheduledEndAt: '2026-12-14T13:30:00.000Z', // 1.5h scheduled
        deliveryMode: 'OFFLINE',
      },
      tutorA,
    );

    // Initial bulk attendance: Minh Anh = LATE (10m), Hoàng Nam = EXCUSED (sick), actual duration 2.0h
    const step1 = await recordLessonAttendance(
      lesson.id,
      {
        markLessonCompleted: true,
        actualStartedAt: '2026-12-14T12:00:00.000Z',
        actualEndedAt: '2026-12-14T14:00:00.000Z', // 2.0h actual
        taughtSummary: 'Completed Speaking Part 1 & 2',
        topicsToReview: ['Past simple verbs'],
        items: [
          {
            enrollmentId: 'enr_a1_s1',
            status: 'LATE',
            lateMinutes: 10,
            reason: 'Traffic',
            comprehensionRating: 4,
            participationRating: 5,
            parentSummaryNote: 'Very active once arrived.',
            publishFeedback: true,
          },
          {
            enrollmentId: 'enr_a1_s2',
            status: 'EXCUSED',
            reason: 'Family event',
            publishFeedback: false,
          },
        ],
      },
      tutorA,
    );

    expect(step1.status).toBe('COMPLETED');
    expect(step1.lateCount).toBe(1);
    expect(step1.excusedCount).toBe(1);
    expect(db.getState().outboxEvents.size).toBe(0); // EXCUSED does not queue absent alert

    // Tutor edits Hoàng Nam from EXCUSED -> ABSENT ("Unconfirmed no-show") -> appends AttendanceHistory + OutboxEvent!
    const step2 = await recordLessonAttendance(
      lesson.id,
      {
        items: [
          {
            enrollmentId: 'enr_a1_s2',
            status: 'ABSENT',
            reason: 'Unexcused absence',
          },
        ],
      },
      tutorA,
    );

    const s2Row = step2.rosterAttendance.find((r) => r.enrollmentId === 'enr_a1_s2')!;
    expect(s2Row.status).toBe('ABSENT');
    expect(s2Row.absenceAlertQueuedAt).toBeTruthy();
    expect(s2Row.history).toHaveLength(2);
    expect(s2Row.history[0]!.previousStatus).toBe('EXCUSED');
    expect(s2Row.history[0]!.newStatus).toBe('ABSENT');

    const outboxes = Array.from(db.getState().outboxEvents.values());
    expect(outboxes).toHaveLength(1);
    expect(outboxes[0]!.topic).toBe('LESSON_STUDENT_ABSENT');
    expect(outboxes[0]!.payload.studentProfileId).toBe('prof_a_s2');

    // Teaching stats check: scheduledHours = 1.5, actualTaughtHours = 2, overall rate = 1 / 2 * 100 = 50%
    const bundle = await getTutorCalendarBundle(undefined, tutorA);
    expect(bundle.stats.completedLessonsCount).toBe(1);
    expect(bundle.stats.scheduledHours).toBe(1.5);
    expect(bundle.stats.actualTaughtHours).toBe(2);
    expect(bundle.stats.overallAttendanceRatePercent).toBe(50);
  });

  it('5. manages student reschedule request lifecycle (APPROVE_RESCHEDULE, APPROVE_AS_MAKEUP, REJECT) (05-005)', async () => {
    const { createTutorLesson, getTutorCalendarBundle } = await import(
      '../services/lesson-service'
    );
    const {
      createStudentRescheduleRequest,
      resolveTutorRescheduleRequest,
    } = await import('../services/reschedule-service');

    const lesson1 = await createTutorLesson(
      {
        classId: 'cls_a1',
        title: 'Reschedulable Lesson',
        scheduledStartAt: '2026-12-15T12:00:00.000Z',
        scheduledEndAt: '2026-12-15T13:30:00.000Z',
        deliveryMode: 'ONLINE',
        meetingUrl: 'https://meet.google.com/rs-1',
      },
      tutorA,
    );

    // Student 1 submits reschedule request -> APPROVE_RESCHEDULE updates lesson window
    const req1 = await createStudentRescheduleRequest(
      lesson1.id,
      {
        proposedStartAt: '2026-12-16T14:00:00.000Z',
        proposedEndAt: '2026-12-16T15:30:00.000Z',
        reason: 'School physics exam overlap',
      },
      student1,
    );
    expect(req1.status).toBe('PENDING');

    const approved1 = await resolveTutorRescheduleRequest(
      req1.id,
      {
        action: 'APPROVE_RESCHEDULE',
        tutorResponseNote: 'Moved to Dec 16 14:00Z',
      },
      tutorA,
    );
    expect(approved1.status).toBe('APPROVED');
    expect(db.getState().lessons.get(lesson1.id)!.scheduledStartAt.toISOString()).toBe(
      '2026-12-16T14:00:00.000Z',
    );

    // Cannot resolve an already-resolved request
    await expect(
      resolveTutorRescheduleRequest(req1.id, { action: 'REJECT' }, tutorA),
    ).rejects.toThrow('RESCHEDULE_ALREADY_RESOLVED');

    // Second request -> APPROVE_AS_MAKEUP creates a linked MAKEUP lesson!
    const req2 = await createStudentRescheduleRequest(
      lesson1.id,
      {
        proposedStartAt: '2026-12-18T14:00:00.000Z',
        proposedEndAt: '2026-12-18T15:30:00.000Z',
        reason: 'Need extra makeup session',
      },
      student1,
    );

    const approvedMakeup = await resolveTutorRescheduleRequest(
      req2.id,
      { action: 'APPROVE_AS_MAKEUP' },
      tutorA,
    );
    expect(approvedMakeup.status).toBe('APPROVED');

    const bundle = await getTutorCalendarBundle(undefined, tutorA);
    expect(bundle.lessons).toHaveLength(2);
    const makeupRow = bundle.lessons.find((l) => l.occurrenceType === 'MAKEUP')!;
    expect(makeupRow.makeupForLessonId).toBe(lesson1.id);

    // Third request -> REJECT
    const req3 = await createStudentRescheduleRequest(
      lesson1.id,
      {
        proposedStartAt: '2026-12-19T14:00:00.000Z',
        proposedEndAt: '2026-12-19T15:30:00.000Z',
        reason: 'Another request',
      },
      student1,
    );
    const rejected = await resolveTutorRescheduleRequest(
      req3.id,
      { action: 'REJECT', tutorResponseNote: 'Not available' },
      tutorA,
    );
    expect(rejected.status).toBe('REJECTED');
  });

  it('6. redacts PrivateLessonNote & unpublished feedback on Student DTO and Analytics Bridge, enforces Tutor isolation & Parent FORBIDDEN, and neutralizes CSV formula injection (05-017, 05-022, 05-029, 05-031)', async () => {
    const {
      createTutorLesson,
      getStudentLessonDetail,
      getTutorLessonDetail,
      updateTutorLesson,
    } = await import('../services/lesson-service');
    const { recordLessonAttendance } = await import('../services/attendance-service');
    const { getEnrollmentLessonAnalyticsBridge } = await import('../public-api');
    const { GET: exportCsvGet } = await import('@/app/api/v1/lessons/export/route');
    const { POST: createLessonPost } = await import('@/app/api/v1/lessons/route');

    const lesson = await createTutorLesson(
      {
        classId: 'cls_a1',
        title: '=CMD("calc") Formula Injection Lesson',
        scheduledStartAt: '2026-12-17T12:00:00.000Z',
        scheduledEndAt: '2026-12-17T13:30:00.000Z',
        deliveryMode: 'OFFLINE',
        privateNote: 'STRICTLY_SECRET_TUTOR_NOTE',
      },
      tutorA,
    );

    await updateTutorLesson(
      lesson.id,
      {
        privateFollowUp: 'SECRET_FOLLOWUP_BEHAVIOR',
      },
      tutorA,
    );

    await recordLessonAttendance(
      lesson.id,
      {
        markLessonCompleted: true,
        items: [
          {
            enrollmentId: 'enr_a1_s1',
            status: 'PRESENT',
            comprehensionRating: 5,
            parentSummaryNote: 'UNPUBLISHED_DRAFT_FEEDBACK',
            publishFeedback: false,
          },
          {
            enrollmentId: 'enr_a1_s2',
            status: 'ABSENT',
            reason: 'PEER_SECRET_ABSENCE_REASON',
            comprehensionRating: 2,
            parentSummaryNote: 'PEER_SECRET_FEEDBACK',
            publishFeedback: true,
          },
        ],
      },
      tutorA,
    );

    // Tutor A detail HAS private notes & both students
    const tutorDetail = await getTutorLessonDetail(lesson.id, tutorA);
    expect(tutorDetail?.privateNote).toBe('STRICTLY_SECRET_TUTOR_NOTE');
    expect(tutorDetail?.privateFollowUp).toBe('SECRET_FOLLOWUP_BEHAVIOR');

    // Tutor B CANNOT read Tutor A's lesson detail
    expect(await getTutorLessonDetail(lesson.id, tutorB)).toBeNull();

    // Parent-only user gets FORBIDDEN (05-022 & 05-029 boundary until Module 07 ParentLink)
    await expect(getStudentLessonDetail(lesson.id, parentOnlyUser)).rejects.toThrow(
      'FORBIDDEN',
    );

    // Student 1 sees own attendance, does NOT see privateNote, unpublished feedback, or Student 2's reason/feedback!
    const studentViewUnpublished = await getStudentLessonDetail(lesson.id, student1);
    const jsonUnpublished = JSON.stringify(studentViewUnpublished);
    expect(jsonUnpublished).not.toContain('STRICTLY_SECRET_TUTOR_NOTE');
    expect(jsonUnpublished).not.toContain('SECRET_FOLLOWUP_BEHAVIOR');
    expect(jsonUnpublished).not.toContain('UNPUBLISHED_DRAFT_FEEDBACK');
    expect(jsonUnpublished).not.toContain('PEER_SECRET_ABSENCE_REASON');
    expect(jsonUnpublished).not.toContain('PEER_SECRET_FEEDBACK');
    expect(studentViewUnpublished?.myAttendance?.comprehensionRating).toBeNull();

    // Analytics Bridge for Module 06 NEVER exposes PrivateLessonNote or unpublished feedback!
    const bridgeRowsBeforePublish = await getEnrollmentLessonAnalyticsBridge({
      ownerTutorId: tutorA.id,
      enrollmentIds: ['enr_a1_s1'],
    });
    expect(bridgeRowsBeforePublish).toHaveLength(1);
    expect(bridgeRowsBeforePublish[0]!.attendedLocalDates).toEqual(['2026-12-17']);
    expect(bridgeRowsBeforePublish[0]!.publishedFeedbackHighlights).toHaveLength(0);
    expect(JSON.stringify(bridgeRowsBeforePublish)).not.toContain(
      'STRICTLY_SECRET_TUTOR_NOTE',
    );

    // Publish Student 1 feedback -> now appears on both Student view & Analytics Bridge!
    await recordLessonAttendance(
      lesson.id,
      {
        items: [
          {
            enrollmentId: 'enr_a1_s1',
            status: 'PRESENT',
            comprehensionRating: 5,
            parentSummaryNote: 'PUBLISHED_SAFE_FEEDBACK',
            publishFeedback: true,
          },
        ],
      },
      tutorA,
    );

    const studentViewPublished = await getStudentLessonDetail(lesson.id, student1);
    expect(studentViewPublished?.myAttendance?.comprehensionRating).toBe(5);
    expect(studentViewPublished?.myAttendance?.publishedSummaryNote).toBe(
      'PUBLISHED_SAFE_FEEDBACK',
    );

    const bridgeRowsAfterPublish = await getEnrollmentLessonAnalyticsBridge({
      ownerTutorId: tutorA.id,
      enrollmentIds: ['enr_a1_s1'],
    });
    expect(bridgeRowsAfterPublish[0]!.publishedFeedbackHighlights).toHaveLength(1);
    expect(
      bridgeRowsAfterPublish[0]!.publishedFeedbackHighlights[0]!.parentSummaryNote,
    ).toBe('PUBLISHED_SAFE_FEEDBACK');

    // CSV Export: UTF-8 BOM, nosniff, private no-store, and formula injection neutralized ('=CMD...)
    currentAuthStatus = {
      status: 'authenticated',
      session: {
        user: tutorA,
        expiresAt: new Date(Date.now() + 86400_000).toISOString(),
      },
    };
    const csvRes = await exportCsvGet(
      new Request('http://localhost:3000/api/v1/lessons/export'),
    );
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(csvRes.headers.get('Cache-Control')).toBe('private, no-store, max-age=0');
    const csvBuffer = Buffer.from(await csvRes.arrayBuffer());
    expect(csvBuffer.subarray(0, 3).equals(Buffer.from([0xef, 0xbb, 0xbf]))).toBe(true);
    const csvText = csvBuffer.subarray(3).toString('utf8');
    expect(csvText).toContain(`"'=CMD(""calc"") Formula Injection Lesson"`);

    // CSRF 403 on cross-origin POST mutation
    const csrfRes = await createLessonPost(
      new Request('http://localhost:3000/api/v1/lessons', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: 'https://evil-attacker.example',
          host: 'localhost:3000',
        },
        body: JSON.stringify({ title: 'CSRF', classId: 'cls_a1' }),
      }),
    );
    expect(csrfRes.status).toBe(403);
  });
});
