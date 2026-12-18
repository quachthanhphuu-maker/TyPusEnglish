import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthStatus, UserDTO } from '@/modules/accounts/contracts/auth-contract';

vi.mock('server-only', () => ({}));

vi.mock('@/modules/files/server/storage-provider', () => ({
  buildPrivateObjectKey: vi.fn((...parts: string[]) => parts.join('/')),
  getPrivateStorageProvider: vi.fn(() => ({
    readObject: vi.fn(async () => Buffer.from('PARENT-PDF-CONTENT')),
    putObject: vi.fn(),
    deleteObject: vi.fn(),
  })),
}));

function createInMemoryParentsDb() {
  let seq = 5000;
  const nextId = (prefix: string) => `${prefix}_${++seq}`;

  const users = new Map<string, any>();
  const userRoles = new Map<string, any>();
  const userPreferences = new Map<string, any>();
  const tutorProfiles = new Map<string, any>();
  const classes = new Map<string, any>();
  const profiles = new Map<string, any>();
  const enrollments = new Map<string, any>();

  const materials = new Map<string, any>();
  const materialShares = new Map<string, any>();
  const attachments = new Map<string, any>();
  const flashcardSets = new Map<string, any>();
  const flashcardItems = new Map<string, any>();
  const materialViewLogs = new Map<string, any>();

  const assignments = new Map<string, any>();
  const assignmentVersions = new Map<string, any>();
  const submissions = new Map<string, any>();
  const submissionAnswers = new Map<string, any>();

  const lessons = new Map<string, any>();
  const privateNotes = new Map<string, any>();
  const attendances = new Map<string, any>();
  const attendanceHistories = new Map<string, any>();
  const parentFeedbacks = new Map<string, any>();
  const rescheduleRequests = new Map<string, any>();

  const learningGoals = new Map<string, any>();
  const studyActivityDays = new Map<string, any>();
  const reports = new Map<string, any>();
  const reportVersions = new Map<string, any>();
  const reportRecipients = new Map<string, any>();

  const parentInvitations = new Map<string, any>();
  const parentLinks = new Map<string, any>();
  const parentLinkRequests = new Map<string, any>();
  const parentLeaveRequests = new Map<string, any>();
  const parentPedagogicalNotes = new Map<string, any>();

  const auditEvents: any[] = [];
  const outboxEvents: any[] = [];

  const hydrateUser = (u: any) => {
    if (!u) return null;
    return {
      ...u,
      tutorProfile: tutorProfiles.get(u.id) ?? null,
    };
  };

  const hydrateEnrollment = (e: any) => {
    if (!e) return null;
    const cls = classes.get(e.classId);
    const sp = profiles.get(e.studentProfileId);
    return {
      ...e,
      class: cls ? { ...cls, ownerTutor: hydrateUser(users.get(cls.ownerTutorId)) } : null,
      studentProfile: sp ?? null,
    };
  };

  const hydrateParentInv = (inv: any) => {
    if (!inv) return null;
    return {
      ...inv,
      class: classes.get(inv.classId) ?? null,
      enrollment: enrollments.get(inv.enrollmentId) ?? null,
      studentProfile: profiles.get(inv.studentProfileId) ?? null,
    };
  };

  const hydrateParentLink = (link: any) => {
    if (!link) return null;
    const cls = classes.get(link.classId);
    const enr = enrollments.get(link.enrollmentId);
    const sp = profiles.get(link.studentProfileId);
    return {
      ...link,
      parentUser: users.get(link.parentUserId) ?? null,
      ownerTutor: hydrateUser(users.get(link.ownerTutorId)),
      class: cls ?? null,
      enrollment: enr ?? null,
      studentProfile: sp ?? null,
    };
  };

  const hydrateLinkRequest = (req: any) => {
    if (!req) return null;
    return {
      ...req,
      class: classes.get(req.classId) ?? null,
      enrollment: enrollments.get(req.enrollmentId) ?? null,
      studentProfile: profiles.get(req.studentProfileId) ?? null,
      parentUser: users.get(req.parentUserId) ?? null,
      invitation: parentInvitations.get(req.invitationId) ?? null,
    };
  };

  const hydrateLeaveRequest = (req: any) => {
    if (!req) return null;
    return {
      ...req,
      lesson: lessons.get(req.lessonId) ?? null,
      class: classes.get(req.classId) ?? null,
      parentLink: parentLinks.get(req.parentLinkId) ?? null,
      parentUser: users.get(req.parentUserId) ?? null,
      enrollment: hydrateEnrollment(enrollments.get(req.enrollmentId)),
    };
  };

  const hydratePedNote = (n: any) => {
    if (!n) return null;
    return {
      ...n,
      class: classes.get(n.classId) ?? null,
      authorUser: users.get(n.authorUserId) ?? null,
      enrollment: hydrateEnrollment(enrollments.get(n.enrollmentId)),
    };
  };

  const prismaMock: any = {
    $transaction: async (fn: (tx: any) => Promise<any>) => fn(prismaMock),

    user: {
      findUnique: async ({ where }: any) => {
        const u = users.get(where.id);
        return u ? { ...u, accounts: [] } : null;
      },
      update: async ({ where, data }: any) => {
        const u = users.get(where.id);
        const updated = { ...u, ...data };
        users.set(where.id, updated);
        return updated;
      },
    },

    userRole: {
      upsert: async ({ where, create }: any) => {
        const key = `${where.userId_role.userId}::${where.userId_role.role}`;
        if (!userRoles.has(key)) {
          userRoles.set(key, { id: nextId('ur'), ...create });
        }
        return userRoles.get(key);
      },
    },

    userPreference: {
      findUnique: async ({ where }: any) => userPreferences.get(where.userId) ?? null,
    },

    enrollment: {
      findUnique: async ({ where }: any) => hydrateEnrollment(enrollments.get(where.id)),
      findMany: async ({ where }: any) => {
        return Array.from(enrollments.values())
          .filter((e) => {
            if (where?.status && e.status !== where.status) return false;
            if (where?.id?.in && !where.id.in.includes(e.id)) return false;
            if (where?.classId && e.classId !== where.classId) return false;
            const sp = profiles.get(e.studentProfileId);
            if (where?.studentProfile?.userId && sp?.userId !== where.studentProfile.userId) {
              return false;
            }
            const cls = classes.get(e.classId);
            if (where?.class?.ownerTutorId && cls?.ownerTutorId !== where.class.ownerTutorId) {
              return false;
            }
            return true;
          })
          .map(hydrateEnrollment);
      },
    },

    material: {
      findUnique: async ({ where }: any) => {
        const m = materials.get(where.id);
        if (!m) return null;
        return {
          ...m,
          attachment: Array.from(attachments.values()).find((a) => a.materialId === m.id) ?? null,
          shares: Array.from(materialShares.values()).filter((s) => s.materialId === m.id),
          flashcardSet: null,
          folder: null,
          viewLogs: [],
        };
      },
      findFirst: async ({ where }: any) => {
        const m = materials.get(where.id);
        if (!m) return null;
        if (where.ownerTutorId && m.ownerTutorId !== where.ownerTutorId) return null;
        return {
          ...m,
          attachment: Array.from(attachments.values()).find((a) => a.materialId === m.id) ?? null,
          shares: Array.from(materialShares.values()).filter((s) => s.materialId === m.id),
          flashcardSet: null,
          folder: null,
          viewLogs: [],
        };
      },
    },

    materialShare: {
      findFirst: async ({ where }: any) => {
        return (
          Array.from(materialShares.values()).find((s) => {
            if (where?.materialId && s.materialId !== where.materialId) return false;
            if (where?.revokedAt === null && s.revokedAt !== null) return false;
            if (where?.OR) {
              return where.OR.some(
                (cond: any) =>
                  (cond.targetClassId?.in && cond.targetClassId.in.includes(s.targetClassId)) ||
                  (cond.targetStudentProfileId?.in &&
                    cond.targetStudentProfileId.in.includes(s.targetStudentProfileId)),
              );
            }
            return true;
          }) ?? null
        );
      },
      findMany: async ({ where }: any) => {
        return Array.from(materialShares.values())
          .filter((s) => {
            if (where?.revokedAt === null && s.revokedAt !== null) return false;
            if (where?.OR) {
              return where.OR.some(
                (cond: any) =>
                  (cond.targetClassId && s.targetClassId === cond.targetClassId) ||
                  (cond.targetStudentProfileId &&
                    s.targetStudentProfileId === cond.targetStudentProfileId),
              );
            }
            return true;
          })
          .map((s) => {
            const m = materials.get(s.materialId);
            const att = Array.from(attachments.values()).find((a) => a.materialId === m?.id) ?? null;
            return {
              ...s,
              material: m ? { ...m, attachment: att, folder: null, flashcardSet: null } : null,
            };
          });
      },
    },

    materialViewLog: {
      findMany: async () => [],
    },

    assignment: {
      findMany: async ({ where }: any) => {
        return Array.from(assignments.values())
          .filter((a) => {
            if (where?.classId?.in && !where.classId.in.includes(a.classId)) return false;
            if (where?.status && a.status !== where.status) return false;
            return true;
          })
          .map((a) => {
            const enrFilter = where?.submissions?.where?.enrollmentId?.in as string[] | undefined;
            const subs = Array.from(submissions.values())
              .filter((s) => s.assignmentId === a.id)
              .filter((s) => (enrFilter ? enrFilter.includes(s.enrollmentId) : true))
              .filter((s) =>
                where?.submissions?.where?.isLatest === undefined
                  ? true
                  : s.isLatest === where.submissions.where.isLatest,
              )
              .map((s) => ({
                ...s,
                version: assignmentVersions.get(s.versionId) ?? null,
                answers: Array.from(submissionAnswers.values()).filter(
                  (ans) => ans.submissionId === s.id,
                ),
                attachments: [],
                studentProfile: profiles.get(s.studentProfileId) ?? null,
              }));
            return {
              ...a,
              currentVersion: assignmentVersions.get(a.currentVersionId) ?? null,
              targets: [],
              extensions: [],
              submissions: subs,
            };
          });
      },
    },

    lesson: {
      findUnique: async ({ where }: any) => {
        const l = lessons.get(where.id);
        if (!l) return null;
        return {
          ...l,
          class: classes.get(l.classId) ?? null,
          attendances: Array.from(attendances.values()).filter((a) => a.lessonId === l.id),
          parentFeedbacks: Array.from(parentFeedbacks.values()).filter((f) => f.lessonId === l.id),
        };
      },
      findFirst: async ({ where }: any) => {
        const l = lessons.get(where.id);
        if (!l) return null;
        if (where.ownerTutorId && l.ownerTutorId !== where.ownerTutorId) return null;
        return {
          ...l,
          class: classes.get(l.classId) ?? null,
          attendances: Array.from(attendances.values()).filter((a) => a.lessonId === l.id),
          parentFeedbacks: Array.from(parentFeedbacks.values()).filter((f) => f.lessonId === l.id),
          rescheduleRequests: Array.from(rescheduleRequests.values()).filter(
            (r) => r.lessonId === l.id,
          ),
        };
      },
      findMany: async ({ where }: any) => {
        return Array.from(lessons.values())
          .filter((l) => {
            if (where?.classId?.in && !where.classId.in.includes(l.classId)) return false;
            if (where?.classId && typeof where.classId === 'string' && l.classId !== where.classId) {
              return false;
            }
            if (where?.status && l.status !== where.status) return false;
            return true;
          })
          .map((l) => ({
            ...l,
            attendances: Array.from(attendances.values()).filter(
              (a) =>
                a.lessonId === l.id &&
                (!where?.attendances?.where?.enrollmentId ||
                  a.enrollmentId === where.attendances.where.enrollmentId),
            ),
            parentFeedbacks: Array.from(parentFeedbacks.values()).filter(
              (f) =>
                f.lessonId === l.id &&
                (where?.parentFeedbacks?.where?.isPublished === undefined ||
                  f.isPublished === where.parentFeedbacks.where.isPublished) &&
                (!where?.parentFeedbacks?.where?.enrollmentId ||
                  f.enrollmentId === where.parentFeedbacks.where.enrollmentId),
            ),
          }));
      },
    },

    attendance: {
      findUnique: async ({ where }: any) => {
        const comp = where.lessonId_enrollmentId;
        if (!comp) return null;
        return (
          Array.from(attendances.values()).find(
            (a) => a.lessonId === comp.lessonId && a.enrollmentId === comp.enrollmentId,
          ) ?? null
        );
      },
      upsert: async ({ where, create, update }: any) => {
        const comp = where.lessonId_enrollmentId;
        const existing = Array.from(attendances.values()).find(
          (a) => a.lessonId === comp.lessonId && a.enrollmentId === comp.enrollmentId,
        );
        if (existing) {
          const updated = { ...existing, ...update, updatedAt: new Date() };
          attendances.set(existing.id, updated);
          return updated;
        }
        const created = { id: nextId('att'), ...create, createdAt: new Date(), updatedAt: new Date() };
        attendances.set(created.id, created);
        return created;
      },
    },

    attendanceHistory: {
      create: async ({ data }: any) => {
        const row = { id: nextId('atth'), ...data, changedAt: new Date() };
        attendanceHistories.set(row.id, row);
        return row;
      },
    },

    lessonRescheduleRequest: {
      findMany: async ({ where }: any) => {
        return Array.from(rescheduleRequests.values())
          .filter((r) => {
            if (where?.classId && r.classId !== where.classId) return false;
            if (where?.OR) {
              return where.OR.some(
                (c: any) =>
                  (c.requestedByUserId && r.requestedByUserId === c.requestedByUserId) ||
                  (c.studentProfileId && r.studentProfileId === c.studentProfileId),
              );
            }
            return true;
          })
          .map((r) => ({
            ...r,
            lesson: lessons.get(r.lessonId) ?? null,
            class: classes.get(r.classId) ?? null,
            requestedBy: users.get(r.requestedByUserId) ?? null,
          }));
      },
      create: async ({ data }: any) => {
        const now = new Date();
        const row = { id: nextId('res'), status: 'PENDING', ...data, createdAt: now, updatedAt: now };
        rescheduleRequests.set(row.id, row);
        return {
          ...row,
          lesson: lessons.get(row.lessonId) ?? null,
          class: classes.get(row.classId) ?? null,
          requestedBy: users.get(row.requestedByUserId) ?? null,
        };
      },
    },

    learningGoal: {
      findMany: async () => Array.from(learningGoals.values()),
    },

    studyActivityDay: {
      findMany: async () => Array.from(studyActivityDays.values()),
    },

    report: {
      findMany: async ({ where }: any) => {
        return Array.from(reports.values())
          .filter((r) => {
            if (where?.enrollmentId && r.enrollmentId !== where.enrollmentId) return false;
            if (where?.status && r.status !== where.status) return false;
            if (where?.versions?.some?.recipients?.some?.recipientUserId) {
              const uid = where.versions.some.recipients.some.recipientUserId;
              const role = where.versions.some.recipients.some.recipientRole;
              const matched = Array.from(reportVersions.values()).some(
                (v) =>
                  v.reportId === r.id &&
                  Array.from(reportRecipients.values()).some(
                    (rec) =>
                      rec.reportVersionId === v.id &&
                      rec.recipientUserId === uid &&
                      (!role || rec.recipientRole === role),
                  ),
              );
              if (!matched) return false;
            }
            return true;
          })
          .map((r) => ({
            ...r,
            class: classes.get(r.classId) ?? null,
            studentProfile: profiles.get(r.studentProfileId) ?? null,
            versions: Array.from(reportVersions.values())
              .filter((v) => v.reportId === r.id)
              .sort((a, b) => b.versionNumber - a.versionNumber)
              .map((v) => ({
                ...v,
                recipients: Array.from(reportRecipients.values()).filter(
                  (rec) => rec.reportVersionId === v.id,
                ),
              })),
          }));
      },
      findUnique: async ({ where, include }: any) => {
        if (where.enrollmentId_periodType_periodStart_periodEnd) return null;
        const r = reports.get(where.id);
        if (!r) return null;
        const versions = include?.versions
          ? Array.from(reportVersions.values())
              .filter((v) => v.reportId === r.id)
              .filter((v) => {
                const rf = include.versions?.where?.recipients?.some?.recipientUserId;
                if (!rf) return true;
                return Array.from(reportRecipients.values()).some(
                  (rec) => rec.reportVersionId === v.id && rec.recipientUserId === rf,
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
                  .map((rec) => ({
                    ...rec,
                    recipientUser: users.get(rec.recipientUserId) ?? null,
                  })),
              }))
          : [];
        return {
          ...r,
          class: classes.get(r.classId) ?? null,
          studentProfile: profiles.get(r.studentProfileId) ?? null,
          versions,
        };
      },
      create: async ({ data }: any) => {
        const now = new Date();
        const row = { id: nextId('rep'), publishedAt: null, ...data, createdAt: now, updatedAt: now };
        reports.set(row.id, row);
        return {
          ...row,
          class: classes.get(row.classId) ?? null,
          studentProfile: profiles.get(row.studentProfileId) ?? null,
          versions: [],
        };
      },
      update: async ({ where, data }: any) => {
        const existing = reports.get(where.id);
        const updated = { ...existing, ...data, updatedAt: new Date() };
        reports.set(where.id, updated);
        return updated;
      },
    },

    reportVersion: {
      create: async ({ data }: any) => {
        const row = { id: nextId('repv'), ...data };
        reportVersions.set(row.id, row);
        return row;
      },
    },

    reportRecipient: {
      create: async ({ data }: any) => {
        const row = {
          id: nextId('repr'),
          firstOpenedAt: null,
          acknowledgedAt: null,
          acknowledgmentComment: null,
          ...data,
        };
        reportRecipients.set(row.id, row);
        return row;
      },
      findUnique: async ({ where }: any) => {
        const comp = where.reportVersionId_recipientUserId;
        if (!comp) return null;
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
            ? { ...ver, report: reports.get(ver.reportId) ?? null }
            : null,
        };
      },
      update: async ({ where, data }: any) => {
        const existing = reportRecipients.get(where.id);
        const updated = { ...existing, ...data };
        reportRecipients.set(where.id, updated);
        return updated;
      },
      updateMany: async ({ where, data }: any) => {
        const existing = reportRecipients.get(where.id);
        if (!existing) return { count: 0 };
        if (where.firstOpenedAt === null && existing.firstOpenedAt !== null) {
          return { count: 0 };
        }
        reportRecipients.set(where.id, { ...existing, ...data });
        return { count: 1 };
      },
    },

    parentInvitation: {
      create: async ({ data }: any) => {
        const row = {
          id: nextId('pinv'),
          revokedAt: null,
          redeemedAt: null,
          redeemedByUserId: null,
          ...data,
          createdAt: new Date(),
        };
        parentInvitations.set(row.id, row);
        return hydrateParentInv(row);
      },
      findMany: async ({ where }: any) => {
        return Array.from(parentInvitations.values())
          .filter(
            (i) =>
              (!where?.ownerTutorId || i.ownerTutorId === where.ownerTutorId) &&
              (!where?.classId || i.classId === where.classId),
          )
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
          .map(hydrateParentInv);
      },
      findUnique: async ({ where }: any) => {
        const found = where.id
          ? parentInvitations.get(where.id)
          : Array.from(parentInvitations.values()).find(
              (i) => i.tokenHash === where.tokenHash,
            );
        return hydrateParentInv(found);
      },
      update: async ({ where, data }: any) => {
        const existing = parentInvitations.get(where.id);
        const updated = { ...existing, ...data };
        parentInvitations.set(where.id, updated);
        return updated;
      },
      updateMany: async ({ where, data }: any) => {
        const existing = parentInvitations.get(where.id);
        if (
          !existing ||
          (where.redeemedAt === null && existing.redeemedAt !== null) ||
          (where.revokedAt === null && existing.revokedAt !== null)
        ) {
          return { count: 0 };
        }
        parentInvitations.set(where.id, { ...existing, ...data });
        return { count: 1 };
      },
    },

    parentLink: {
      findUnique: async ({ where }: any) => {
        if (where.id) return hydrateParentLink(parentLinks.get(where.id));
        const comp = where.parentUserId_enrollmentId;
        if (!comp) return null;
        const found = Array.from(parentLinks.values()).find(
          (l) =>
            l.parentUserId === comp.parentUserId &&
            l.enrollmentId === comp.enrollmentId,
        );
        return hydrateParentLink(found);
      },
      findFirst: async ({ where }: any) => {
        const found = Array.from(parentLinks.values()).find((l) => {
          if (where.parentUserId && l.parentUserId !== where.parentUserId) return false;
          if (where.enrollmentId && l.enrollmentId !== where.enrollmentId) return false;
          if (where.status && l.status !== where.status) return false;
          const enr = enrollments.get(l.enrollmentId);
          const cls = classes.get(l.classId);
          if (where.enrollment?.status && enr?.status !== where.enrollment.status) return false;
          if (where.class?.status && cls?.status !== where.class.status) return false;
          return true;
        });
        return hydrateParentLink(found);
      },
      findMany: async ({ where }: any) => {
        return Array.from(parentLinks.values())
          .filter((l) => {
            if (where?.parentUserId && l.parentUserId !== where.parentUserId) return false;
            if (where?.ownerTutorId && l.ownerTutorId !== where.ownerTutorId) return false;
            if (where?.enrollmentId && l.enrollmentId !== where.enrollmentId) return false;
            if (where?.status && l.status !== where.status) return false;
            const enr = enrollments.get(l.enrollmentId);
            const cls = classes.get(l.classId);
            if (where?.enrollment?.status && enr?.status !== where.enrollment.status) return false;
            if (where?.class?.status && cls?.status !== where.class.status) return false;
            if (where?.class?.id && cls?.id !== where.class.id) return false;
            return true;
          })
          .map(hydrateParentLink);
      },
      count: async ({ where }: any) => {
        return Array.from(parentLinks.values()).filter(
          (l) =>
            l.enrollmentId === where.enrollmentId &&
            l.status === where.status &&
            l.parentUserId !== where.parentUserId?.not,
        ).length;
      },
      upsert: async ({ where, create, update }: any) => {
        const comp = where.parentUserId_enrollmentId;
        const existing = Array.from(parentLinks.values()).find(
          (l) =>
            l.parentUserId === comp.parentUserId &&
            l.enrollmentId === comp.enrollmentId,
        );
        const now = new Date();
        if (existing) {
          const updated = { ...existing, ...update, updatedAt: now };
          parentLinks.set(existing.id, updated);
          return hydrateParentLink(updated);
        }
        const created = { id: nextId('plink'), ...create, createdAt: now, updatedAt: now };
        parentLinks.set(created.id, created);
        return hydrateParentLink(created);
      },
      update: async ({ where, data }: any) => {
        const existing = parentLinks.get(where.id);
        const updated = { ...existing, ...data, updatedAt: new Date() };
        parentLinks.set(where.id, updated);
        return hydrateParentLink(updated);
      },
    },

    parentLinkRequest: {
      findUnique: async ({ where }: any) => {
        if (where.id) return hydrateLinkRequest(parentLinkRequests.get(where.id));
        const comp = where.invitationId_parentUserId;
        if (!comp) return null;
        const found = Array.from(parentLinkRequests.values()).find(
          (r) =>
            r.invitationId === comp.invitationId &&
            r.parentUserId === comp.parentUserId,
        );
        return hydrateLinkRequest(found);
      },
      findMany: async ({ where }: any) => {
        return Array.from(parentLinkRequests.values())
          .filter(
            (r) =>
              (!where?.ownerTutorId || r.ownerTutorId === where.ownerTutorId) &&
              (!where?.status || r.status === where.status),
          )
          .map(hydrateLinkRequest);
      },
      upsert: async ({ where, create, update }: any) => {
        const comp = where.invitationId_parentUserId;
        const existing = Array.from(parentLinkRequests.values()).find(
          (r) =>
            r.invitationId === comp.invitationId &&
            r.parentUserId === comp.parentUserId,
        );
        const now = new Date();
        if (existing) {
          const updated = { ...existing, ...update, updatedAt: now };
          parentLinkRequests.set(existing.id, updated);
          return hydrateLinkRequest(updated);
        }
        const created = {
          id: nextId('plreq'),
          resolvedAt: null,
          ...create,
          createdAt: now,
          updatedAt: now,
        };
        parentLinkRequests.set(created.id, created);
        return hydrateLinkRequest(created);
      },
      updateMany: async ({ where, data }: any) => {
        const existing = parentLinkRequests.get(where.id);
        if (!existing || existing.status !== where.status) return { count: 0 };
        parentLinkRequests.set(where.id, { ...existing, ...data, updatedAt: new Date() });
        return { count: 1 };
      },
    },

    parentLeaveRequest: {
      create: async ({ data }: any) => {
        const now = new Date();
        const row = {
          id: nextId('pleave'),
          tutorResponseNote: null,
          resolvedById: null,
          resolvedAt: null,
          ...data,
          createdAt: now,
          updatedAt: now,
        };
        parentLeaveRequests.set(row.id, row);
        return hydrateLeaveRequest(row);
      },
      findMany: async ({ where }: any) => {
        return Array.from(parentLeaveRequests.values())
          .filter(
            (r) =>
              (!where?.ownerTutorId || r.ownerTutorId === where.ownerTutorId) &&
              (!where?.parentLinkId || r.parentLinkId === where.parentLinkId) &&
              (!where?.status || r.status === where.status),
          )
          .map(hydrateLeaveRequest);
      },
      findUnique: async ({ where }: any) =>
        hydrateLeaveRequest(parentLeaveRequests.get(where.id)),
      updateMany: async ({ where, data }: any) => {
        const existing = parentLeaveRequests.get(where.id);
        if (!existing || existing.status !== where.status) return { count: 0 };
        parentLeaveRequests.set(where.id, { ...existing, ...data, updatedAt: new Date() });
        return { count: 1 };
      },
    },

    parentPedagogicalNote: {
      create: async ({ data }: any) => {
        const now = new Date();
        const row = {
          id: nextId('pnote'),
          tutorReply: null,
          repliedAt: null,
          ...data,
          createdAt: now,
          updatedAt: now,
        };
        parentPedagogicalNotes.set(row.id, row);
        return hydratePedNote(row);
      },
      findMany: async ({ where }: any) => {
        return Array.from(parentPedagogicalNotes.values())
          .filter(
            (n) =>
              (!where?.ownerTutorId || n.ownerTutorId === where.ownerTutorId) &&
              (!where?.parentLinkId || n.parentLinkId === where.parentLinkId) &&
              (!where?.classId || n.classId === where.classId),
          )
          .map(hydratePedNote);
      },
      findUnique: async ({ where }: any) =>
        hydratePedNote(parentPedagogicalNotes.get(where.id)),
      update: async ({ where, data }: any) => {
        const existing = parentPedagogicalNotes.get(where.id);
        const updated = { ...existing, ...data, updatedAt: new Date() };
        parentPedagogicalNotes.set(where.id, updated);
        return hydratePedNote(updated);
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
      tutorProfiles,
      classes,
      profiles,
      enrollments,
      materials,
      materialShares,
      attachments,
      assignments,
      assignmentVersions,
      submissions,
      submissionAnswers,
      lessons,
      privateNotes,
      attendances,
      attendanceHistories,
      parentFeedbacks,
      reports,
      parentInvitations,
      parentLinks,
      auditEvents,
      outboxEvents,
    },
  };
}

