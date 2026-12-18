import 'server-only';

import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db/prisma';
import type {
  EnrollmentLessonAnalyticsBridgeDTO,
  LessonRescheduleRequestDTO,
} from './contracts/lesson-contract';
import { canLesson } from './lib/authorization';
import { LessonDomainError } from './lib/errors';
import { formatDateInTimezone } from './lib/timezone';
import {
  computeAttendanceRatePercent,
  round2,
  toLessonRescheduleRequestDTO,
} from './mappers/lesson-dto-mapper';
import * as repo from './repositories/lesson-repository';
import {
  CreateRescheduleRequestSchema,
  parseLessonOrThrow,
} from './validators/lesson-validators';

/**
 * Server-only read-only analytics bridge for Module 06 (Reports & Analytics).
 * Strictly excludes `PrivateLessonNote` (`docs/ARCHITECTURE.md` line 32) and
 * returns only `ParentLessonFeedback` records where `isPublished === true`.
 */
export async function getEnrollmentLessonAnalyticsBridge(params: {
  ownerTutorId?: string;
  studentUserId?: string;
  classId?: string;
  enrollmentIds?: string[];
  rangeStart?: Date;
  rangeEnd?: Date;
}): Promise<EnrollmentLessonAnalyticsBridgeDTO[]> {
  const { enrollments, lessons } =
    await repo.findLessonsForEnrollmentAnalyticsBridge(params);

  if (enrollments.length === 0) {
    return [];
  }

  return enrollments.map((enrollment) => {
    const classLessons = lessons.filter((l) => l.classId === enrollment.classId);

    let presentCount = 0;
    let lateCount = 0;
    let absentCount = 0;
    let excusedCount = 0;
    let totalAttendedMs = 0;
    const attendedDatesSet = new Set<string>();
    const publishedFeedbackHighlights: EnrollmentLessonAnalyticsBridgeDTO['publishedFeedbackHighlights'] =
      [];

    for (const lesson of classLessons) {
      const att = (lesson.attendances ?? []).find(
        (a: any) => a.enrollmentId === enrollment.id,
      );

      if (att) {
        switch (att.status) {
          case 'PRESENT':
            presentCount += 1;
            break;
          case 'LATE':
            lateCount += 1;
            break;
          case 'ABSENT':
            absentCount += 1;
            break;
          case 'EXCUSED':
            excusedCount += 1;
            break;
        }

        if (att.status === 'PRESENT' || att.status === 'LATE') {
          const start = lesson.actualStartedAt ?? lesson.scheduledStartAt;
          const end = lesson.actualEndedAt ?? lesson.scheduledEndAt;
          const durationMs = Math.max(0, new Date(end).getTime() - new Date(start).getTime());
          totalAttendedMs += durationMs;

          const tz = lesson.timezone || 'Asia/Ho_Chi_Minh';
          attendedDatesSet.add(formatDateInTimezone(new Date(start), tz));
        }
      }

      const publishedFb = (lesson.parentFeedbacks ?? []).find(
        (fb: any) => fb.enrollmentId === enrollment.id && fb.isPublished === true,
      );

      if (publishedFb) {
        const mergedTopics = Array.from(
          new Set([
            ...(lesson.topicsToReview ?? []),
            ...(publishedFb.individualTopicsToReview ?? []),
          ]),
        );

        publishedFeedbackHighlights.push({
          lessonId: lesson.id,
          lessonTitle: lesson.title,
          lessonDate: formatDateInTimezone(
            new Date(lesson.scheduledStartAt),
            lesson.timezone || 'Asia/Ho_Chi_Minh',
          ),
          taughtSummary: lesson.taughtSummary ?? null,
          comprehensionRating: publishedFb.comprehensionRating ?? null,
          participationRating: publishedFb.participationRating ?? null,
          parentSummaryNote: publishedFb.parentSummaryNote ?? null,
          topicsToReview: mergedTopics,
        });
      }
    }

    return {
      enrollmentId: enrollment.id,
      studentProfileId: enrollment.studentProfileId,
      classId: enrollment.classId,
      completedLessonsCount: classLessons.length,
      presentCount,
      lateCount,
      absentCount,
      excusedCount,
      unexcusedAbsentCount: absentCount,
      attendanceRatePercent: computeAttendanceRatePercent(
        presentCount,
        lateCount,
        absentCount,
        excusedCount,
      ),
      totalAttendedMinutes: round2(totalAttendedMs / 60_000),
      attendedLocalDates: Array.from(attendedDatesSet).sort(),
      publishedFeedbackHighlights,
    };
  });
}

