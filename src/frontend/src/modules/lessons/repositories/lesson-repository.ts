import 'server-only';

import { prisma } from '@/lib/db/prisma';
import type { Prisma } from '@prisma/client';
import type {
  AttendanceStatus,
  CalendarLessonsFilter,
  LessonDeliveryMode,
  LessonOccurrenceType,
  LessonStatus,
  RescheduleRequestStatus,
} from '../contracts/lesson-contract';

export type TxClient = Prisma.TransactionClient | typeof prisma;

const LESSON_DETAIL_INCLUDE = {
  class: {
    include: {
      ownerTutor: { select: { id: true, name: true, username: true } },
      enrollments: {
        where: { status: 'ACTIVE' as const },
        include: {
          studentProfile: true,
        },
        orderBy: { joinedAt: 'asc' as const },
      },
    },
  },
  privateNote: true,
  attendances: {
    include: {
      histories: {
        include: {
          changedBy: { select: { id: true, name: true, username: true } },
        },
        orderBy: [{ changedAt: 'desc' as const }, { id: 'desc' as const }],
      },
    },
  },
  parentFeedbacks: true,
  rescheduleRequests: {
    include: {
      requestedBy: { select: { id: true, name: true, username: true } },
    },
    orderBy: { createdAt: 'desc' as const },
  },
} satisfies Prisma.LessonInclude;

// ============================================================================
// CLASSES & ENROLLMENTS LOOKUPS
// ============================================================================

export async function findTutorClassWithEnrollments(
  classId: string,
  ownerTutorId: string,
) {
  return prisma.class.findFirst({
    where: {
      id: classId,
      ownerTutorId,
    },
    include: {
      enrollments: {
        where: { status: 'ACTIVE' },
        include: {
          studentProfile: true,
        },
      },
    },
  });
}

export async function findActiveStudentEnrollmentsByUser(studentUserId: string) {
  return prisma.enrollment.findMany({
    where: {
      status: 'ACTIVE',
      class: { status: 'ACTIVE' },
      studentProfile: {
        userId: studentUserId,
        status: 'ACTIVE',
      },
    },
    include: {
      class: {
        include: {
          ownerTutor: { select: { id: true, name: true, username: true } },
        },
      },
      studentProfile: true,
    },
  });
}

// ============================================================================
// HOLIDAYS REPOSITORY
// ============================================================================

export async function findHolidaysByTutor(ownerTutorId: string) {
  return prisma.tutorHoliday.findMany({
    where: { ownerTutorId },
    orderBy: [{ startDate: 'asc' }, { createdAt: 'asc' }],
  });
}

export async function findHolidayById(holidayId: string, ownerTutorId?: string) {
  return prisma.tutorHoliday.findFirst({
    where: {
      id: holidayId,
      ...(ownerTutorId ? { ownerTutorId } : {}),
    },
  });
}

export async function createTutorHolidayRecord(data: {
  ownerTutorId: string;
  title: string;
  startDate: string;
  endDate: string;
  isRecurringYearly: boolean;
  notes: string | null;
}) {
  return prisma.tutorHoliday.create({ data });
}

export async function deleteTutorHolidayRecord(holidayId: string, ownerTutorId: string) {
  return prisma.tutorHoliday.delete({
    where: {
      id: holidayId,
      ownerTutorId,
    },
  });
}

// ============================================================================
// SERIES REPOSITORY
// ============================================================================