let currentDb = createInMemoryParentsDb();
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
  acknowledgeParentReportAction,
  createParentLeaveRequestAction,
  createParentPedagogicalNoteAction,
  createParentRescheduleRequestAction,
  issueParentInvitationAction,
  redeemParentInvitationAction,
  replyParentPedagogicalNoteAction,
  resolveParentLeaveRequestAction,
  resolveParentLinkRequestAction,
  revokeParentLinkAction,
  submitParentLinkRequestAction,
} from '../actions';
import {
  getParentChildOverviewBundleQuery,
  listParentLinkedChildrenQuery,
} from '../queries';
import { POST as postInviteRoute } from '@/app/api/v1/parents/invitations/route';
import { GET as getParentReportRoute } from '@/app/api/v1/parents/reports/[reportId]/route';
import { downloadMaterialAttachment } from '@/modules/materials/services/material-service';
import { createPeriodicReportAction } from '@/modules/reports/actions';
import { parentService } from '@/services/api-client';

function makeUser(
  id: string,
  name: string,
  email: string,
  roles: Array<'tutor' | 'student' | 'parent'>,
  emailVerified: Date | null = new Date(),
) {
  const dto: UserDTO = {
    id,
    email,
    name,
    username: id,
    roles,
    authMethods: ['password'],
    onboardingStatus: 'COMPLETE',
    activeWorkspace: roles[0] ?? null,
  };
  return {
    dto,
    dbRow: {
      id,
      name,
      email,
      username: id,
      emailVerified,
      passwordHash: 'hash',
      onboardingStatus: 'COMPLETE',
    },
  };
}