export interface ParentLessonBridgeViewDTO {
  id: string;
  classId: string;
  className: string;
  tutorName: string;
  occurrenceType: 'SINGLE' | 'RECURRING' | 'MAKEUP';
  title: string;
  scheduledStartAt: string;
  scheduledEndAt: string;
  timezone: string;
  status: 'SCHEDULED' | 'COMPLETED' | 'CANCELLED' | 'POSTPONED';
  deliveryMode: 'ONLINE' | 'OFFLINE';
  locationText: string | null;
  meetingUrl: string | null;
  objectives: string[];
  taughtSummary: string | null;
  topicsToReview: string[];
  childAttendance: {
    status: 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED' | null;
    lateMinutes: number | null;
    reason: string | null;
    comprehensionRating: number | null;
    comprehensionNotes: string | null;
    participationRating: number | null;
    attitudeNotes: string | null;
    publishedSummaryNote: string | null;
  } | null;
}

/**
 * Server-only bridge for Module 07 (05-022 & 05-029 unlocked via ParentLink).
 * Strictly excludes PrivateLessonNote and unpublished ParentLessonFeedback!
 */
export async function listParentLessonsForEnrollmentBridge(
  enrollmentId: string,
): Promise<ParentLessonBridgeViewDTO[]> {
  const normalizedId = typeof enrollmentId === 'string' ? enrollmentId.trim() : '';
  if (!normalizedId) return [];

  const enrollment = await prisma.enrollment.findUnique({
    where: { id: normalizedId },
    select: {
      id: true,
      classId: true,
      status: true,
      class: {
        select: {
          id: true,
          name: true,
          status: true,
          ownerTutor: {
            select: {
              name: true,
              username: true,
            },
          },
        },
      },
    },
  });

  if (
    !enrollment ||
    enrollment.status !== 'ACTIVE' ||
    enrollment.class.status !== 'ACTIVE'
  ) {
    return [];
  }

  const lessons = await prisma.lesson.findMany({
    where: {
      classId: enrollment.classId,
    },
    select: {
      id: true,
      classId: true,
      occurrenceType: true,
      title: true,
      scheduledStartAt: true,
      scheduledEndAt: true,
      timezone: true,
      status: true,
      deliveryMode: true,
      locationText: true,
      meetingUrl: true,
      objectives: true,
      taughtSummary: true,
      topicsToReview: true,
      attendances: {
        where: { enrollmentId: enrollment.id },
        select: {
          status: true,
          lateMinutes: true,
          reason: true,
        },
      },
      parentFeedbacks: {
        where: {
          enrollmentId: enrollment.id,
          isPublished: true,
        },
        select: {
          comprehensionRating: true,
          comprehensionNotes: true,
          participationRating: true,
          attitudeNotes: true,
          individualTopicsToReview: true,
          parentSummaryNote: true,
        },
      },
    },
    orderBy: { scheduledStartAt: 'asc' },
  });

  const tutorName =
    enrollment.class.ownerTutor?.name ??
    enrollment.class.ownerTutor?.username ??
    'Tutor';

  return lessons.map((lesson) => {
    const att = lesson.attendances[0] ?? null;
    const fb = lesson.parentFeedbacks[0] ?? null;
    const mergedTopics = Array.from(
      new Set([
        ...(lesson.topicsToReview ?? []),
        ...(fb?.individualTopicsToReview ?? []),
      ]),
    );

    const hasAttendanceOrFeedback = Boolean(att || fb);

    return {
      id: lesson.id,
      classId: lesson.classId,
      className: enrollment.class.name,
      tutorName,
      occurrenceType: lesson.occurrenceType,
      title: lesson.title,
      scheduledStartAt:
        lesson.scheduledStartAt instanceof Date
          ? lesson.scheduledStartAt.toISOString()
          : String(lesson.scheduledStartAt),
      scheduledEndAt:
        lesson.scheduledEndAt instanceof Date
          ? lesson.scheduledEndAt.toISOString()
          : String(lesson.scheduledEndAt),
      timezone: lesson.timezone || 'Asia/Ho_Chi_Minh',
      status: lesson.status,
      deliveryMode: lesson.deliveryMode,
      locationText: lesson.locationText ?? null,
      meetingUrl: lesson.meetingUrl ?? null,
      objectives: lesson.objectives ?? [],
      taughtSummary: lesson.taughtSummary ?? null,
      topicsToReview: mergedTopics,
      childAttendance: hasAttendanceOrFeedback
        ? {
            status: att?.status ?? null,
            lateMinutes: att?.lateMinutes ?? null,
            reason: att?.reason ?? null,
            comprehensionRating: fb?.comprehensionRating ?? null,
            comprehensionNotes: fb?.comprehensionNotes ?? null,
            participationRating: fb?.participationRating ?? null,
            attitudeNotes: fb?.attitudeNotes ?? null,
            publishedSummaryNote: fb?.parentSummaryNote ?? null,
          }
        : null,
    };
  });
}