export async function findLessonSeriesByTutor(
  ownerTutorId: string,
  classId?: string,
) {
  return prisma.lessonSeries.findMany({
    where: {
      ownerTutorId,
      ...(classId ? { classId } : {}),
    },
    include: {
      class: { select: { id: true, name: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
}

export async function findLessonSeriesById(seriesId: string, ownerTutorId?: string) {
  return prisma.lessonSeries.findFirst({
    where: {
      id: seriesId,
      ...(ownerTutorId ? { ownerTutorId } : {}),
    },
    include: {
      class: { select: { id: true, name: true } },
    },
  });
}

export async function createLessonSeriesRecord(
  data: {
    ownerTutorId: string;
    classId: string;
    title: string;
    daysOfWeek: number[];
    startTimeLocal: string;
    durationMinutes: number;
    timezone: string;
    seriesStartDate: string;
    seriesEndDate: string;
    deliveryMode: LessonDeliveryMode;
    locationText: string | null;
    meetingUrl: string | null;
    objectives: string[];
    generatedCount: number;
    skippedHolidayCount: number;
  },
  db: TxClient = prisma,
) {
  return db.lessonSeries.create({
    data,
    include: {
      class: { select: { id: true, name: true } },
    },
  });
}

export async function deactivateLessonSeriesAndCancelFutureLessons(
  seriesId: string,
  ownerTutorId: string,
  now: Date = new Date(),
) {
  return prisma.$transaction(async (tx) => {
    const updated = await tx.lessonSeries.update({
      where: {
        id: seriesId,
        ownerTutorId,
      },
      data: {
        isActive: false,
      },
    });

    await tx.lesson.updateMany({
      where: {
        seriesId,
        ownerTutorId,
        status: 'SCHEDULED',
        scheduledStartAt: { gt: now },
      },
      data: {
        status: 'CANCELLED',
        statusReason: 'SERIES_DEACTIVATED',
      },
    });

    return updated;
  });
}

// ============================================================================
// LESSONS REPOSITORY & CONFLICT QUERIES
// ============================================================================

export async function findLessonsForConflictCheck(params: {
  ownerTutorId: string;
  studentProfileIds: string[];
  windowStart: Date;
  windowEnd: Date;
  excludeLessonId?: string;
}) {
  const orConditions: Prisma.LessonWhereInput[] = [
    { ownerTutorId: params.ownerTutorId },
  ];

  if (params.studentProfileIds.length > 0) {
    orConditions.push({
      class: {
        enrollments: {
          some: {
            status: 'ACTIVE',
            studentProfileId: { in: params.studentProfileIds },
          },
        },
      },
    });
  }

  return prisma.lesson.findMany({
    where: {
      ...(params.excludeLessonId ? { id: { not: params.excludeLessonId } } : {}),
      status: { in: ['SCHEDULED', 'COMPLETED'] },
      scheduledStartAt: { lt: params.windowEnd },
      scheduledEndAt: { gt: params.windowStart },
      OR: orConditions,
    },
    include: {
      class: {
        include: {
          enrollments: {
            where: { status: 'ACTIVE' },
            include: {
              studentProfile: { select: { id: true, fullName: true } },
            },
          },
        },
      },
    },
  });
}

export async function findLessonsByTutor(
  ownerTutorId: string,
  filters?: CalendarLessonsFilter,
) {
  const where: Prisma.LessonWhereInput = {
    ownerTutorId,
    ...(filters?.classId ? { classId: filters.classId } : {}),
    ...(filters?.status && filters.status !== 'ALL' ? { status: filters.status } : {}),
  };

  if (filters?.rangeStart && filters?.rangeEnd) {
    where.scheduledStartAt = { lt: new Date(filters.rangeEnd) };
    where.scheduledEndAt = { gt: new Date(filters.rangeStart) };
  } else if (filters?.rangeStart) {
    where.scheduledEndAt = { gt: new Date(filters.rangeStart) };
  } else if (filters?.rangeEnd) {
    where.scheduledStartAt = { lt: new Date(filters.rangeEnd) };
  }

  return prisma.lesson.findMany({
    where,
    orderBy: { scheduledStartAt: 'asc' },
    include: LESSON_DETAIL_INCLUDE,
  });
}

export async function findLessonByIdFull(lessonId: string, ownerTutorId?: string) {
  return prisma.lesson.findFirst({
    where: {
      id: lessonId,
      ...(ownerTutorId ? { ownerTutorId } : {}),
    },
    include: LESSON_DETAIL_INCLUDE,
  });
}

export async function findLessonsForStudentClasses(
  classIds: string[],
  filters?: CalendarLessonsFilter,
) {
  if (classIds.length === 0) return [];
  const where: Prisma.LessonWhereInput = {
    classId: { in: classIds },
    class: { status: 'ACTIVE' },
    ...(filters?.status && filters.status !== 'ALL' ? { status: filters.status } : {}),
  };

  if (filters?.rangeStart && filters?.rangeEnd) {
    where.scheduledStartAt = { lt: new Date(filters.rangeEnd) };
    where.scheduledEndAt = { gt: new Date(filters.rangeStart) };
  } else if (filters?.rangeStart) {
    where.scheduledEndAt = { gt: new Date(filters.rangeStart) };
  } else if (filters?.rangeEnd) {
    where.scheduledStartAt = { lt: new Date(filters.rangeEnd) };
  }

  return prisma.lesson.findMany({
    where,
    orderBy: { scheduledStartAt: 'asc' },
    include: LESSON_DETAIL_INCLUDE,
  });
}

export async function createLessonRecord(
  data: {
    ownerTutorId: string;
    classId: string;
    seriesId?: string | null;
    occurrenceType: LessonOccurrenceType;
    makeupForLessonId?: string | null;
    title: string;
    scheduledStartAt: Date;
    scheduledEndAt: Date;
    timezone: string;
    deliveryMode: LessonDeliveryMode;
    locationText: string | null;
    meetingUrl: string | null;
    objectives: string[];
    plannedContent?: string | null;
    lessonPlanId?: string | null;
    attachedMaterialIds?: string[];
    linkedAssignmentIds?: string[];
    privateNoteContent?: string | null;
  },
  db: TxClient = prisma,
) {
  return db.lesson.create({
    data: {
      ownerTutorId: data.ownerTutorId,
      classId: data.classId,
      seriesId: data.seriesId ?? null,
      occurrenceType: data.occurrenceType,
      makeupForLessonId: data.makeupForLessonId ?? null,
      title: data.title,
      scheduledStartAt: data.scheduledStartAt,
      scheduledEndAt: data.scheduledEndAt,
      timezone: data.timezone,
      status: 'SCHEDULED',
      deliveryMode: data.deliveryMode,
      locationText: data.locationText,
      meetingUrl: data.meetingUrl,
      objectives: data.objectives,
      plannedContent: data.plannedContent ?? null,
      lessonPlanId: data.lessonPlanId ?? null,
      attachedMaterialIds: data.attachedMaterialIds ?? [],
      linkedAssignmentIds: data.linkedAssignmentIds ?? [],
      ...(data.privateNoteContent !== undefined && data.privateNoteContent !== null
        ? {
            privateNote: {
              create: {
                ownerTutorId: data.ownerTutorId,
                content: data.privateNoteContent,
              },
            },
          }
        : {}),
    },
    include: LESSON_DETAIL_INCLUDE,
  });
}

export async function updateLessonAndPrivateNote(
  lessonId: string,
  ownerTutorId: string,
  data: {
    title?: string;
    scheduledStartAt?: Date;
    scheduledEndAt?: Date;
    actualStartedAt?: Date | null;
    actualEndedAt?: Date | null;
    status?: LessonStatus;
    statusReason?: string | null;
    deliveryMode?: LessonDeliveryMode;
    locationText?: string | null;
    meetingUrl?: string | null;
    objectives?: string[];
    plannedContent?: string | null;
    taughtSummary?: string | null;
    topicsToReview?: string[];
    lessonPlanId?: string | null;
    attachedMaterialIds?: string[];
    linkedAssignmentIds?: string[];
    privateNote?: string | null;
    privateFollowUp?: string | null;
  },
) {
  return prisma.$transaction(async (tx) => {
    await tx.lesson.update({
      where: {
        id: lessonId,
        ownerTutorId,
      },
      data: {
        ...(data.title !== undefined ? { title: data.title } : {}),
        ...(data.scheduledStartAt !== undefined ? { scheduledStartAt: data.scheduledStartAt } : {}),
        ...(data.scheduledEndAt !== undefined ? { scheduledEndAt: data.scheduledEndAt } : {}),
        ...(data.actualStartedAt !== undefined ? { actualStartedAt: data.actualStartedAt } : {}),
        ...(data.actualEndedAt !== undefined ? { actualEndedAt: data.actualEndedAt } : {}),
        ...(data.status !== undefined ? { status: data.status } : {}),
        ...(data.statusReason !== undefined ? { statusReason: data.statusReason } : {}),
        ...(data.deliveryMode !== undefined ? { deliveryMode: data.deliveryMode } : {}),
        ...(data.locationText !== undefined ? { locationText: data.locationText } : {}),
        ...(data.meetingUrl !== undefined ? { meetingUrl: data.meetingUrl } : {}),
        ...(data.objectives !== undefined ? { objectives: data.objectives } : {}),
        ...(data.plannedContent !== undefined ? { plannedContent: data.plannedContent } : {}),
        ...(data.taughtSummary !== undefined ? { taughtSummary: data.taughtSummary } : {}),
        ...(data.topicsToReview !== undefined ? { topicsToReview: data.topicsToReview } : {}),
        ...(data.lessonPlanId !== undefined ? { lessonPlanId: data.lessonPlanId } : {}),
        ...(data.attachedMaterialIds !== undefined
          ? { attachedMaterialIds: data.attachedMaterialIds }
          : {}),
        ...(data.linkedAssignmentIds !== undefined
          ? { linkedAssignmentIds: data.linkedAssignmentIds }
          : {}),
      },
    });

    if (data.privateNote !== undefined || data.privateFollowUp !== undefined) {
      await tx.privateLessonNote.upsert({
        where: { lessonId },
        create: {
          lessonId,
          ownerTutorId,
          content: data.privateNote ?? null,
          followUp: data.privateFollowUp ?? null,
        },
        update: {
          ...(data.privateNote !== undefined ? { content: data.privateNote } : {}),
          ...(data.privateFollowUp !== undefined ? { followUp: data.privateFollowUp } : {}),
        },
      });
    }

    return tx.lesson.findFirst({
      where: { id: lessonId, ownerTutorId },
      include: LESSON_DETAIL_INCLUDE,
    });
  });
}

// ============================================================================
// ATTENDANCE, RESCHEDULE, ANALYTICS & OUTBOX/AUDIT REPOSITORY
// ============================================================================

export async function findRescheduleRequestsByTutor(
  ownerTutorId: string,
  status?: RescheduleRequestStatus | 'ALL',
) {
  return prisma.lessonRescheduleRequest.findMany({
    where: {
      ownerTutorId,
      ...(status && status !== 'ALL' ? { status } : {}),
    },
    include: {
      lesson: { select: { id: true, title: true, scheduledStartAt: true, scheduledEndAt: true } },
      class: { select: { id: true, name: true } },
      requestedBy: { select: { id: true, name: true, username: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
}

export async function findRescheduleRequestsByLesson(lessonId: string) {
  return prisma.lessonRescheduleRequest.findMany({
    where: { lessonId },
    include: {
      lesson: { select: { id: true, title: true, scheduledStartAt: true, scheduledEndAt: true } },
      class: { select: { id: true, name: true } },
      requestedBy: { select: { id: true, name: true, username: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
}

export async function findRescheduleRequestById(requestId: string) {
  return prisma.lessonRescheduleRequest.findUnique({
    where: { id: requestId },
    include: {
      lesson: {
        include: {
          class: {
            include: {
              enrollments: {
                where: { status: 'ACTIVE' },
                include: { studentProfile: true },
              },
            },
          },
        },
      },
      class: { select: { id: true, name: true } },
      requestedBy: { select: { id: true, name: true, username: true } },
    },
  });
}

export async function createRescheduleRequestRecord(data: {
  lessonId: string;
  classId: string;
  ownerTutorId: string;
  requestedByUserId: string;
  studentProfileId: string | null;
  proposedStartAt: Date;
  proposedEndAt: Date;
  reason: string;
}) {
  return prisma.lessonRescheduleRequest.create({
    data: {
      ...data,
      status: 'PENDING',
    },
    include: {
      lesson: { select: { id: true, title: true, scheduledStartAt: true, scheduledEndAt: true } },
      class: { select: { id: true, name: true } },
      requestedBy: { select: { id: true, name: true, username: true } },
    },
  });
}

export async function findLessonsForEnrollmentAnalyticsBridge(params: {
  ownerTutorId?: string;
  studentUserId?: string;
  classId?: string;
  enrollmentIds?: string[];
  rangeStart?: Date;
  rangeEnd?: Date;
}) {
  const enrollmentWhere: Prisma.EnrollmentWhereInput = {
    status: 'ACTIVE',
    class: {
      status: 'ACTIVE',
      ...(params.ownerTutorId ? { ownerTutorId: params.ownerTutorId } : {}),
    },
    ...(params.classId ? { classId: params.classId } : {}),
    ...(params.enrollmentIds && params.enrollmentIds.length > 0
      ? { id: { in: params.enrollmentIds } }
      : {}),
    ...(params.studentUserId
      ? { studentProfile: { userId: params.studentUserId, status: 'ACTIVE' } }
      : {}),
  };

  const enrollments = await prisma.enrollment.findMany({
    where: enrollmentWhere,
    select: {
      id: true,
      studentProfileId: true,
      classId: true,
    },
  });

  if (enrollments.length === 0) {
    return { enrollments: [], lessons: [] };
  }

  const classIds = Array.from(new Set(enrollments.map((e) => e.classId)));
  const lessonWhere: Prisma.LessonWhereInput = {
    classId: { in: classIds },
    status: 'COMPLETED',
    ...(params.rangeStart ? { scheduledStartAt: { gte: params.rangeStart } } : {}),
    ...(params.rangeEnd ? { scheduledEndAt: { lte: params.rangeEnd } } : {}),
  };

  // Deliberately EXCLUDE `privateNote` from select/include (`docs/ARCHITECTURE.md` line 32)
  const lessons = await prisma.lesson.findMany({
    where: lessonWhere,
    orderBy: { scheduledStartAt: 'asc' },
    select: {
      id: true,
      classId: true,
      title: true,
      timezone: true,
      scheduledStartAt: true,
      scheduledEndAt: true,
      actualStartedAt: true,
      actualEndedAt: true,
      taughtSummary: true,
      topicsToReview: true,
      attendances: {
        select: {
          enrollmentId: true,
          status: true,
        },
      },
      parentFeedbacks: {
        where: { isPublished: true },
        select: {
          enrollmentId: true,
          comprehensionRating: true,
          participationRating: true,
          individualTopicsToReview: true,
          parentSummaryNote: true,
          isPublished: true,
        },
      },
    },
  });

  return { enrollments, lessons };
}

export async function createOutboxEvent(
  data: {
    topic: string;
    aggregateType: string;
    aggregateId: string;
    payload: Record<string, unknown>;
  },
  db: TxClient = prisma,
) {
  return db.outboxEvent.create({
    data: {
      topic: data.topic,
      aggregateType: data.aggregateType,
      aggregateId: data.aggregateId,
      payload: data.payload as unknown as Prisma.InputJsonValue,
    },
  });
}

export async function createLessonAuditEvent(
  data: {
    actorUserId: string;
    action: string;
    targetType: string;
    targetId: string;
    metadata?: Record<string, unknown>;
  },
  db: TxClient = prisma,
) {
  return db.auditEvent.create({
    data: {
      actorUserId: data.actorUserId,
      module: 'LESSONS',
      action: data.action,
      targetType: data.targetType,
      targetId: data.targetId,
      metadata: (data.metadata as unknown as Prisma.InputJsonValue | undefined) ?? undefined,
    },
  });
}

export type AttendanceStatusType = AttendanceStatus;
