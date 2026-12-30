import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthStatus, UserDTO } from '@/modules/accounts/contracts/auth-contract';

vi.mock('server-only', () => ({}));

function createInMemoryReportsDb() {
  let seq = 4000;
  const nextId = (prefix: string) => `${prefix}_${++seq}`;

  const users = new Map<string, any>();
  const classes = new Map<string, any>();
  const profiles = new Map<string, any>();
  const enrollments = new Map<string, any>();

  const lessons = new Map<string, any>();
  const attendances = new Map<string, any>();
  const parentFeedbacks = new Map<string, any>();
  const privateNotes = new Map<string, any>();

  const assignments = new Map<string, any>();
  const assignmentVersions = new Map<string, any>();
  const assignmentTargets = new Map<string, any>();
  const assignmentExtensions = new Map<string, any>();
  const submissions = new Map<string, any>();
  const submissionAnswers = new Map<string, any>();

  const materials = new Map<string, any>();
  const materialShares = new Map<string, any>();
  const materialViewLogs = new Map<string, any>();
  const flashcardSets = new Map<string, any>();
  const flashcardItems = new Map<string, any>();

  const learningGoals = new Map<string, any>();
  const studyActivityDays = new Map<string, any>();
  const reports = new Map<string, any>();
  const reportVersions = new Map<string, any>();
  const reportRecipients = new Map<string, any>();
  const auditEvents: any[] = [];
  const outboxEvents: any[] = [];

  const hydrateEnrollment = (e: any) => ({
    ...e,
    class: classes.get(e.classId) ?? null,
    studentProfile: profiles.get(e.studentProfileId) ?? null,
  });

  const hydrateReport = (r: any, include: any) => {
    if (!r) return null;
    const cls = classes.get(r.classId) ?? null;
    const sp = profiles.get(r.studentProfileId) ?? null;
    let versions: any[] = [];
    if (include?.versions) {
      versions = Array.from(reportVersions.values())
        .filter((v) => v.reportId === r.id)
        .filter((v) => {
          const recipientFilter =
            include.versions?.where?.recipients?.some?.recipientUserId;
          if (!recipientFilter) return true;
          return Array.from(reportRecipients.values()).some(
            (rec) =>
              rec.reportVersionId === v.id &&
              rec.recipientUserId === recipientFilter,
          );
        })
        .sort((a, b) => b.versionNumber - a.versionNumber)
        .map((v) => ({
          ...v,
          recipients: Array.from(reportRecipients.values())
            .filter((rec) => rec.reportVersionId === v.id)
            .filter((rec) => {
              const rf = include.versions?.include?.recipients?.where?.recipientUserId;
              return rf ? rec.recipientUserId === rf : true;
            })
            .sort((a, b) => b.deliveredAt.getTime() - a.deliveredAt.getTime())
            .map((rec) => ({
              ...rec,
              recipientUser: users.get(rec.recipientUserId) ?? null,
            })),
        }));
      if (include.versions.take) {
        versions = versions.slice(0, include.versions.take);
      }
    }
    return {
      ...r,
      class: cls,
      studentProfile: sp,
      versions,
    };
  };

  const prismaMock: any = {
    $transaction: async (fn: (tx: any) => Promise<any>) => fn(prismaMock),

    user: {
      findUnique: async ({ where }: any) => users.get(where.id) ?? null,
    },

    userPreference: {
      findUnique: async ({ where }: any) => {
        const u = users.get(where.userId);
        return u ? { timezone: u.timezone ?? 'Asia/Ho_Chi_Minh' } : null;
      },
    },

    class: {
      findUnique: async ({ where }: any) => classes.get(where.id) ?? null,
    },

    studentProfile: {
      findUnique: async ({ where }: any) => {
        const sp = profiles.get(where.id);
        if (!sp) return null;
        return {
          ...sp,
          user: sp.userId ? users.get(sp.userId) ?? null : null,
        };
      },
    },

    enrollment: {
      findUnique: async ({ where }: any) => {
        const e = enrollments.get(where.id);
        return e ? hydrateEnrollment(e) : null;
      },
      findMany: async ({ where, take }: any) => {
        const list = Array.from(enrollments.values())
          .filter((e) => {
            if (where?.status && e.status !== where.status) return false;
            if (where?.classId && e.classId !== where.classId) return false;
            if (where?.id?.in && !where.id.in.includes(e.id)) return false;
            if (where?.studentProfileId && e.studentProfileId !== where.studentProfileId) {
              return false;
            }
            const cls = classes.get(e.classId);
            if (where?.class?.ownerTutorId && cls?.ownerTutorId !== where.class.ownerTutorId) {
              return false;
            }
            if (where?.class?.status && cls?.status !== where.class.status) {
              return false;
            }
            const sp = profiles.get(e.studentProfileId);
            if (
              where?.studentProfile?.userId &&
              sp?.userId !== where.studentProfile.userId
            ) {
              return false;
            }
            return true;
          })
          .map(hydrateEnrollment);
        return typeof take === 'number' ? list.slice(0, take) : list;
      },
    },

    lesson: {
      findMany: async ({ where }: any) => {
        return Array.from(lessons.values())
          .filter((l) => {
            if (where?.classId?.in && !where.classId.in.includes(l.classId)) {
              return false;
            }
            if (where?.status && l.status !== where.status) return false;
            if (where?.scheduledStartAt?.gte && l.scheduledStartAt < where.scheduledStartAt.gte) {
              return false;
            }
            if (where?.scheduledStartAt?.lte && l.scheduledStartAt > where.scheduledStartAt.lte) {
              return false;
            }
            return true;
          })
          .map((l) => ({
            ...l,
            attendances: Array.from(attendances.values()).filter(
              (a) => a.lessonId === l.id,
            ),
            parentFeedbacks: Array.from(parentFeedbacks.values()).filter(
              (fb) =>
                fb.lessonId === l.id &&
                (where?.parentFeedbacks?.where?.isPublished === undefined ||
                  fb.isPublished === where.parentFeedbacks.where.isPublished),
            ),
          }));
      },
    },

    assignment: {
      findMany: async ({ where }: any) => {
        return Array.from(assignments.values())
          .filter((a) => {
            if (where?.classId?.in && !where.classId.in.includes(a.classId)) {
              return false;
            }
            if (where?.status && a.status !== where.status) return false;
            return true;
          })
          .map((a) => {
            const enrFilter = where?.submissions?.where?.enrollmentId?.in as
              | string[]
              | undefined;
            const subs = Array.from(submissions.values())
              .filter((s) => s.assignmentId === a.id && s.isLatest === true)
              .filter((s) => (enrFilter ? enrFilter.includes(s.enrollmentId) : true))
              .map((s) => ({
                ...s,
                version: assignmentVersions.get(s.versionId) ?? null,
                answers: Array.from(submissionAnswers.values()).filter(
                  (ans) => ans.submissionId === s.id,
                ),
              }));

            return {
              ...a,
              targets: Array.from(assignmentTargets.values()).filter(
                (t) => t.assignmentId === a.id,
              ),
              extensions: Array.from(assignmentExtensions.values()).filter(
                (ext) => ext.assignmentId === a.id,
              ),
              submissions: subs,
            };
          });
      },
    },

    materialViewLog: {
      findMany: async ({ where }: any) => {
        return Array.from(materialViewLogs.values())
          .filter((log) => {
            if (where?.viewerUserId && log.viewerUserId !== where.viewerUserId) {
              return false;
            }
            if (where?.viewedAt?.gte && log.viewedAt < where.viewedAt.gte) {
              return false;
            }
            if (where?.viewedAt?.lte && log.viewedAt > where.viewedAt.lte) {
              return false;
            }
            const mat = materials.get(log.materialId);
            if (!mat) return false;
            if (
              where?.material?.ownerTutorId &&
              mat.ownerTutorId !== where.material.ownerTutorId
            ) {
              return false;
            }
            const activeShares = Array.from(materialShares.values()).filter(
              (sh) => sh.materialId === mat.id && sh.revokedAt === null,
            );
            const shareOrFilter = where?.material?.shares?.some?.OR as
              | Array<{ targetType?: string; targetClassId?: string; targetStudentProfileId?: string }>
              | undefined;
            if (shareOrFilter && shareOrFilter.length > 0) {
              const matchesScopedShare = activeShares.some((sh) =>
                shareOrFilter.some(
                  (cond) =>
                    (!cond.targetType || sh.targetType === cond.targetType) &&
                    (!cond.targetClassId || sh.targetClassId === cond.targetClassId) &&
                    (!cond.targetStudentProfileId ||
                      sh.targetStudentProfileId === cond.targetStudentProfileId),
                ),
              );
              if (!matchesScopedShare) return false;
            }
            return activeShares.some((sh) => {
              if (sh.targetType === 'STUDENT') {
                return profiles.get(sh.targetStudentProfileId)?.userId === log.viewerUserId;
              }
              if (sh.targetType === 'CLASS') {
                return Array.from(enrollments.values()).some(
                  (e) =>
                    e.classId === sh.targetClassId &&
                    e.status === 'ACTIVE' &&
                    profiles.get(e.studentProfileId)?.userId === log.viewerUserId,
                );
              }
              return false;
            });
          })
          .map((log) => {
            const mat = materials.get(log.materialId);
            const fcSet = Array.from(flashcardSets.values()).find(
              (fc) => fc.materialId === mat.id,
            );
            const cards = fcSet
              ? Array.from(flashcardItems.values()).filter((c) => c.setId === fcSet.id)
              : [];
            return {
              ...log,
              material: {
                ...mat,
                flashcardSet: fcSet ? { ...fcSet, cards } : null,
              },
            };
          });
      },
    },

    studyActivityDay: {
      findMany: async ({ where }: any) => {
        return Array.from(studyActivityDays.values())
          .filter((d) => d.userId === where.userId)
          .sort((a, b) => a.localDate.localeCompare(b.localDate));
      },
      findUnique: async ({ where }: any) => {
        const key = `${where.userId_localDate.userId}::${where.userId_localDate.localDate}`;
        return studyActivityDays.get(key) ?? null;
      },
      create: async ({ data }: any) => {
        const row = {
          id: nextId('sad'),
          ...data,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        studyActivityDays.set(`${row.userId}::${row.localDate}`, row);
        return row;
      },
      update: async ({ where, data }: any) => {
        const existing = Array.from(studyActivityDays.values()).find(
          (d) => d.id === where.id,
        );
        const updated = {
          ...existing,
          ...data,
          activityCount:
            typeof data.activityCount?.increment === 'number'
              ? existing.activityCount + data.activityCount.increment
              : existing.activityCount,
          updatedAt: new Date(),
        };
        studyActivityDays.set(`${updated.userId}::${updated.localDate}`, updated);
        return updated;
      },
    },

    learningGoal: {
      findMany: async ({ where }: any) => {
        const ors = where?.OR ?? [];
        return Array.from(learningGoals.values())
          .filter((g) =>
            ors.some((cond: any) => {
              if (cond.ownerUserId && g.ownerUserId === cond.ownerUserId) return true;
              if (
                cond.studentProfileId?.in &&
                cond.studentProfileId.in.includes(g.studentProfileId) &&
                (!cond.createdByUserId || g.createdByUserId === cond.createdByUserId)
              ) {
                return true;
              }
              return false;
            }),
          )
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      },
      findUnique: async ({ where }: any) => {
        const g = learningGoals.get(where.id);
        if (!g) return null;
        return {
          ...g,
          studentProfile: g.studentProfileId
            ? profiles.get(g.studentProfileId) ?? null
            : null,
        };
      },
      create: async ({ data }: any) => {
        const now = new Date();
        const row = {
          id: nextId('goal'),
          ...data,
          targetValue: Number(data.targetValue),
          createdAt: now,
          updatedAt: now,
        };
        learningGoals.set(row.id, row);
        return row;
      },
      update: async ({ where, data }: any) => {
        const existing = learningGoals.get(where.id);
        const updated = {
          ...existing,
          ...data,
          ...(data.targetValue !== undefined
            ? { targetValue: Number(data.targetValue) }
            : {}),
          updatedAt: new Date(),
        };
        learningGoals.set(updated.id, updated);
        return updated;
      },
      delete: async ({ where }: any) => {
        learningGoals.delete(where.id);
        return { id: where.id };
      },
    },

    report: {
      findMany: async ({ where, include }: any) => {
        return Array.from(reports.values())
          .filter((r) => {
            if (where?.ownerTutorId && r.ownerTutorId !== where.ownerTutorId) return false;
            if (where?.enrollmentId && r.enrollmentId !== where.enrollmentId) return false;
            if (where?.classId && r.classId !== where.classId) return false;
            if (where?.studentProfileId && r.studentProfileId !== where.studentProfileId) {
              return false;
            }
            if (where?.periodType && r.periodType !== where.periodType) return false;
            if (where?.status && r.status !== where.status) return false;
            if (where?.versions?.some?.recipients?.some?.recipientUserId) {
              const uid = where.versions.some.recipients.some.recipientUserId;
              const matched = Array.from(reportVersions.values()).some(
                (v) =>
                  v.reportId === r.id &&
                  Array.from(reportRecipients.values()).some(
                    (rec) =>
                      rec.reportVersionId === v.id && rec.recipientUserId === uid,
                  ),
              );
              if (!matched) return false;
            }
            return true;
          })
          .map((r) => hydrateReport(r, include ?? {}));
      },
      findUnique: async ({ where, include }: any) => {
        if (where.id) {
          const r = reports.get(where.id);
          return hydrateReport(r, include);
        }
        const u = where.enrollmentId_periodType_periodStart_periodEnd;
        if (u) {
          const found = Array.from(reports.values()).find(
            (r) =>
              r.enrollmentId === u.enrollmentId &&
              r.periodType === u.periodType &&
              r.periodStart.getTime() === u.periodStart.getTime() &&
              r.periodEnd.getTime() === u.periodEnd.getTime(),
          );
          return found ? { id: found.id } : null;
        }
        return null;
      },
      create: async ({ data, include }: any) => {
        const now = new Date();
        const row = {
          id: nextId('rep'),
          publishedAt: null,
          archivedAt: null,
          ...data,
          createdAt: now,
          updatedAt: now,
        };
        reports.set(row.id, row);
        return hydrateReport(row, include);
      },
      update: async ({ where, data, include }: any) => {
        const existing = reports.get(where.id);
        const updated = {
          ...existing,
          ...data,
          updatedAt: new Date(),
        };
        reports.set(updated.id, updated);
        return hydrateReport(updated, include);
      },
    },

    reportVersion: {
      create: async ({ data }: any) => {
        const row = {
          id: nextId('repv'),
          ...data,
        };
        reportVersions.set(row.id, row);
        return row;
      },
    },

    reportRecipient: {
      create: async ({ data }: any) => {
        const row = {
          id: nextId('repr'),
          firstOpenedAt: null,
          ...data,
        };
        reportRecipients.set(row.id, row);
        return row;
      },
      findUnique: async ({ where }: any) => {
        if (where.id) {
          return reportRecipients.get(where.id) ?? null;
        }
        const comp = where.reportVersionId_recipientUserId;
        if (comp) {
          const found = Array.from(reportRecipients.values()).find(
            (rec) =>
              rec.reportVersionId === comp.reportVersionId &&
              rec.recipientUserId === comp.recipientUserId,
          );
          if (!found) return null;
          const ver = reportVersions.get(found.reportVersionId);
          return {
            ...found,
            reportVersion: ver
              ? {
                  ...ver,
                  report: reports.get(ver.reportId) ?? null,
                }
              : null,
          };
        }
        return null;
      },
      updateMany: async ({ where, data }: any) => {
        const rec = reportRecipients.get(where.id);
        if (!rec) return { count: 0 };
        if (where.firstOpenedAt === null && rec.firstOpenedAt !== null) {
          return { count: 0 };
        }
        reportRecipients.set(rec.id, { ...rec, ...data });
        return { count: 1 };
      },
    },

    auditEvent: {
      create: async ({ data }: any) => {
        const row = { id: nextId('aud'), ...data, createdAt: new Date() };
        auditEvents.push(row);
        return row;
      },
    },

    parentLink: {
      findMany: async () => [],
    },

    outboxEvent: {
      create: async ({ data }: any) => {
        const row = { id: nextId('out'), status: 'PENDING', ...data, createdAt: new Date() };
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
      lessons,
      attendances,
      parentFeedbacks,
      privateNotes,
      assignments,
      assignmentVersions,
      submissions,
      submissionAnswers,
      materials,
      materialShares,
      materialViewLogs,
      flashcardSets,
      flashcardItems,
      studyActivityDays,
      reports,
      reportVersions,
      reportRecipients,
      auditEvents,
      outboxEvents,
    },
  };
}

let currentDb = createInMemoryReportsDb();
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
  archivePeriodicReportAction,
  createLearningGoalAction,
  createPeriodicReportAction,
  deleteLearningGoalAction,
  generateZaloReportDraftAction,
  markStudentReportOpenedAction,
  publishPeriodicReportAction,
  updateLearningGoalAction,
  updatePeriodicReportDraftAction,
} from '../actions';
import {
  getClassAnalyticsDetailQuery,
  getStudentClassProgressAndReportsQuery,
  getStudentPersonalProgressBundleQuery,
  getStudentPublishedReportDetailQuery,
  getTutorAnalyticsOverviewQuery,
  getTutorPeriodicReportDetailQuery,
  getTutorStudentAnalyticsDetailQuery,
  listTutorPeriodicReportsQuery,
} from '../queries';
import { GET as getAnalyticsRoute } from '@/app/api/v1/reports/analytics/route';
import { GET as getStudentClassProgressRoute } from '@/app/api/v1/reports/student/class/[classId]/route';
import { GET as getStudentProgressRoute } from '@/app/api/v1/reports/student/progress/route';
import { POST as postGoalRoute } from '@/app/api/v1/reports/goals/route';
import { POST as openStudentReportVersionRoute } from '@/app/api/v1/reports/student/versions/[versionId]/open/route';
import { GET as exportCsvRoute } from '@/app/api/v1/reports/export/route';
import { parentService } from '@/services/api-client';

function makeUser(
  id: string,
  name: string,
  roles: Array<'tutor' | 'student' | 'parent'>,
  timezone = 'Asia/Ho_Chi_Minh',
): UserDTO & { timezone: string } {
  return {
    id,
    email: `${id}@example.com`,
    name,
    username: id,
    roles,
    authMethods: ['password'],
    onboardingStatus: 'COMPLETE',
    activeWorkspace: roles[0] ?? null,
    timezone,
  };
}

function daysAgo(days: number): Date {
  return new Date(Date.now() - days * 86_400_000);
}

describe('Module 06 — Learning Analytics, Goals, Streaks & Periodic Reports', () => {
  const tutorA = makeUser('tutor_a', 'Cô Minh Anh', ['tutor']);
  const tutorB = makeUser('tutor_b', 'Thầy Bảo', ['tutor']);
  const studentA = makeUser('stu_a', 'Minh Khôi', ['student'], 'Asia/Ho_Chi_Minh');
  const studentRisk = makeUser('stu_risk', '=HYPERLINK("http://evil.com","An")', ['student'], 'Asia/Ho_Chi_Minh');
  const studentB = makeUser('stu_b', 'Student Other', ['student']);
  const parentUser = makeUser('par_1', 'Phụ huynh Lan', ['parent']);

  beforeEach(() => {
    currentDb = createInMemoryReportsDb();
    currentActor = null;
    vi.unstubAllEnvs();

    const { state } = currentDb;
    state.users.set(tutorA.id, tutorA);
    state.users.set(tutorB.id, tutorB);
    state.users.set(studentA.id, studentA);
    state.users.set(studentRisk.id, studentRisk);
    state.users.set(studentB.id, studentB);
    state.users.set(parentUser.id, parentUser);

    state.classes.set('cls_1', {
      id: 'cls_1',
      ownerTutorId: tutorA.id,
      name: 'IELTS Intensive',
      subject: 'ENGLISH',
      status: 'ACTIVE',
    });
    state.classes.set('cls_b', {
      id: 'cls_b',
      ownerTutorId: tutorB.id,
      name: 'Tutor B Class',
      subject: 'ENGLISH',
      status: 'ACTIVE',
    });

    state.profiles.set('sp_a', {
      id: 'sp_a',
      ownerTutorId: tutorA.id,
      userId: studentA.id,
      fullName: 'Minh Khôi',
    });
    state.profiles.set('sp_risk', {
      id: 'sp_risk',
      ownerTutorId: tutorA.id,
      userId: studentRisk.id,
      fullName: '=HYPERLINK("http://evil.com","An")',
    });
    state.profiles.set('sp_no_acc', {
      id: 'sp_no_acc',
      ownerTutorId: tutorA.id,
      userId: null,
      fullName: 'Offline Learner',
    });

    state.enrollments.set('enr_a', {
      id: 'enr_a',
      classId: 'cls_1',
      studentProfileId: 'sp_a',
      status: 'ACTIVE',
      joinedAt: daysAgo(60),
    });
    state.enrollments.set('enr_risk', {
      id: 'enr_risk',
      classId: 'cls_1',
      studentProfileId: 'sp_risk',
      status: 'ACTIVE',
      joinedAt: daysAgo(60),
    });
    state.enrollments.set('enr_no_acc', {
      id: 'enr_no_acc',
      classId: 'cls_1',
      studentProfileId: 'sp_no_acc',
      status: 'ACTIVE',
      joinedAt: daysAgo(30),
    });

    // Lessons & Attendance + PrivateLessonNote + Unpublished vs Published ParentFeedback
    for (let i = 1; i <= 3; i++) {
      const lessonId = `les_${i}`;
      const start = daysAgo(i);
      state.lessons.set(lessonId, {
        id: lessonId,
        classId: 'cls_1',
        title: `Listening & Speaking ${i}`,
        scheduledStartAt: start,
        scheduledEndAt: new Date(start.getTime() + 90 * 60_000),
        actualStartedAt: start,
        actualEndedAt: new Date(start.getTime() + 90 * 60_000),
        timezone: 'Asia/Ho_Chi_Minh',
        status: 'COMPLETED',
        taughtSummary: `Summary ${i}`,
        topicsToReview: ['linking words'],
      });
      state.privateNotes.set(`pnote_${i}`, {
        id: `pnote_${i}`,
        lessonId,
        noteText: `SECRET_PRIVATE_NOTE_${i}`,
      });
      state.attendances.set(`att_a_${i}`, {
        id: `att_a_${i}`,
        lessonId,
        enrollmentId: 'enr_a',
        status: 'PRESENT',
      });
      state.attendances.set(`att_r_${i}`, {
        id: `att_r_${i}`,
        lessonId,
        enrollmentId: 'enr_risk',
        status: i <= 2 ? 'ABSENT' : 'PRESENT',
      });
    }

    state.parentFeedbacks.set('fb_pub', {
      id: 'fb_pub',
      lessonId: 'les_1',
      enrollmentId: 'enr_a',
      comprehensionRating: 5,
      participationRating: 5,
      parentSummaryNote: 'PUBLIC_FEEDBACK_HIGHLIGHT',
      individualTopicsToReview: ['pronunciation'],
      isPublished: true,
    });
    state.parentFeedbacks.set('fb_unpub', {
      id: 'fb_unpub',
      lessonId: 'les_2',
      enrollmentId: 'enr_a',
      comprehensionRating: 2,
      participationRating: 2,
      parentSummaryNote: 'UNPUBLISHED_SECRET_FEEDBACK',
      individualTopicsToReview: [],
      isPublished: false,
    });

    // Assignments: a1 (published & graded), a2 (ungraded/unpublished -> must not turn into 0!), a3 (overdue missed by risk)
    state.assignments.set('asg_1', {
      id: 'asg_1',
      ownerTutorId: tutorA.id,
      classId: 'cls_1',
      title: 'IELTS Skill Mix 1',
      targetScope: 'CLASS',
      status: 'PUBLISHED',
      dueAt: daysAgo(2),
      gradesPublishedAt: daysAgo(1),
    });
    state.assignmentVersions.set('asgv_1', {
      id: 'asgv_1',
      assignmentId: 'asg_1',
      questionsSnapshot: [
        { id: 'q_list', questionType: 'LISTENING', points: 10 },
        { id: 'q_write', questionType: 'WRITING', points: 10 },
        {
          id: 'q_fc',
          questionType: 'FLASHCARD',
          points: 5,
          metadata: {
            flashcardItems: [
              { id: 'fc_1', term: 'Ephemeral' },
              { id: 'fc_2', term: 'Ubiquitous' },
            ],
          },
        },
      ],
    });

    state.submissions.set('sub_a1', {
      id: 'sub_a1',
      assignmentId: 'asg_1',
      versionId: 'asgv_1',
      enrollmentId: 'enr_a',
      studentProfileId: 'sp_a',
      isLatest: true,
      timingStatus: 'ON_TIME',
      gradingStatus: 'GRADED',
      submittedAt: daysAgo(2),
      totalScore: 20,
      maxPoints: 25,
      overallFeedback: 'Great listening & flashcards',
      gradePublishedAt: daysAgo(1),
    });
    state.submissionAnswers.set('ans_1', {
      id: 'ans_1',
      submissionId: 'sub_a1',
      questionId: 'q_list',
      answerPayload: {},
      awardedScore: 9,
      maxPoints: 10,
    });
    state.submissionAnswers.set('ans_2', {
      id: 'ans_2',
      submissionId: 'sub_a1',
      questionId: 'q_write',
      answerPayload: {},
      awardedScore: 7,
      maxPoints: 10,
    });
    state.submissionAnswers.set('ans_3', {
      id: 'ans_3',
      submissionId: 'sub_a1',
      questionId: 'q_fc',
      answerPayload: { flashcardCompletedIds: ['fc_1', 'fc_2'] },
      awardedScore: 4,
      maxPoints: 5,
    });

    // asg_2: studentA submitted UNGRADED & NOT published -> score MUST remain 80% (only asg_1), and sp_no_acc stays null (not 0)!
    state.assignments.set('asg_2', {
      id: 'asg_2',
      ownerTutorId: tutorA.id,
      classId: 'cls_1',
      title: 'Pending Speaking Essay',
      targetScope: 'CLASS',
      status: 'PUBLISHED',
      dueAt: daysAgo(1),
      gradesPublishedAt: null,
    });
    state.assignmentVersions.set('asgv_2', {
      id: 'asgv_2',
      assignmentId: 'asg_2',
      questionsSnapshot: [{ id: 'q_sp', questionType: 'SPEAKING', points: 10 }],
    });
    state.submissions.set('sub_a2', {
      id: 'sub_a2',
      assignmentId: 'asg_2',
      versionId: 'asgv_2',
      enrollmentId: 'enr_a',
      studentProfileId: 'sp_a',
      isLatest: true,
      timingStatus: 'ON_TIME',
      gradingStatus: 'UNGRADED',
      submittedAt: new Date(),
      totalScore: 0,
      maxPoints: 10,
      overallFeedback: null,
      gradePublishedAt: null,
    });

    // Shared Flashcard Set Material viewed by StudentA overlapping term "ephemeral"
    state.materials.set('mat_fc', {
      id: 'mat_fc',
      ownerTutorId: tutorA.id,
      materialType: 'FLASHCARD_SET',
      title: 'Core Academic Vocab',
    });
    state.materialShares.set('sh_1', {
      id: 'sh_1',
      materialId: 'mat_fc',
      targetType: 'CLASS',
      targetClassId: 'cls_1',
      revokedAt: null,
    });
    state.flashcardSets.set('fcs_1', {
      id: 'fcs_1',
      materialId: 'mat_fc',
    });
    state.flashcardItems.set('fci_1', {
      id: 'fci_1',
      setId: 'fcs_1',
      term: '  ephemeral ',
    });
    state.materialViewLogs.set('mvl_1', {
      id: 'mvl_1',
      materialId: 'mat_fc',
      viewerUserId: studentA.id,
      viewedAt: new Date(),
    });
  });

  it('Scenario 1: computes class/student analytics, preserves null !== 0 for ungraded work, and detects at-risk students', async () => {
    currentActor = tutorA;

    const overview = await getTutorAnalyticsOverviewQuery();
    expect(overview.totalActiveClasses).toBe(1);
    expect(overview.totalActiveStudents).toBe(3);
    expect(overview.totalPendingGrading).toBe(1);
    expect(overview.overallAverageScorePercent).toBe(80);

    const rowA = overview.students.find((s) => s.studentProfileId === 'sp_a')!;
    expect(rowA.averagePublishedScorePercent).toBe(80);
    expect(rowA.homeworkCompletionRatePercent).toBe(100);
    expect(rowA.attendanceRatePercent).toBe(100);
    expect(rowA.vocabularyLearnedCount).toBe(2); // "ephemeral" deduplicated + "ubiquitous"
    expect(rowA.isAtRisk).toBe(false);

    // Offline learner has 0 published grades -> null, NEVER coerced to 0
    const rowNoAcc = overview.students.find(
      (s) => s.studentProfileId === 'sp_no_acc',
    )!;
    expect(rowNoAcc.averagePublishedScorePercent).toBeNull();
    expect(rowNoAcc.missingHomeworkCount).toBe(2);

    // At-risk learner missed both past-due homeworks and had 2 unexcused absences
    const riskAlert = overview.atRiskAlerts.find(
      (a) => a.studentProfileId === 'sp_risk',
    )!;
    expect(riskAlert).toBeDefined();
    expect(riskAlert.riskReasons).toEqual(
      expect.arrayContaining([
        'FREQUENT_MISSED_HOMEWORK',
        'LOW_HOMEWORK_COMPLETION',
        'FREQUENT_ABSENCES',
        'LOW_ATTENDANCE_RATE',
      ]),
    );

    const classDetail = await getClassAnalyticsDetailQuery('cls_1');
    expect(classDetail?.skillBreakdown.find((s) => s.skill === 'LISTENING')?.accuracyPercent).toBe(90);
    expect(classDetail?.skillBreakdown.find((s) => s.skill === 'WRITING')?.accuracyPercent).toBe(70);
    expect(classDetail?.skillBreakdown.find((s) => s.skill === 'GRAMMAR_VOCAB')?.accuracyPercent).toBe(80);
    expect(classDetail?.skillBreakdown.find((s) => s.skill === 'SPEAKING')?.accuracyPercent).toBeNull();
  });

  it('Scenario 2: computes student personal progress bundle, W/M/Y comparisons, deduplicated vocab, timezone streak & goals CRUD', async () => {
    currentActor = tutorA;
    const tutorGoalRes = await createLearningGoalAction({
      studentProfileId: 'sp_a',
      title: 'Reach 85% Average',
      metricType: 'AVERAGE_SCORE',
      targetValue: 85,
    });
    expect(tutorGoalRes.success).toBe(true);
    if (!tutorGoalRes.success) throw new Error('Expected tutor goal creation');

    currentActor = studentA;
    const bundle = await getStudentPersonalProgressBundleQuery();

    expect(bundle.vocabularyLearnedCount).toBe(2);
    expect(bundle.averagePublishedScorePercent).toBe(80);
    expect(bundle.attendanceRatePercent).toBe(100);
    expect(bundle.periodComparisons.WEEK.completedLessonsCount).toBeGreaterThanOrEqual(3);
    expect(bundle.periodComparisons.MONTH.window).toBe('MONTH');
    expect(bundle.periodComparisons.YEAR.window).toBe('YEAR');
    expect(bundle.gradeHistory).toHaveLength(1);
    expect(bundle.timeline.some((t) => t.kind === 'GRADE_PUBLISHED')).toBe(true);
    expect(bundle.timeline.some((t) => t.kind === 'LESSON_ATTENDED')).toBe(true);

    // Timezone-aware streak: attended days -1, -2, -3 and submitted today -> 4-day streak!
    expect(bundle.streak.timezone).toBe('Asia/Ho_Chi_Minh');
    expect(bundle.streak.todayActive).toBe(true);
    expect(bundle.streak.currentStreakDays).toBe(4);
    expect(bundle.streak.longestStreakDays).toBe(4);

    // Tutor goal visible to student, student cannot edit or delete tutor goal
    const forbiddenUpdate = await updateLearningGoalAction(tutorGoalRes.data.id, {
      title: 'Hack Goal',
    });
    expect(forbiddenUpdate).toMatchObject({ success: false, errorCode: 'FORBIDDEN' });

    const forbiddenDelete = await deleteLearningGoalAction(tutorGoalRes.data.id);
    expect(forbiddenDelete).toMatchObject({ success: false, errorCode: 'FORBIDDEN' });

    // Student creates personal vocabulary goal & auto-completes (2 >= 2)
    const studentGoalRes = await createLearningGoalAction({
      title: 'Learn 2 Words',
      metricType: 'VOCABULARY_COUNT',
      targetValue: 2,
    });
    expect(studentGoalRes.success).toBe(true);
    if (studentGoalRes.success) {
      expect(studentGoalRes.data.currentValue).toBe(2);
      expect(studentGoalRes.data.progressPercent).toBe(100);
      expect(studentGoalRes.data.status).toBe('COMPLETED');

      const updatedGoal = await updateLearningGoalAction(studentGoalRes.data.id, {
        targetValue: 5,
      });
      expect(updatedGoal.success).toBe(true);
      if (updatedGoal.success) {
        expect(updatedGoal.data.status).toBe('ACTIVE');
        expect(updatedGoal.data.progressPercent).toBe(40);
      }

      const deletedGoal = await deleteLearningGoalAction(studentGoalRes.data.id);
      expect(deletedGoal).toEqual({ success: true, data: { id: studentGoalRes.data.id } });
    }
  });

  it('Scenario 3: periodic report draft, unique constraint, atomic v1->v2 publishing, outbox & one-time firstOpenedAt', async () => {
    currentActor = tutorA;
    const periodStart = daysAgo(7).toISOString();
    const periodEnd = new Date().toISOString();

    const createdRes = await createPeriodicReportAction({
      enrollmentId: 'enr_a',
      periodType: 'WEEKLY',
      periodStart,
      periodEnd,
      strengths: 'Sharp listening comprehension',
      areasForImprovement: 'More academic vocabulary usage',
      tutorComments: 'Solid weekly progress overall.',
      recommendedNextGoals: ['Practice 15 flashcards/day'],
    });
    expect(createdRes.success).toBe(true);
    if (!createdRes.success) throw new Error('Expected report creation');

    expect(createdRes.data.status).toBe('DRAFT');
    expect(createdRes.data.currentVersionNumber).toBe(0);
    expect(createdRes.data.parentSharingBlockedReason).toBe('PARENT_LINK_MODULE_07_PENDING');

    // Unique period conflict check
    const dupRes = await createPeriodicReportAction({
      enrollmentId: 'enr_a',
      periodType: 'WEEKLY',
      periodStart,
      periodEnd,
      tutorComments: 'Duplicate attempt',
    });
    expect(dupRes).toMatchObject({
      success: false,
      errorCode: 'REPORT_ALREADY_EXISTS_FOR_PERIOD',
    });

    // Publish v1
    const pub1 = await publishPeriodicReportAction(createdRes.data.id, {
      shareWithLinkedStudent: true,
    });
    expect(pub1.success).toBe(true);
    if (!pub1.success) throw new Error('Expected publish v1');
    expect(pub1.data.status).toBe('PUBLISHED');
    expect(pub1.data.currentVersionNumber).toBe(1);
    expect(pub1.data.versions).toHaveLength(1);
    expect(pub1.data.versions[0]?.snapshot.narrative.tutorComments).toBe(
      'Solid weekly progress overall.',
    );
    expect(
      currentDb.state.outboxEvents.some(
        (ev) => ev.topic === 'REPORT_VERSION_PUBLISHED' && ev.aggregateId === pub1.data.versions[0]?.id,
      ),
    ).toBe(true);

    // Edit draft & publish v2; v1 snapshot must stay immutable
    const editRes = await updatePeriodicReportDraftAction(createdRes.data.id, {
      tutorComments: 'Updated weekly review with action items.',
      refreshAggregatedMetrics: true,
    });
    expect(editRes.success).toBe(true);

    const pub2 = await publishPeriodicReportAction(createdRes.data.id, {
      shareWithLinkedStudent: true,
    });
    expect(pub2.success).toBe(true);
    if (!pub2.success) throw new Error('Expected publish v2');
    expect(pub2.data.currentVersionNumber).toBe(2);
    expect(pub2.data.versions).toHaveLength(2);
    const v2 = pub2.data.versions.find((v) => v.versionNumber === 2)!;
    const v1 = pub2.data.versions.find((v) => v.versionNumber === 1)!;
    expect(v2.snapshot.narrative.tutorComments).toBe(
      'Updated weekly review with action items.',
    );
    expect(v1.snapshot.narrative.tutorComments).toBe('Solid weekly progress overall.');

    // Student views & marks opened (one-time stamp idempotency)
    currentActor = studentA;
    const stuView = await getStudentPublishedReportDetailQuery(createdRes.data.id);
    expect(stuView?.versionNumber).toBe(2);

    const openReq = new Request(
      `http://localhost/api/v1/reports/student/versions/${v2.id}/open`,
      {
        method: 'POST',
        headers: {
          host: 'localhost',
          origin: 'http://localhost',
        },
      },
    );
    const openResp1 = await openStudentReportVersionRoute(openReq, {
      params: { versionId: v2.id },
    });
    expect(openResp1.status).toBe(200);
    const openJson1 = await openResp1.json();
    const firstStamp = openJson1.data.firstOpenedAt;
    expect(typeof firstStamp).toBe('string');

    await new Promise((r) => setTimeout(r, 15));
    const openResp2 = await markStudentReportOpenedAction(v2.id);
    expect(openResp2).toEqual({
      success: true,
      data: { firstOpenedAt: firstStamp },
    });

    // Archive report blocks subsequent edits & publishes
    currentActor = tutorA;
    const archived = await archivePeriodicReportAction(createdRes.data.id);
    expect(archived).toEqual({ success: true, data: { id: createdRes.data.id } });

    const editArchived = await updatePeriodicReportDraftAction(createdRes.data.id, {
      tutorComments: 'After archive',
    });
    expect(editArchived).toMatchObject({ success: false, errorCode: 'REPORT_ARCHIVED' });
  });

  it('Scenario 4: blocks PrivateLessonNote/unpublished leakage, cross-tutor/parent access, CSRF, and outputs UTF-8 BOM + safe CSV', async () => {
    currentActor = tutorA;

    const overview = await getTutorAnalyticsOverviewQuery();
    const reports = await listTutorPeriodicReportsQuery();
    expect(reports).toEqual([]);

    const createdRes = await createPeriodicReportAction({
      enrollmentId: 'enr_a',
      periodType: 'MONTHLY',
      periodStart: daysAgo(30).toISOString(),
      periodEnd: new Date().toISOString(),
      tutorComments: 'Monthly check',
      publishNow: true,
    });
    expect(createdRes.success).toBe(true);
    if (!createdRes.success) throw new Error('Expected report');

    const serialized = JSON.stringify({ overview, report: createdRes.data });
    expect(serialized).not.toContain('SECRET_PRIVATE_NOTE');
    expect(serialized).not.toContain('UNPUBLISHED_SECRET_FEEDBACK');
    expect(serialized).toContain('PUBLIC_FEEDBACK_HIGHLIGHT');
    expect(serialized.toLowerCase()).not.toContain('tuition');

    // Tutor B cross-tenant isolation
    currentActor = tutorB;
    await expect(getClassAnalyticsDetailQuery('cls_1')).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    await expect(getTutorStudentAnalyticsDetailQuery('sp_a')).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    await expect(getTutorPeriodicReportDetailQuery(createdRes.data.id)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });

    // Student B cannot open Student A report
    currentActor = studentB;
    expect(await getStudentPublishedReportDetailQuery(createdRes.data.id)).toBeNull();
    const openB = await markStudentReportOpenedAction(
      createdRes.data.versions[0]!.id,
    );
    expect(openB).toMatchObject({ success: false, errorCode: 'REPORT_NOT_FOUND' });

    // Parent boundary check
    currentActor = parentUser;
    const parentAnalyticsResp = await getAnalyticsRoute(
      new Request('http://localhost/api/v1/reports/analytics'),
    );
    expect(parentAnalyticsResp.status).toBe(403);
    const parentProgressResp = await getStudentProgressRoute(
      new Request('http://localhost/api/v1/reports/student/progress'),
    );
    expect(parentProgressResp.status).toBe(403);
    vi.stubEnv('NEXT_PUBLIC_USE_MOCK', 'false');
    await expect(parentService.getReports()).resolves.toEqual([]);

    // CSRF protection rejects mismatched Origin on POST
    currentActor = studentA;
    const csrfResp = await postGoalRoute(
      new Request('http://localhost/api/v1/reports/goals', {
        method: 'POST',
        headers: {
          host: 'localhost',
          origin: 'https://evil.example',
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          title: 'Goal',
          metricType: 'VOCABULARY_COUNT',
          targetValue: 10,
        }),
      }),
    );
    expect(csrfResp.status).toBe(403);

    // CSV export: UTF-8 BOM raw bytes, headers, and formula injection neutralized with leading apostrophe
    currentActor = tutorA;
    const csvResp = await exportCsvRoute(
      new Request('http://localhost/api/v1/reports/export?classId=cls_1'),
    );
    expect(csvResp.status).toBe(200);
    expect(csvResp.headers.get('content-type')).toBe('text/csv; charset=utf-8');
    expect(csvResp.headers.get('x-content-type-options')).toBe('nosniff');
    expect(csvResp.headers.get('cache-control')).toBe(
      'private, no-store, max-age=0',
    );

    const rawBytes = new Uint8Array(await csvResp.arrayBuffer());
    expect(rawBytes[0]).toBe(0xef);
    expect(rawBytes[1]).toBe(0xbb);
    expect(rawBytes[2]).toBe(0xbf);

    const decodedCsv = new TextDecoder('utf-8').decode(rawBytes.slice(3));
    expect(decodedCsv).toContain("'=HYPERLINK(");
  });

  it('5. authorizes getStudentClassProgressAndReportsQuery & GET /api/v1/reports/student/class/[classId] strictly for ACTIVE enrolled student with allowlisted DTO isolation', async () => {
    const { state } = currentDb;

    // Seed a second class where studentA is ALSO enrolled to verify cross-class isolation
    state.classes.set('cls_2', {
      id: 'cls_2',
      ownerTutorId: tutorA.id,
      name: 'TOEIC Speaking B1',
      subject: 'ENGLISH',
      status: 'ACTIVE',
    });
    state.enrollments.set('enr_a_cls2', {
      id: 'enr_a_cls2',
      classId: 'cls_2',
      studentProfileId: 'sp_a',
      status: 'ACTIVE',
      joinedAt: daysAgo(15),
    });

    // Tutor publishes one report for studentA in cls_1, creates a DRAFT report in cls_1,
    // publishes a report for classmate studentRisk in cls_1, and publishes a report for studentA in cls_2
    currentActor = tutorA;
    const pubCls1 = await createPeriodicReportAction({
      enrollmentId: 'enr_a',
      periodType: 'MONTHLY',
      periodStart: daysAgo(30).toISOString(),
      periodEnd: new Date().toISOString(),
      strengths: 'Accurate listening comprehension',
      areasForImprovement: 'Speaking pacing',
      tutorComments: 'APPROVED_PUBLISHED_CLASS1_COMMENT',
      recommendedNextGoals: ['Complete 3 speaking drills'],
      publishNow: true,
    });
    expect(pubCls1.success).toBe(true);
    if (!pubCls1.success) throw new Error('expected pubCls1 success');

    // Tutor edits draft fields AFTER v1 publish without publishing v2 -> must NOT leak to student
    const editedDraft = await updatePeriodicReportDraftAction(pubCls1.data.id, {
      tutorComments: 'UNPUBLISHED_DRAFT_EDIT_SECRET',
      strengths: 'UNPUBLISHED_DRAFT_STRENGTH_SECRET',
    });
    expect(editedDraft.success).toBe(true);

    // Draft-only report for studentA in cls_1 -> must NOT appear
    const draftOnlyCls1 = await createPeriodicReportAction({
      enrollmentId: 'enr_a',
      periodType: 'WEEKLY',
      periodStart: daysAgo(7).toISOString(),
      periodEnd: new Date().toISOString(),
      tutorComments: 'DRAFT_ONLY_SECRET_REPORT',
      publishNow: false,
    });
    expect(draftOnlyCls1.success).toBe(true);

    // Published report for classmate studentRisk in cls_1 -> must NOT appear
    const classmateReport = await createPeriodicReportAction({
      enrollmentId: 'enr_risk',
      periodType: 'MONTHLY',
      periodStart: daysAgo(30).toISOString(),
      periodEnd: new Date().toISOString(),
      tutorComments: 'CLASSMATE_OTHER_STUDENT_REPORT',
      publishNow: true,
    });
    expect(classmateReport.success).toBe(true);

    // Published report for studentA in cls_2 -> must NOT appear when querying cls_1
    const otherClassReport = await createPeriodicReportAction({
      enrollmentId: 'enr_a_cls2',
      periodType: 'MONTHLY',
      periodStart: daysAgo(30).toISOString(),
      periodEnd: new Date().toISOString(),
      tutorComments: 'OTHER_CLASS_CLS2_REPORT',
      publishNow: true,
    });
    expect(otherClassReport.success).toBe(true);

    // --- DENIED CASES ---
    // 1) Unauthenticated -> 401 UNAUTHENTICATED
    currentActor = null;
    await expect(getStudentClassProgressAndReportsQuery('cls_1')).rejects.toMatchObject({
      code: 'UNAUTHENTICATED',
    });
    const unauthResp = await getStudentClassProgressRoute(
      new Request('http://localhost/api/v1/reports/student/class/cls_1'),
      { params: { classId: 'cls_1' } },
    );
    expect(unauthResp.status).toBe(401);

    // 2) Non-student roles (tutor, parent) -> 403 FORBIDDEN
    currentActor = tutorA;
    await expect(getStudentClassProgressAndReportsQuery('cls_1')).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    currentActor = parentUser;
    const parentResp = await getStudentClassProgressRoute(
      new Request('http://localhost/api/v1/reports/student/class/cls_1'),
      { params: { classId: 'cls_1' } },
    );
    expect(parentResp.status).toBe(403);

    // 3) Another student NOT enrolled in cls_1 (studentB) -> 403 FORBIDDEN
    currentActor = studentB;
    await expect(getStudentClassProgressAndReportsQuery('cls_1')).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    const otherStudentResp = await getStudentClassProgressRoute(
      new Request('http://localhost/api/v1/reports/student/class/cls_1'),
      { params: { classId: 'cls_1' } },
    );
    expect(otherStudentResp.status).toBe(403);
    expect(await otherStudentResp.json()).toEqual({
      success: false,
      errorCode: 'FORBIDDEN',
    });

    // 4) StudentA querying a class they never joined (cls_b) -> 403 FORBIDDEN
    currentActor = studentA;
    await expect(getStudentClassProgressAndReportsQuery('cls_b')).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });

    // --- ALLOWED CASE ---
    currentActor = studentA;
    const data = await getStudentClassProgressAndReportsQuery('cls_1');
    expect(data.classId).toBe('cls_1');
    expect(data.className).toBe('IELTS Intensive');
    expect(data.enrollmentId).toBe('enr_a');
    expect(data.completedLessonsCount).toBe(3);
    expect(data.presentCount).toBe(3);
    expect(data.attendanceRatePercent).toBe(100);
    expect(data.publishedReports).toHaveLength(1);
    expect(data.publishedReportDetails).toHaveLength(1);
    expect(data.publishedReportDetails[0]?.id).toBe(pubCls1.data.id);
    expect(data.publishedReportDetails[0]?.tutorComments).toBe(
      'APPROVED_PUBLISHED_CLASS1_COMMENT',
    );
    expect(data.publishedReportDetails[0]?.recommendedNextGoals).toEqual([
      'Complete 3 speaking drills',
    ]);

    // Verify route GET /api/v1/reports/student/class/[classId] returns 200 + private no-store headers
    const okResp = await getStudentClassProgressRoute(
      new Request('http://localhost/api/v1/reports/student/class/cls_1'),
      { params: { classId: 'cls_1' } },
    );
    expect(okResp.status).toBe(200);
    expect(okResp.headers.get('cache-control')).toBe('private, no-store, max-age=0');
    const okJson = await okResp.json();
    expect(okJson.success).toBe(true);
    expect(okJson.data.classId).toBe('cls_1');

    // Strict allowlist & redaction assertions: zero private tutor notes, unpublished feedback/drafts, other classes, or other students
    const serialized = JSON.stringify(okJson.data);
    expect(serialized).toContain('PUBLIC_FEEDBACK_HIGHLIGHT');
    expect(serialized).toContain('APPROVED_PUBLISHED_CLASS1_COMMENT');
    expect(serialized).not.toContain('SECRET_PRIVATE_NOTE');
    expect(serialized).not.toContain('UNPUBLISHED_SECRET_FEEDBACK');
    expect(serialized).not.toContain('UNPUBLISHED_DRAFT_EDIT_SECRET');
    expect(serialized).not.toContain('UNPUBLISHED_DRAFT_STRENGTH_SECRET');
    expect(serialized).not.toContain('DRAFT_ONLY_SECRET_REPORT');
    expect(serialized).not.toContain('CLASSMATE_OTHER_STUDENT_REPORT');
    expect(serialized).not.toContain('OTHER_CLASS_CLS2_REPORT');
    expect(serialized).not.toContain('TOEIC Speaking B1');

    // 5) Once studentA's enrollment in cls_1 becomes REMOVED (no longer ACTIVE), access is immediately revoked -> 403 FORBIDDEN
    state.enrollments.set('enr_a', {
      ...state.enrollments.get('enr_a'),
      status: 'REMOVED',
    });
    await expect(getStudentClassProgressAndReportsQuery('cls_1')).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    const removedResp = await getStudentClassProgressRoute(
      new Request('http://localhost/api/v1/reports/student/class/cls_1'),
      { params: { classId: 'cls_1' } },
    );
    expect(removedResp.status).toBe(403);
  });

  it('6. generates Zalo AI report card draft (vi/en, deterministic fallback & Gemini live) with strict Tutor RBAC and zero PrivateLessonNote leakage', async () => {
    delete process.env.GEMINI_API_KEY;
    const periodInput = {
      enrollmentId: 'enr_a',
      periodType: 'MONTHLY' as const,
      periodStart: daysAgo(30).toISOString(),
      periodEnd: new Date().toISOString(),
      locale: 'vi' as const,
    };

    // Denied: unauthenticated, student, parent, and cross-tutor tutorB
    currentActor = null;
    expect(await generateZaloReportDraftAction(periodInput)).toEqual({
      success: false,
      errorCode: 'UNAUTHENTICATED',
    });

    currentActor = studentA;
    expect(await generateZaloReportDraftAction(periodInput)).toEqual({
      success: false,
      errorCode: 'FORBIDDEN',
    });

    currentActor = parentUser;
    expect(await generateZaloReportDraftAction(periodInput)).toEqual({
      success: false,
      errorCode: 'FORBIDDEN',
    });

    currentActor = tutorB;
    expect(await generateZaloReportDraftAction(periodInput)).toEqual({
      success: false,
      errorCode: 'FORBIDDEN',
    });

    // Allowed: owning tutorA generates Vietnamese Zalo report card draft (deterministic fallback)
    currentActor = tutorA;
    const viRes = await generateZaloReportDraftAction(periodInput);
    expect(viRes.success).toBe(true);
    if (!viRes.success) throw new Error('Expected vi Zalo report draft');

    expect(viRes.data.providerName).toBe('deterministic-structured');
    expect(viRes.data.enrollmentId).toBe('enr_a');
    expect(viRes.data.studentName).toBe('Minh Khôi');
    expect(viRes.data.className).toBe('IELTS Intensive');
    expect(viRes.data.subjectCode).toBe('ENGLISH');
    expect(viRes.data.completedSessionsCount).toBe(3);
    expect(viRes.data.attendanceRatePercent).toBe(100);
    expect(viRes.data.narrativeText).toContain('Quý Phụ huynh');
    expect(viRes.data.strengths.length).toBeGreaterThan(0);
    expect(viRes.data.areasForImprovement.length).toBeGreaterThan(0);
    expect(viRes.data.nextGoals.length).toBeGreaterThan(0);

    const serializedVi = JSON.stringify(viRes.data);
    expect(serializedVi).not.toContain('SECRET_PRIVATE_NOTE');
    expect(serializedVi).not.toContain('UNPUBLISHED_SECRET_FEEDBACK');

    // Allowed: English locale deterministic draft
    const enRes = await generateZaloReportDraftAction({
      ...periodInput,
      locale: 'en',
    });
    expect(enRes.success).toBe(true);
    if (enRes.success) {
      expect(enRes.data.narrativeText).toContain('Dear Parent');
      expect(enRes.data.providerName).toBe('deterministic-structured');
    }

    // Live Gemini path with PII redaction verification
    vi.stubEnv('GEMINI_API_KEY', 'test-live-gemini-key');
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        executiveSummary: 'Chuyên cần 100%, tiến bộ tốt.',
                        parentReportDraftNarrative:
                          'Dạ gia sư xin gửi Quý Phụ huynh báo cáo tháng này: con đi học đầy đủ 100% số buổi và tiếp thu bài nghe rất nhanh. Mong gia đình tiếp tục khích lệ con ôn từ vựng 10 phút mỗi tối ạ.',
                        strengths: ['Phản xạ nghe hiểu tốt và đi học đúng giờ'],
                        weaknesses: ['Cần mở rộng thêm vốn từ học thuật khi nói'],
                        recommendedNextGoals: ['Luyện nói 3 chủ đề IELTS Part 1 mỗi tuần'],
                      }),
                    },
                  ],
                },
              },
            ],
            usageMetadata: {
              promptTokenCount: 180,
              candidatesTokenCount: 140,
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );

    try {
      const liveRes = await generateZaloReportDraftAction(periodInput);
      expect(liveRes.success).toBe(true);
      if (!liveRes.success) throw new Error('Expected live Gemini Zalo draft');
      expect(liveRes.data.providerName).toBe('gemini-live');
      expect(liveRes.data.narrativeText).toContain('Quý Phụ huynh');
      expect(liveRes.data.strengths).toEqual([
        'Phản xạ nghe hiểu tốt và đi học đúng giờ',
      ]);

      // Outbound LLM payload must never leak student fullName or PrivateLessonNote
      const outboundInit = fetchSpy.mock.calls[0]?.[1];
      const outboundBody = String(outboundInit?.body ?? '');
      expect(outboundBody).not.toContain('Minh Khôi');
      expect(outboundBody).not.toContain('SECRET_PRIVATE_NOTE');
      expect(outboundBody).not.toContain('UNPUBLISHED_SECRET_FEEDBACK');
    } finally {
      fetchSpy.mockRestore();
      vi.unstubAllEnvs();
    }
  });
});