/**
 * Server-only bridge for Module 07 (`07-020` Parent Reschedule Request).
 */
export async function createParentRescheduleRequestBridge(params: {
  parentUserId: string;
  enrollmentId: string;
  studentProfileId: string;
  classId: string;
  lessonId: string;
  proposedStartAt: string;
  proposedEndAt: string;
  reason: string;
}): Promise<LessonRescheduleRequestDTO> {
  const validated = parseLessonOrThrow(CreateRescheduleRequestSchema, {
    proposedStartAt: params.proposedStartAt,
    proposedEndAt: params.proposedEndAt,
    reason: params.reason,
  });

  const lesson = await repo.findLessonByIdFull(params.lessonId);
  if (
    !lesson ||
    lesson.classId !== params.classId ||
    lesson.class?.status !== 'ACTIVE'
  ) {
    throw new LessonDomainError('LESSON_NOT_FOUND');
  }

  if (
    !canLesson(
      {
        id: params.parentUserId,
        email: null,
        username: null,
        name: null,
        authMethods: [],
        roles: ['student'],
        onboardingStatus: 'COMPLETE',
        activeWorkspace: 'student',
      },
      'reschedule:create:student',
      {
        ownerTutorId: lesson.ownerTutorId,
        hasActiveEnrollment: true,
        lessonStatus: lesson.status,
      },
    )
  ) {
    throw new LessonDomainError('FORBIDDEN');
  }

  const created = await repo.createRescheduleRequestRecord({
    lessonId: lesson.id,
    classId: lesson.classId,
    ownerTutorId: lesson.ownerTutorId,
    requestedByUserId: params.parentUserId,
    studentProfileId: params.studentProfileId,
    proposedStartAt: new Date(validated.proposedStartAt),
    proposedEndAt: new Date(validated.proposedEndAt),
    reason: validated.reason,
  });

  return toLessonRescheduleRequestDTO(created);
}

/**
 * Server-only bridge for Module 07 (`07-019` Parent Leave Request `APPROVE_EXCUSED`).
 * Atomically sets Attendance to EXCUSED and appends immutable AttendanceHistory.
 */
