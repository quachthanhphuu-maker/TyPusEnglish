import 'server-only';

import { prisma } from '@/lib/db/prisma';
import type { UserDTO } from '@/modules/accounts/contracts/auth-contract';
import { getActiveParentLinksForEnrollment } from '@/modules/parents/public-api';
import { listOverdueTuitionChargesBridge } from '@/modules/tuition/public-api';
import type {
  NotificationCategory,
  NotificationInboxBundleDTO,
  NotificationPreferenceDTO,
  UpdateNotificationPreferenceInput,
} from '../contracts/notification-contract';
import { NOTIFICATION_CATEGORIES } from '../contracts/notification-contract';
import { NotificationDomainError } from '../lib/errors';
import * as repo from '../repositories/notification-repository';
import {
  assertNotificationZod,
  UpdateNotificationPreferenceSchema,
} from '../validators/notification-validators';

function mapPreferenceDTO(row: {
  userId: string;
  inAppEnabled: boolean;
  emailDigestEnabled: boolean;
  mutedCategories: string[];
  quietHoursStart: string | null;
  quietHoursEnd: string | null;
  updatedAt: Date;
}): NotificationPreferenceDTO {
  const validSet = new Set<string>(NOTIFICATION_CATEGORIES);
  const mutedCategories = row.mutedCategories.filter((c): c is NotificationCategory =>
    validSet.has(c),
  );
  return {
    userId: row.userId,
    inAppEnabled: row.inAppEnabled,
    emailDigestEnabled: row.emailDigestEnabled,
    mutedCategories,
    quietHoursStart: row.quietHoursStart ?? null,
    quietHoursEnd: row.quietHoursEnd ?? null,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function deliverNotificationToUser(params: {
  recipientUserId: string;
  category: NotificationCategory;
  dedupeKey: string;
  title: string;
  body: string;
  actionHref?: string | null;
  classId?: string | null;
  studentProfileId?: string | null;
}): Promise<boolean> {
  if (!params.recipientUserId) return false;

  const pref = await repo.findOrCreateNotificationPreference(
    params.recipientUserId,
  );
  if (!pref.inAppEnabled) {
    return false;
  }
  if (pref.mutedCategories.includes(params.category)) {
    return false;
  }

  return repo.upsertDedupedNotification(params);
}

export async function getNotificationInboxBundle(
  actor: UserDTO,
): Promise<NotificationInboxBundleDTO> {
  const [items, unreadCount, pref] = await Promise.all([
    repo.findNotificationsForUser(actor.id),
    repo.countUnreadNotificationsForUser(actor.id),
    repo.findOrCreateNotificationPreference(actor.id),
  ]);

  return {
    unreadCount,
    items: items.map((n) => ({
      id: n.id,
      category: n.category,
      title: n.title,
      body: n.body,
      actionHref: n.actionHref ?? null,
      classId: n.classId ?? null,
      studentProfileId: n.studentProfileId ?? null,
      isRead: n.isRead,
      readAt: n.readAt ? n.readAt.toISOString() : null,
      createdAt: n.createdAt.toISOString(),
    })),
    preferences: mapPreferenceDTO(pref),
  };
}

export async function markNotificationRead(
  actor: UserDTO,
  notificationId: string,
): Promise<{ id: string }> {
  const existing = await repo.findNotificationById(notificationId);
  if (!existing) {
    throw new NotificationDomainError('NOTIFICATION_NOT_FOUND');
  }
  if (existing.recipientUserId !== actor.id) {
    throw new NotificationDomainError('FORBIDDEN');
  }
  if (!existing.isRead) {
    await repo.markNotificationReadRecord(existing.id);
  }
  return { id: existing.id };
}

export async function markAllNotificationsRead(
  actor: UserDTO,
): Promise<{ updatedCount: number }> {
  const updatedCount = await repo.markAllNotificationsReadForUser(actor.id);
  return { updatedCount };
}

export async function updateNotificationPreferences(
  actor: UserDTO,
  rawInput: UpdateNotificationPreferenceInput,
): Promise<NotificationPreferenceDTO> {
  const input = assertNotificationZod(
    UpdateNotificationPreferenceSchema,
    rawInput,
  );
  const updated = await repo.updateNotificationPreferenceRecord(actor.id, {
    inAppEnabled: input.inAppEnabled,
    emailDigestEnabled: input.emailDigestEnabled,
    mutedCategories: input.mutedCategories,
    quietHoursStart: input.quietHoursStart,
    quietHoursEnd: input.quietHoursEnd,
  });
  return mapPreferenceDTO(updated);
}

async function resolveActiveClassAudience(classId: string): Promise<{
  enrollments: Array<{
    enrollmentId: string;
    studentProfileId: string;
    studentUserId: string | null;
  }>;
  parentUserIdsByEnrollment: Map<string, string[]>;
}> {
  const cls = await repo.findClassWithEnrollments(classId);
  if (!cls || cls.status !== 'ACTIVE') {
    return { enrollments: [], parentUserIdsByEnrollment: new Map() };
  }

  const enrollments = cls.enrollments.map((e) => ({
    enrollmentId: e.id,
    studentProfileId: e.studentProfileId,
    studentUserId: e.studentProfile.userId ?? null,
  }));

  const parentUserIdsByEnrollment = new Map<string, string[]>();
  await Promise.all(
    enrollments.map(async (e) => {
      const links = await getActiveParentLinksForEnrollment(e.enrollmentId);
      parentUserIdsByEnrollment.set(
        e.enrollmentId,
        links.map((l) => l.parentUserId),
      );
    }),
  );

  return { enrollments, parentUserIdsByEnrollment };
}

async function dispatchSingleOutboxEvent(ev: {
  id: string;
  topic: string;
  payload: unknown;
}): Promise<void> {
  const payload = (ev.payload ?? {}) as Record<string, unknown>;
  const dedupeKey = `OUTBOX:${ev.id}`;

  switch (ev.topic) {
    case 'ASSIGNMENT_PUBLISHED': {
      const classId = String(payload.classId ?? '');
      const title = String(payload.title ?? 'New Assignment');
      const targetScope = String(payload.targetScope ?? 'CLASS');
      const targetProfileIds = Array.isArray(payload.targetStudentProfileIds)
        ? new Set(payload.targetStudentProfileIds.map(String))
        : null;

      const { enrollments } = await resolveActiveClassAudience(classId);
      for (const enr of enrollments) {
        if (
          targetScope === 'INDIVIDUAL_STUDENTS' &&
          targetProfileIds &&
          !targetProfileIds.has(enr.studentProfileId)
        ) {
          continue;
        }
        if (enr.studentUserId) {
          await deliverNotificationToUser({
            recipientUserId: enr.studentUserId,
            category: 'NEW_ASSIGNMENT',
            dedupeKey,
            title: `New Assignment: ${title}`,
            body: `A new assignment "${title}" has been published.`,
            classId,
            studentProfileId: enr.studentProfileId,
          });
        }
      }
      break;
    }

    case 'SUBMISSION_CREATED': {
      const ownerTutorId = String(payload.ownerTutorId ?? '');
      const studentName = String(payload.studentName ?? 'Student');
      const assignmentTitle = String(payload.assignmentTitle ?? 'Assignment');
      const classId = payload.classId ? String(payload.classId) : null;
      const studentProfileId = payload.studentProfileId
        ? String(payload.studentProfileId)
        : null;

      if (ownerTutorId) {
        await deliverNotificationToUser({
          recipientUserId: ownerTutorId,
          category: 'STUDENT_SUBMITTED',
          dedupeKey,
          title: `Submission: ${studentName}`,
          body: `${studentName} submitted "${assignmentTitle}".`,
          classId,
          studentProfileId,
        });
      }
      break;
    }

    case 'GRADES_PUBLISHED': {
      const classId = String(payload.classId ?? '');
      const title = String(payload.title ?? 'Assignment');
      const submissionIds = Array.isArray(payload.submissionIds)
        ? payload.submissionIds.map(String)
        : [];
      if (submissionIds.length > 0) {
        const subs = await prisma.submission.findMany({
          where: { id: { in: submissionIds } },
          select: {
            enrollmentId: true,
            studentProfileId: true,
            enrollment: { select: { status: true } },
            studentProfile: { select: { userId: true, fullName: true } },
          },
        });
        for (const sub of subs) {
          if (sub.enrollment.status !== 'ACTIVE') continue;
          if (sub.studentProfile.userId) {
            await deliverNotificationToUser({
              recipientUserId: sub.studentProfile.userId,
              category: 'GRADE_PUBLISHED',
              dedupeKey,
              title: `Grade Published: ${title}`,
              body: `Your grade for "${title}" is now available.`,
              classId,
              studentProfileId: sub.studentProfileId,
            });
          }
          const parentLinks = await getActiveParentLinksForEnrollment(
            sub.enrollmentId,
          );
          for (const pl of parentLinks) {
            await deliverNotificationToUser({
              recipientUserId: pl.parentUserId,
              category: 'GRADE_PUBLISHED',
              dedupeKey,
              title: `Grade Published (${sub.studentProfile.fullName})`,
              body: `New grade published for "${title}".`,
              classId,
              studentProfileId: sub.studentProfileId,
            });
          }
        }
      }
      break;
    }

    case 'LESSON_RESCHEDULED_OR_CANCELLED': {
      const classId = String(payload.classId ?? '');
      const lessonTitle = String(payload.lessonTitle ?? 'Lesson');
      const status = String(payload.status ?? 'UPDATED');
      const { enrollments, parentUserIdsByEnrollment } =
        await resolveActiveClassAudience(classId);

      for (const enr of enrollments) {
        if (enr.studentUserId) {
          await deliverNotificationToUser({
            recipientUserId: enr.studentUserId,
            category: 'LESSON_RESCHEDULED_OR_CANCELLED',
            dedupeKey,
            title: `Schedule Update: ${lessonTitle}`,
            body: `Lesson "${lessonTitle}" status/schedule updated (${status}).`,
            classId,
            studentProfileId: enr.studentProfileId,
          });
        }
        for (const parentUid of parentUserIdsByEnrollment.get(enr.enrollmentId) ?? []) {
          await deliverNotificationToUser({
            recipientUserId: parentUid,
            category: 'LESSON_RESCHEDULED_OR_CANCELLED',
            dedupeKey,
            title: `Schedule Update: ${lessonTitle}`,
            body: `Child lesson "${lessonTitle}" updated (${status}).`,
            classId,
            studentProfileId: enr.studentProfileId,
          });
        }
      }
      break;
    }

    case 'LESSON_STUDENT_ABSENT': {
      const enrollmentId = String(payload.enrollmentId ?? '');
      const studentProfileId = payload.studentProfileId
        ? String(payload.studentProfileId)
        : null;
      const classId = payload.classId ? String(payload.classId) : null;
      const studentName = String(payload.studentName ?? 'Student');
      const lessonTitle = String(payload.lessonTitle ?? 'Lesson');

      if (enrollmentId) {
        const enr = await repo.findEnrollmentForChat(enrollmentId);
        if (enr && enr.status === 'ACTIVE') {
          if (enr.studentProfile.userId) {
            await deliverNotificationToUser({
              recipientUserId: enr.studentProfile.userId,
              category: 'STUDENT_ABSENT',
              dedupeKey,
              title: `Absence Recorded: ${lessonTitle}`,
              body: `You were marked absent for "${lessonTitle}".`,
              classId,
              studentProfileId,
            });
          }
          const parentLinks = await getActiveParentLinksForEnrollment(enrollmentId);
          for (const pl of parentLinks) {
            await deliverNotificationToUser({
              recipientUserId: pl.parentUserId,
              category: 'STUDENT_ABSENT',
              dedupeKey,
              title: `Absence Alert: ${studentName}`,
              body: `${studentName} was marked absent for "${lessonTitle}".`,
              classId,
              studentProfileId,
            });
          }
        }
      }
      break;
    }

    case 'REPORT_VERSION_PUBLISHED': {
      const reportVersionId = String(payload.reportVersionId ?? '');
      const reportId = String(payload.reportId ?? '');
      if (reportVersionId) {
        const recipients = await prisma.reportRecipient.findMany({
          where: { reportVersionId },
          include: {
            reportVersion: {
              select: {
                report: {
                  select: {
                    classId: true,
                    enrollmentId: true,
                    studentProfileId: true,
                  },
                },
              },
            },
          },
        });
        for (const rec of recipients) {
          const rep = rec.reportVersion.report;
          if (rec.recipientRole === 'PARENT') {
            const links = await getActiveParentLinksForEnrollment(rep.enrollmentId);
            if (!links.some((l) => l.parentUserId === rec.recipientUserId)) {
              continue;
            }
          }
          await deliverNotificationToUser({
            recipientUserId: rec.recipientUserId,
            category: 'NEW_REPORT',
            dedupeKey,
            title: 'New Periodic Report Published',
            body: 'A new learning progress report is ready for review.',
            actionHref: `/reports/${reportId}`,
            classId: rep.classId,
            studentProfileId: rep.studentProfileId,
          });
        }
      }
      break;
    }

    case 'PARENT_LINK_ACTIVATED': {
      const parentUserId = String(payload.parentUserId ?? '');
      const ownerTutorId = String(payload.ownerTutorId ?? '');
      const classId = payload.classId ? String(payload.classId) : null;
      const studentProfileId = payload.studentProfileId
        ? String(payload.studentProfileId)
        : null;

      if (parentUserId) {
        await deliverNotificationToUser({
          recipientUserId: parentUserId,
          category: 'INVITATION_OR_LINK',
          dedupeKey,
          title: 'Child Account Linked',
          body: 'Your parent portal link is now active.',
          classId,
          studentProfileId,
        });
      }
      if (ownerTutorId) {
        await deliverNotificationToUser({
          recipientUserId: ownerTutorId,
          category: 'INVITATION_OR_LINK',
          dedupeKey,
          title: 'Parent Link Activated',
          body: 'A parent has linked to a student enrollment in your class.',
          classId,
          studentProfileId,
        });
      }
      break;
    }

    case 'LEAVE_OR_RESCHEDULE_RESOLVED': {
      const recipientUid = String(
        payload.parentUserId ?? payload.requestedByUserId ?? '',
      );
      const status = String(payload.status ?? 'RESOLVED');
      const classId = payload.classId ? String(payload.classId) : null;
      const studentProfileId = payload.studentProfileId
        ? String(payload.studentProfileId)
        : null;

      if (recipientUid) {
        await deliverNotificationToUser({
          recipientUserId: recipientUid,
          category: 'LEAVE_OR_RESCHEDULE_RESULT',
          dedupeKey,
          title: `Request ${status}`,
          body: `Your leave or reschedule request has been ${status.toLowerCase()}.`,
          classId,
          studentProfileId,
        });
      }
      break;
    }

    case 'TUITION_CHARGE_CREATED': {
      const enrollmentId = String(payload.enrollmentId ?? '');
      const title = String(payload.title ?? 'Tuition Charge');
      const dueDate = String(payload.dueDate ?? '');
      const classId = payload.classId ? String(payload.classId) : null;
      const studentProfileId = payload.studentProfileId
        ? String(payload.studentProfileId)
        : null;

      if (enrollmentId) {
        const parentLinks = await getActiveParentLinksForEnrollment(enrollmentId);
        for (const pl of parentLinks) {
          await deliverNotificationToUser({
            recipientUserId: pl.parentUserId,
            category: 'TUITION_NEW_CHARGE',
            dedupeKey,
            title: `New Tuition Statement: ${title}`,
            body: `A new tuition statement (${title}) is due on ${dueDate}.`,
            classId,
            studentProfileId,
          });
        }
      }
      break;
    }

    default:
      break;
  }
}

async function generateScheduledReminders(now: Date): Promise<number> {
  let generated = 0;
  const horizon48h = new Date(now.getTime() + 48 * 3_600_000);

  // 1. Upcoming Lesson Reminders (< 48h)
  const upcomingLessons = await prisma.lesson.findMany({
    where: {
      status: 'SCHEDULED',
      scheduledStartAt: {
        gt: now,
        lte: horizon48h,
      },
      class: { status: 'ACTIVE' },
    },
    select: {
      id: true,
      ownerTutorId: true,
      classId: true,
      title: true,
      scheduledStartAt: true,
    },
    take: 50,
  });

  for (const lesson of upcomingLessons) {
    const dedupeKey = `REMINDER:LESSON:${lesson.id}:48H`;
    if (
      await deliverNotificationToUser({
        recipientUserId: lesson.ownerTutorId,
        category: 'LESSON_REMINDER',
        dedupeKey,
        title: `Upcoming Lesson: ${lesson.title}`,
        body: `Lesson "${lesson.title}" starts soon.`,
        classId: lesson.classId,
      })
    ) {
      generated += 1;
    }

    const { enrollments, parentUserIdsByEnrollment } =
      await resolveActiveClassAudience(lesson.classId);
    for (const enr of enrollments) {
      if (enr.studentUserId) {
        if (
          await deliverNotificationToUser({
            recipientUserId: enr.studentUserId,
            category: 'LESSON_REMINDER',
            dedupeKey,
            title: `Upcoming Lesson: ${lesson.title}`,
            body: `Your lesson "${lesson.title}" starts soon.`,
            classId: lesson.classId,
            studentProfileId: enr.studentProfileId,
          })
        ) {
          generated += 1;
        }
      }
      for (const parentUid of parentUserIdsByEnrollment.get(enr.enrollmentId) ?? []) {
        if (
          await deliverNotificationToUser({
            recipientUserId: parentUid,
            category: 'LESSON_REMINDER',
            dedupeKey,
            title: `Upcoming Lesson: ${lesson.title}`,
            body: `Your child's lesson "${lesson.title}" starts soon.`,
            classId: lesson.classId,
            studentProfileId: enr.studentProfileId,
          })
        ) {
          generated += 1;
        }
      }
    }
  }

  // 2. Upcoming Unsubmitted Assignment Deadlines (< 48h)
  const dueAssignments = await prisma.assignment.findMany({
    where: {
      status: 'PUBLISHED',
      dueAt: {
        gt: now,
        lte: horizon48h,
      },
      class: { status: 'ACTIVE' },
    },
    select: {
      id: true,
      classId: true,
      title: true,
      targetScope: true,
      targets: { select: { studentProfileId: true } },
      submissions: {
        where: { isLatest: true },
        select: { enrollmentId: true },
      },
    },
    take: 50,
  });

  for (const assignment of dueAssignments) {
    const submittedEnrs = new Set(
      assignment.submissions.map((s) => s.enrollmentId),
    );
    const targetProfiles = new Set(
      assignment.targets.map((t) => t.studentProfileId),
    );
    const { enrollments, parentUserIdsByEnrollment } =
      await resolveActiveClassAudience(assignment.classId);

    for (const enr of enrollments) {
      if (
        assignment.targetScope === 'INDIVIDUAL_STUDENTS' &&
        !targetProfiles.has(enr.studentProfileId)
      ) {
        continue;
      }
      if (submittedEnrs.has(enr.enrollmentId)) {
        continue;
      }

      const dedupeKey = `REMINDER:ASSIGNMENT:${assignment.id}:${enr.enrollmentId}:48H`;
      if (enr.studentUserId) {
        if (
          await deliverNotificationToUser({
            recipientUserId: enr.studentUserId,
            category: 'ASSIGNMENT_DEADLINE',
            dedupeKey,
            title: `Assignment Due Soon: ${assignment.title}`,
            body: `"${assignment.title}" is due within 48 hours.`,
            classId: assignment.classId,
            studentProfileId: enr.studentProfileId,
          })
        ) {
          generated += 1;
        }
      }
      for (const parentUid of parentUserIdsByEnrollment.get(enr.enrollmentId) ?? []) {
        if (
          await deliverNotificationToUser({
            recipientUserId: parentUid,
            category: 'ASSIGNMENT_DEADLINE',
            dedupeKey,
            title: `Homework Due Soon: ${assignment.title}`,
            body: `Your child's homework "${assignment.title}" is due soon.`,
            classId: assignment.classId,
            studentProfileId: enr.studentProfileId,
          })
        ) {
          generated += 1;
        }
      }
    }
  }

  // 3. Overdue Tuition Due Reminders (08-031)
  const overdueCharges = await listOverdueTuitionChargesBridge({});
  for (const chg of overdueCharges) {
    const dedupeKey = `REMINDER:TUITION:${chg.chargeId}:${chg.dueDate}`;
    const parentLinks = await getActiveParentLinksForEnrollment(chg.enrollmentId);
    for (const pl of parentLinks) {
      if (
        await deliverNotificationToUser({
          recipientUserId: pl.parentUserId,
          category: 'TUITION_DUE_REMINDER',
          dedupeKey,
          title: `Tuition Overdue (${chg.studentName})`,
          body: `Statement ${chg.chargeCode} was due on ${chg.dueDate}.`,
          classId: chg.classId,
          studentProfileId: chg.studentProfileId,
        })
      ) {
        generated += 1;
      }
    }
  }

  return generated;
}

export async function syncNotificationEvents(now: Date = new Date()): Promise<{
  processedOutboxCount: number;
  generatedReminderCount: number;
}> {
  const pendingEvents = await repo.findPendingOutboxBatch(50);
  let processedOutboxCount = 0;

  for (const ev of pendingEvents) {
    try {
      await dispatchSingleOutboxEvent(ev);
      await repo.markOutboxProcessed(ev.id);
      processedOutboxCount += 1;
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'DISPATCH_ERROR';
      await repo.markOutboxFailed(ev.id, msg);
    }
  }

  const generatedReminderCount = await generateScheduledReminders(now);

  return {
    processedOutboxCount,
    generatedReminderCount,
  };
}