describe('Module 07 — Parent Management, Invitations & Cross-Module Unlocks', () => {
  const tutorA = makeUser('tutor_a', 'Cô Minh Anh', 'tutora@example.com', ['tutor']);
  const tutorB = makeUser('tutor_b', 'Thầy Bảo', 'tutorb@example.com', ['tutor']);
  const parent1 = makeUser('par_1', 'Mẹ Hoa', 'hoamother@example.com', ['parent']);
  const parent2 = makeUser('par_2', 'Bố Hùng', 'hungfather@example.com', ['parent']);
  const parentUnverified = makeUser(
    'par_unv',
    'Unverified User',
    'hoamother@example.com',
    ['parent'],
    null,
  );
  const parentOtherEmail = makeUser(
    'par_other',
    'Other Email',
    'wrong@example.com',
    ['parent'],
  );

  beforeEach(() => {
    currentDb = createInMemoryParentsDb();
    currentActor = null;
    vi.unstubAllEnvs();

    const { state } = currentDb;
    for (const u of [
      tutorA,
      tutorB,
      parent1,
      parent2,
      parentUnverified,
      parentOtherEmail,
    ]) {
      state.users.set(u.dto.id, u.dbRow);
    }
    state.tutorProfiles.set(tutorA.dto.id, { headline: 'IELTS 8.5 Specialist' });

    state.classes.set('cls_1', {
      id: 'cls_1',
      ownerTutorId: tutorA.dto.id,
      name: 'IELTS Intensive',
      subject: 'ENGLISH',
      status: 'ACTIVE',
    });

    // Child 1: linked account; Child 2: accountless student profile (07-007)
    state.profiles.set('sp_1', {
      id: 'sp_1',
      ownerTutorId: tutorA.dto.id,
      userId: 'stu_1',
      fullName: 'Bé Minh An',
      gradeLevel: 'Grade 8',
    });
    state.profiles.set('sp_2', {
      id: 'sp_2',
      ownerTutorId: tutorA.dto.id,
      userId: null,
      fullName: 'Bé Thảo Nhi (Offline)',
      gradeLevel: 'Grade 5',
    });

    state.enrollments.set('enr_1', {
      id: 'enr_1',
      classId: 'cls_1',
      ownerTutorId: tutorA.dto.id,
      studentProfileId: 'sp_1',
      status: 'ACTIVE',
    });
    state.enrollments.set('enr_2', {
      id: 'enr_2',
      classId: 'cls_1',
      ownerTutorId: tutorA.dto.id,
      studentProfileId: 'sp_2',
      status: 'ACTIVE',
    });

    // Shared Material (03-017)
    state.materials.set('mat_1', {
      id: 'mat_1',
      ownerTutorId: tutorA.dto.id,
      title: 'Speaking Part 2 Cue Cards',
      description: 'PDF Guide',
      materialType: 'DOCUMENT',
      subjectCode: 'ENGLISH',
      gradeLevel: '8',
      proficiencyLevel: 'INTERMEDIATE',
      tags: ['ielts'],
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    state.attachments.set('att_mat_1', {
      id: 'att_mat_1',
      materialId: 'mat_1',
      status: 'VERIFIED',
      objectKey: 'materials/mat_1.pdf',
      fileName: 'cue-cards.pdf',
      detectedMimeType: 'application/pdf',
      sizeBytes: 128,
    });
    state.materialShares.set('sh_1', {
      id: 'sh_1',
      materialId: 'mat_1',
      targetType: 'CLASS',
      targetClassId: 'cls_1',
      revokedAt: null,
    });

    // Assessments: one published score, one unpublished score (04-029 redaction)
    const now = new Date();
    const future = new Date(now.getTime() + 86_400_000);
    state.assignments.set('asg_pub', {
      id: 'asg_pub',
      ownerTutorId: tutorA.dto.id,
      classId: 'cls_1',
      currentVersionId: 'asgv_pub',
      title: 'Listening Test 1',
      subjectCode: 'ENGLISH',
      status: 'PUBLISHED',
      targetScope: 'CLASS',
      openAt: null,
      dueAt: now,
      latePolicy: 'ALLOW_LATE',
      allowResubmission: false,
      gradesPublishedAt: now,
      publishAnswerKey: true,
    });
    state.assignmentVersions.set('asgv_pub', {
      id: 'asgv_pub',
      assignmentId: 'asg_pub',
      title: 'Listening Test 1',
      instructions: null,
      totalPoints: 10,
      questionsSnapshot: [
        { id: 'q1', questionType: 'LISTENING', prompt: 'Q1', points: 10, correctAnswers: ['B'] },
      ],
      attachedMaterialSnapshots: [],
      attachments: [],
    });
    state.submissions.set('sub_pub', {
      id: 'sub_pub',
      assignmentId: 'asg_pub',
      versionId: 'asgv_pub',
      enrollmentId: 'enr_1',
      studentProfileId: 'sp_1',
      attemptNumber: 1,
      isLatest: true,
      source: 'STUDENT_ONLINE',
      timingStatus: 'ON_TIME',
      gradingStatus: 'GRADED',
      submittedAt: now,
      submissionNote: null,
      totalScore: 9,
      maxPoints: 10,
      overallFeedback: 'Excellent!',
      gradePublishedAt: now,
    });
    state.submissionAnswers.set('ans_pub', {
      id: 'ans_pub',
      submissionId: 'sub_pub',
      questionId: 'q1',
      answerPayload: { selected: 'B' },
      isCorrect: true,
      awardedScore: 9,
      maxPoints: 10,
      feedback: null,
    });

    state.assignments.set('asg_unpub', {
      id: 'asg_unpub',
      ownerTutorId: tutorA.dto.id,
      classId: 'cls_1',
      currentVersionId: 'asgv_unpub',
      title: 'Writing Essay (Ungraded)',
      subjectCode: 'ENGLISH',
      status: 'PUBLISHED',
      targetScope: 'CLASS',
      openAt: null,
      dueAt: future,
      latePolicy: 'ALLOW_LATE',
      allowResubmission: false,
      gradesPublishedAt: null,
      publishAnswerKey: true,
    });
    state.assignmentVersions.set('asgv_unpub', {
      id: 'asgv_unpub',
      assignmentId: 'asg_unpub',
      title: 'Writing Essay (Ungraded)',
      instructions: null,
      totalPoints: 20,
      questionsSnapshot: [
        { id: 'q2', questionType: 'WRITING', prompt: 'Essay', points: 20, correctAnswers: ['SECRET_ANSWER_KEY'] },
      ],
      attachedMaterialSnapshots: [],
      attachments: [],
    });
    state.submissions.set('sub_unpub', {
      id: 'sub_unpub',
      assignmentId: 'asg_unpub',
      versionId: 'asgv_unpub',
      enrollmentId: 'enr_1',
      studentProfileId: 'sp_1',
      attemptNumber: 1,
      isLatest: true,
      source: 'STUDENT_ONLINE',
      timingStatus: 'ON_TIME',
      gradingStatus: 'UNGRADED',
      submittedAt: now,
      submissionNote: null,
      totalScore: 15,
      maxPoints: 20,
      overallFeedback: 'DRAFT_HIDDEN_FEEDBACK',
      gradePublishedAt: null,
    });

    // Lesson + PrivateLessonNote + Unpublished vs Published feedback
    state.lessons.set('les_1', {
      id: 'les_1',
      ownerTutorId: tutorA.dto.id,
      classId: 'cls_1',
      occurrenceType: 'SINGLE',
      title: 'Unit 4: Pronunciation',
      scheduledStartAt: future,
      scheduledEndAt: new Date(future.getTime() + 90 * 60_000),
      timezone: 'Asia/Ho_Chi_Minh',
      status: 'SCHEDULED',
      deliveryMode: 'ONLINE',
      locationText: null,
      meetingUrl: 'https://meet.google.com/abc',
      objectives: ['Intonation'],
      taughtSummary: 'Practiced rising/falling tones',
      topicsToReview: ['stress rules'],
    });
    state.privateNotes.set('pnote_les1', {
      id: 'pnote_les1',
      lessonId: 'les_1',
      content: 'SECRET_PRIVATE_NOTE_NEVER_SHOW',
    });
    state.parentFeedbacks.set('fb_pub', {
      id: 'fb_pub',
      lessonId: 'les_1',
      enrollmentId: 'enr_1',
      comprehensionRating: 5,
      comprehensionNotes: 'Strong grasp',
      participationRating: 5,
      attitudeNotes: 'Active',
      individualTopicsToReview: [],
      parentSummaryNote: 'PUBLIC_PARENT_FEEDBACK',
      isPublished: true,
    });
    state.parentFeedbacks.set('fb_unpub', {
      id: 'fb_unpub',
      lessonId: 'les_1',
      enrollmentId: 'enr_1',
      comprehensionRating: 1,
      comprehensionNotes: 'UNPUBLISHED_HIDDEN_NOTE',
      participationRating: 1,
      attitudeNotes: null,
      individualTopicsToReview: [],
      parentSummaryNote: 'UNPUBLISHED_HIDDEN_SUMMARY',
      isPublished: false,
    });
  });

  it('Scenario 1: supports 1-parent-many-children, 1-child-many-parents, accountless profiles, DIRECT_INVITE & LINK_CODE race safety', async () => {
    currentActor = tutorA.dto;
    const directInv = await issueParentInvitationAction({
      enrollmentId: 'enr_1',
      mode: 'DIRECT_INVITE',
      recipientEmail: 'hoamother@example.com',
      relationshipLabel: 'Mother',
    });
    expect(directInv.success).toBe(true);
    if (!directInv.success) throw new Error('Expected direct invite');
    expect(directInv.data.invitation.recipientEmailMasked).toBe('ho***@example.com');

    // Unverified email & mismatched email rejected cleanly
    currentActor = parentUnverified.dto;
    const unvRes = await redeemParentInvitationAction({
      tokenOrCode: directInv.data.rawTokenOrCode,
    });
    expect(unvRes).toMatchObject({
      success: false,
      errorCode: 'EMAIL_MISSING_OR_UNVERIFIED',
    });

    currentActor = parentOtherEmail.dto;
    const misRes = await redeemParentInvitationAction({
      tokenOrCode: directInv.data.rawTokenOrCode,
    });
    expect(misRes).toMatchObject({ success: false, errorCode: 'EMAIL_MISMATCH' });

    // Concurrent single-use replay guard: only 1 wins!
    currentActor = parent1.dto;
    const [raceA, raceB] = await Promise.all([
      redeemParentInvitationAction({ tokenOrCode: directInv.data.rawTokenOrCode }),
      redeemParentInvitationAction({ tokenOrCode: directInv.data.rawTokenOrCode }),
    ]);
    expect([raceA.success, raceB.success].filter(Boolean)).toHaveLength(1);
    const failedRace = raceA.success ? raceB : raceA;
    expect(failedRace.success).toBe(false);
    expect(['LINK_ALREADY_ACTIVE', 'INVITATION_ALREADY_REDEEMED']).toContain(
      (failedRace as any).errorCode,
    );

    // 1 parent -> Child 2 (accountless student profile!) via LINK_CODE + Tutor approve
    currentActor = tutorA.dto;
    const codeInv = await issueParentInvitationAction({
      enrollmentId: 'enr_2',
      mode: 'LINK_CODE',
      relationshipLabel: 'Mother',
    });
    expect(codeInv.success).toBe(true);
    if (!codeInv.success) throw new Error('Expected link code');

    currentActor = parent1.dto;
    const reqRes = await submitParentLinkRequestAction({
      linkCode: codeInv.data.rawTokenOrCode.toLowerCase(),
      message: 'Xin liên kết tài khoản con',
    });
    expect(reqRes.success).toBe(true);
    if (!reqRes.success) throw new Error('Expected link request');

    currentActor = tutorA.dto;
    const approvedReq = await resolveParentLinkRequestAction(reqRes.data.id, {
      action: 'APPROVE',
    });
    expect(approvedReq.success).toBe(true);

    // 1 child -> 2 parents (co-parent links to enr_1)
    const coParentInv = await issueParentInvitationAction({
      enrollmentId: 'enr_1',
      mode: 'DIRECT_INVITE',
      recipientEmail: 'hungfather@example.com',
      relationshipLabel: 'Father',
    });
    expect(coParentInv.success).toBe(true);
    if (!coParentInv.success) throw new Error('Expected co-parent invite');

    currentActor = parent2.dto;
    const coLink = await redeemParentInvitationAction({
      tokenOrCode: coParentInv.data.rawTokenOrCode,
    });
    expect(coLink.success).toBe(true);

    // Parent 1 sees both children (Child 2 accountless), coParentsCount === 1, zero co-parent email leak
    currentActor = parent1.dto;
    const children = await listParentLinkedChildrenQuery();
    expect(children).toHaveLength(2);
    expect(children.find((c) => c.studentProfileId === 'sp_2')?.hasStudentAccount).toBe(
      false,
    );

    const child1Link = children.find((c) => c.studentProfileId === 'sp_1')!;
    const bundle = await getParentChildOverviewBundleQuery(child1Link.parentLinkId);
    expect(bundle?.coParentsCount).toBe(1);
    expect(JSON.stringify(bundle)).not.toContain('hungfather@example.com');
  });

  it('Scenario 2: terminates access immediately on revokeParentLink or Enrollment removal', async () => {
    currentActor = tutorA.dto;
    const inv1 = await issueParentInvitationAction({
      enrollmentId: 'enr_1',
      mode: 'DIRECT_INVITE',
      recipientEmail: 'hoamother@example.com',
    });
    const inv2 = await issueParentInvitationAction({
      enrollmentId: 'enr_2',
      mode: 'DIRECT_INVITE',
      recipientEmail: 'hoamother@example.com',
    });
    if (!inv1.success || !inv2.success) throw new Error('Expected invites');

    currentActor = parent1.dto;
    const link1 = await redeemParentInvitationAction({
      tokenOrCode: inv1.data.rawTokenOrCode,
    });
    const link2 = await redeemParentInvitationAction({
      tokenOrCode: inv2.data.rawTokenOrCode,
    });
    if (!link1.success || !link2.success) throw new Error('Expected links');

    // Revoke link1 -> immediate FORBIDDEN on next read/write
    currentActor = tutorA.dto;
    const revRes = await revokeParentLinkAction(link1.data.id);
    expect(revRes).toEqual({ success: true, data: { id: link1.data.id } });

    currentActor = parent1.dto;
    await expect(getParentChildOverviewBundleQuery(link1.data.id)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });

    // Remove student sp_2 from class (`Enrollment.status = 'REMOVED'`) -> immediate FORBIDDEN on link2 & material download!
    currentDb.state.enrollments.get('enr_2').status = 'REMOVED';
    await expect(getParentChildOverviewBundleQuery(link2.data.id)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    await expect(downloadMaterialAttachment('mat_1', parent1.dto)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
  });

  it('Scenario 3: unlocks 03-017 materials, 04-029 redacted assignments, 05-022/029 lessons & 06-023/07-023 reports', async () => {
    currentActor = tutorA.dto;
    const inv = await issueParentInvitationAction({
      enrollmentId: 'enr_1',
      mode: 'DIRECT_INVITE',
      recipientEmail: 'hoamother@example.com',
    });
    if (!inv.success) throw new Error('Expected invite');

    // Unlinked other parent is blocked from downloading material
    await expect(
      downloadMaterialAttachment('mat_1', parentOtherEmail.dto),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });

    currentActor = parent1.dto;
    const link = await redeemParentInvitationAction({
      tokenOrCode: inv.data.rawTokenOrCode,
    });
    if (!link.success) throw new Error('Expected link');

    // 03-017: Linked parent downloads shared child material!
    const downloaded = await downloadMaterialAttachment('mat_1', parent1.dto);
    expect(downloaded.buffer.toString()).toBe('PARENT-PDF-CONTENT');

    // 06-023: Publish report -> automatically delivers ReportRecipient(PARENT)
    currentActor = tutorA.dto;
    const reportRes = await createPeriodicReportAction({
      enrollmentId: 'enr_1',
      periodType: 'WEEKLY',
      periodStart: new Date(Date.now() - 7 * 86_400_000).toISOString(),
      periodEnd: new Date().toISOString(),
      tutorComments: 'Good progress in Unit 4',
      publishNow: true,
    });
    expect(reportRes.success).toBe(true);
    if (!reportRes.success) throw new Error('Expected published report');
    const latestVer = reportRes.data.versions[0]!;
    expect(
      latestVer.recipients.some(
        (r) => r.recipientUserId === parent1.dto.id && r.recipientRole === 'PARENT',
      ),
    ).toBe(true);

    // 07-010..018 + 07-023: Parent portal bundle & report read/acknowledge
    currentActor = parent1.dto;
    const bundle = await getParentChildOverviewBundleQuery(link.data.id);
    expect(bundle).not.toBeNull();
    expect(bundle!.sharedMaterials.some((m) => m.id === 'mat_1')).toBe(true);
    expect(bundle!.gradeHistory).toHaveLength(1);
    expect(bundle!.publishedReports).toHaveLength(1);

    // Verify 04-029 redaction & 05-022 PrivateLessonNote / unpublished feedback exclusion
    const unpubAsg = bundle!.assignments.find((a) => a.assignmentId === 'asg_unpub')!;
    expect(unpubAsg.publishedScore).toBeNull();
    const serialized = JSON.stringify(bundle);
    expect(serialized).not.toContain('SECRET_ANSWER_KEY');
    expect(serialized).not.toContain('DRAFT_HIDDEN_FEEDBACK');
    expect(serialized).not.toContain('SECRET_PRIVATE_NOTE_NEVER_SHOW');
    expect(serialized).not.toContain('UNPUBLISHED_HIDDEN_SUMMARY');
    expect(serialized).toContain('PUBLIC_PARENT_FEEDBACK');

    // Read report & acknowledge (07-023)
    const reportDetailResp = await getParentReportRoute(
      new Request(
        `http://localhost/api/v1/parents/reports/${reportRes.data.id}?parentLinkId=${link.data.id}`,
      ),
      { params: { reportId: reportRes.data.id } },
    );
    expect(reportDetailResp.status).toBe(200);

    const ack = await acknowledgeParentReportAction(
      link.data.id,
      latestVer.id,
      'Phụ huynh đã xem báo cáo tuần',
    );
    expect(ack.success).toBe(true);

    // api-client non-mock wiring
    vi.stubEnv('NEXT_PUBLIC_USE_MOCK', 'false');
    const apiChildren = await parentService.getChildren();
    expect(apiChildren).toHaveLength(1);
    const apiReports = await parentService.getReports();
    expect(apiReports).toHaveLength(1);
  });

  it('Scenario 4: handles leave request APPROVE_EXCUSED, reschedule request, pedagogical notes, cross-parent isolation & CSRF', async () => {
    currentActor = tutorA.dto;
    const inv = await issueParentInvitationAction({
      enrollmentId: 'enr_1',
      mode: 'DIRECT_INVITE',
      recipientEmail: 'hoamother@example.com',
    });
    if (!inv.success) throw new Error('Expected invite');

    currentActor = parent1.dto;
    const link = await redeemParentInvitationAction({
      tokenOrCode: inv.data.rawTokenOrCode,
    });
    if (!link.success) throw new Error('Expected link');

    // 07-019 Leave Request + Tutor APPROVE_EXCUSED
    const leaveRes = await createParentLeaveRequestAction({
      parentLinkId: link.data.id,
      lessonId: 'les_1',
      reason: 'Bé bị sốt',
      requestMakeup: true,
      preferredMakeupTimeNote: 'Chiều thứ 7',
    });
    expect(leaveRes.success).toBe(true);
    if (!leaveRes.success) throw new Error('Expected leave request');

    currentActor = tutorA.dto;
    const resolvedLeave = await resolveParentLeaveRequestAction(leaveRes.data.id, {
      action: 'APPROVE_EXCUSED',
      tutorResponseNote: 'Cô đã duyệt nghỉ có phép',
    });
    expect(resolvedLeave.success).toBe(true);
    if (resolvedLeave.success) {
      expect(resolvedLeave.data.status).toBe('APPROVED');
    }
    const att = Array.from(currentDb.state.attendances.values()).find(
      (a) => a.lessonId === 'les_1' && a.enrollmentId === 'enr_1',
    );
    expect(att?.status).toBe('EXCUSED');
    expect(
      currentDb.state.outboxEvents.some(
        (ev) => ev.topic === 'LEAVE_OR_RESCHEDULE_RESOLVED',
      ),
    ).toBe(true);

    // 07-020 Parent Reschedule Request
    currentActor = parent1.dto;
    const futureStart = new Date(Date.now() + 3 * 86_400_000).toISOString();
    const futureEnd = new Date(Date.now() + 3 * 86_400_000 + 5_400_000).toISOString();
    const resched = await createParentRescheduleRequestAction(
      link.data.id,
      'les_1',
      futureStart,
      futureEnd,
      'Xin đổi sang tối thứ 6',
    );
    expect(resched.success).toBe(true);

    // 07-021 / 07-022 Pedagogical Notes & Tutor Reply
    const note = await createParentPedagogicalNoteAction({
      parentLinkId: link.data.id,
      category: 'GOAL_DISCUSSION',
      content: 'Gia đình mong con tăng phần Speaking',
    });
    expect(note.success).toBe(true);
    if (!note.success) throw new Error('Expected note');

    currentActor = tutorA.dto;
    const reply = await replyParentPedagogicalNoteAction(note.data.id, {
      tutorReply: 'Cô sẽ tăng bài tập nói từ tuần tới',
    });
    expect(reply.success).toBe(true);
    if (reply.success) {
      expect(reply.data.tutorReply).toBe('Cô sẽ tăng bài tập nói từ tuần tới');
    }

    // Cross-tutor & cross-parent isolation
    currentActor = tutorB.dto;
    const crossTutorReply = await replyParentPedagogicalNoteAction(note.data.id, {
      tutorReply: 'Hack',
    });
    expect(crossTutorReply).toMatchObject({ success: false, errorCode: 'FORBIDDEN' });

    currentActor = parent2.dto;
    await expect(getParentChildOverviewBundleQuery(link.data.id)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });

    // Missing Origin CSRF protection returns 403
    currentActor = tutorA.dto;
    const csrfResp = await postInviteRoute(
      new Request('http://localhost/api/v1/parents/invitations', {
        method: 'POST',
        headers: {
          host: 'localhost',
          origin: 'https://evil.example',
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          enrollmentId: 'enr_1',
          mode: 'LINK_CODE',
        }),
      }),
    );
    expect(csrfResp.status).toBe(403);
  });
});