export async function applyApprovedParentLeaveBridge(
  params: {
    tutorUserId: string;
    lessonId: string;
    enrollmentId: string;
    studentProfileId: string;
    reason: string;
  },
  txOverride?: Prisma.TransactionClient,
): Promise<void> {
  const run = async (tx: Prisma.TransactionClient) => {
    const prevAtt = await tx.attendance.findUnique({
      where: {
        lessonId_enrollmentId: {
          lessonId: params.lessonId,
          enrollmentId: params.enrollmentId,
        },
      },
      select: {
        id: true,
        status: true,
        reason: true,
      },
    });

    const normalizedReason = params.reason.trim() || 'Excused leave approved';

    const upsertedAtt = await tx.attendance.upsert({
      where: {
        lessonId_enrollmentId: {
          lessonId: params.lessonId,
          enrollmentId: params.enrollmentId,
        },
      },
      create: {
        lessonId: params.lessonId,
        enrollmentId: params.enrollmentId,
        studentProfileId: params.studentProfileId,
        status: 'EXCUSED',
        lateMinutes: null,
        reason: normalizedReason,
        absenceAlertQueuedAt: null,
        recordedByUserId: params.tutorUserId,
      },
      update: {
        status: 'EXCUSED',
        lateMinutes: null,
        reason: normalizedReason,
        absenceAlertQueuedAt: null,
        recordedByUserId: params.tutorUserId,
      },
    });

    await tx.attendanceHistory.create({
      data: {
        attendanceId: upsertedAtt.id,
        lessonId: params.lessonId,
        enrollmentId: params.enrollmentId,
        previousStatus: prevAtt?.status ?? null,
        newStatus: 'EXCUSED',
        previousReason: prevAtt?.reason ?? null,
        newReason: normalizedReason,
        changedByUserId: params.tutorUserId,
      },
    });
  };

  if (txOverride) {
    await run(txOverride);
    return;
  }
  await prisma.$transaction(run);
}

export interface EnrollmentBillingLessonBridgeItemDTO {
  lessonId: string;
  status: 'COMPLETED' | 'SCHEDULED' | 'POSTPONED';
  occurrenceType: 'SINGLE' | 'RECURRING' | 'MAKEUP';
  durationHours: number;
  attendanceStatus: 'PRESENT' | 'LATE' | 'ABSENT' | 'EXCUSED' | null;
}

export interface EnrollmentMonthBillingBridgeDTO {
  enrollmentId: string;
  studentProfileId: string;
  studentName: string;
  classId: string;
  className: string;
  lessons: EnrollmentBillingLessonBridgeItemDTO[];
}

/**
 * Server-only read-only billing bridge for Module 08 (Tuition — 08-009, 08-010, 08-012).
 * Returns non-cancelled lessons in `billingMonth` (`YYYY-MM`) per active enrollment.
 */
export async function getLessonsBillingSummaryForMonthBridge(params: {
  ownerTutorId: string;
  classId: string;
  billingMonth: string; // YYYY-MM
  enrollmentIds?: string[];
}): Promise<EnrollmentMonthBillingBridgeDTO[]> {
  const enrollments = await prisma.enrollment.findMany({
    where: {
      classId: params.classId,
      ownerTutorId: params.ownerTutorId,
      status: 'ACTIVE',
      ...(params.enrollmentIds && params.enrollmentIds.length > 0
        ? { id: { in: params.enrollmentIds } }
        : {}),
    },
    select: {
      id: true,
      classId: true,
      studentProfileId: true,
      class: { select: { name: true } },
      studentProfile: { select: { fullName: true } },
    },
  });

  if (enrollments.length === 0) {
    return [];
  }

  const lessons = await prisma.lesson.findMany({
    where: {
      classId: params.classId,
      ownerTutorId: params.ownerTutorId,
      status: { not: 'CANCELLED' },
    },
    select: {
      id: true,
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

  const prefix = `${params.billingMonth}-`;
  const monthLessons = lessons.filter((lesson) => {
    const localDate = formatDateInTimezone(
      new Date(lesson.scheduledStartAt),
      lesson.timezone || 'Asia/Ho_Chi_Minh',
    );
    return localDate.startsWith(prefix);
  });

  return enrollments.map((enrollment) => {
    const mappedLessons: EnrollmentBillingLessonBridgeItemDTO[] = monthLessons.map(
      (lesson) => {
        const start =
          lesson.status === 'COMPLETED' && lesson.actualStartedAt
            ? new Date(lesson.actualStartedAt)
            : new Date(lesson.scheduledStartAt);
        const end =
          lesson.status === 'COMPLETED' && lesson.actualEndedAt
            ? new Date(lesson.actualEndedAt)
            : new Date(lesson.scheduledEndAt);
        const durationHours = round2(
          Math.max(0, end.getTime() - start.getTime()) / 3_600_000,
        );
        const att = lesson.attendances.find(
          (a) => a.enrollmentId === enrollment.id,
        );

        return {
          lessonId: lesson.id,
          status: lesson.status as 'COMPLETED' | 'SCHEDULED' | 'POSTPONED',
          occurrenceType: lesson.occurrenceType,
          durationHours,
          attendanceStatus: att?.status ?? null,
        };
      },
    );

    return {
      enrollmentId: enrollment.id,
      studentProfileId: enrollment.studentProfileId,
      studentName: enrollment.studentProfile.fullName,
      classId: enrollment.classId,
      className: enrollment.class.name,
      lessons: mappedLessons,
    };
  });
}

export interface TutorFinanceLessonStatsBridgeDTO {
  taughtHoursByClassId: Record<string, number>;
  nextMonthScheduledByClassId: Record<
    string,
    { sessionsCount: number; scheduledHours: number }
  >;
}

/**
 * Server-only read-only analytics bridge for Module 08 (`08-038` hourly revenue & `08-039` projected revenue).
 */
export async function getTutorFinanceLessonStatsBridge(params: {
  ownerTutorId: string;
  now?: Date;
}): Promise<TutorFinanceLessonStatsBridgeDTO> {
  const refNow = params.now ?? new Date();
  const localToday = formatDateInTimezone(refNow, 'Asia/Ho_Chi_Minh');
  const [yrStr, moStr] = localToday.split('-');
  const curYear = Number(yrStr);
  const curMonth = Number(moStr);
  const nextYear = curMonth === 12 ? curYear + 1 : curYear;
  const nextMonth = curMonth === 12 ? 1 : curMonth + 1;
  const nextMonthPrefix = `${nextYear}-${String(nextMonth).padStart(2, '0')}-`;

  const lessons = await prisma.lesson.findMany({
    where: {
      ownerTutorId: params.ownerTutorId,
      status: { not: 'CANCELLED' },
    },
    select: {
      classId: true,
      status: true,
      scheduledStartAt: true,
      scheduledEndAt: true,
      actualStartedAt: true,
      actualEndedAt: true,
      timezone: true,
    },
  });

  const taughtHoursByClassId: Record<string, number> = {};
  const nextMonthScheduledByClassId: Record<
    string,
    { sessionsCount: number; scheduledHours: number }
  > = {};

  for (const lesson of lessons) {
    if (lesson.status === 'COMPLETED') {
      const start = lesson.actualStartedAt
        ? new Date(lesson.actualStartedAt)
        : new Date(lesson.scheduledStartAt);
      const end = lesson.actualEndedAt
        ? new Date(lesson.actualEndedAt)
        : new Date(lesson.scheduledEndAt);
      const hrs = Math.max(0, end.getTime() - start.getTime()) / 3_600_000;
      taughtHoursByClassId[lesson.classId] = round2(
        (taughtHoursByClassId[lesson.classId] ?? 0) + hrs,
      );
    } else if (lesson.status === 'SCHEDULED' || lesson.status === 'POSTPONED') {
      const localDate = formatDateInTimezone(
        new Date(lesson.scheduledStartAt),
        lesson.timezone || 'Asia/Ho_Chi_Minh',
      );
      if (localDate.startsWith(nextMonthPrefix)) {
        const hrs =
          Math.max(
            0,
            new Date(lesson.scheduledEndAt).getTime() -
              new Date(lesson.scheduledStartAt).getTime(),
          ) / 3_600_000;
        const prev = nextMonthScheduledByClassId[lesson.classId] ?? {
          sessionsCount: 0,
          scheduledHours: 0,
        };
        nextMonthScheduledByClassId[lesson.classId] = {
          sessionsCount: prev.sessionsCount + 1,
          scheduledHours: round2(prev.scheduledHours + hrs),
        };
      }
    }
  }

  return {
    taughtHoursByClassId,
    nextMonthScheduledByClassId,
  };
}
