import 'server-only';

import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db/prisma';
import type {
  LearningGoalMetricType,
  LearningGoalStatus,
  ReportPeriodType,
  ReportStatus,
} from '../contracts/report-contract';

export async function findTutorActiveEnrollments(
  ownerTutorId: string,
  filters: { classId?: string; studentProfileId?: string } = {},
) {
  return prisma.enrollment.findMany({
    where: {
      status: 'ACTIVE',
      ...(filters.classId ? { classId: filters.classId } : {}),
      ...(filters.studentProfileId
        ? { studentProfileId: filters.studentProfileId }
        : {}),
      class: {
        ownerTutorId,
        status: 'ACTIVE',
      },
    },
    select: {
      id: true,
      classId: true,
      studentProfileId: true,
      joinedAt: true,
      class: {
        select: {
          id: true,
          name: true,
          subject: true,
          ownerTutorId: true,
          status: true,
        },
      },
      studentProfile: {
        select: {
          id: true,
          fullName: true,
          userId: true,
          ownerTutorId: true,
        },
      },
    },
    orderBy: [{ class: { name: 'asc' } }, { studentProfile: { fullName: 'asc' } }],
  });
}

export async function findTutorClassById(classId: string) {
  return prisma.class.findUnique({
    where: { id: classId },
    select: {
      id: true,
      ownerTutorId: true,
      name: true,
      subject: true,
      status: true,
    },
  });
}

export async function findStudentProfileById(studentProfileId: string) {
  return prisma.studentProfile.findUnique({
    where: { id: studentProfileId },
    select: {
      id: true,
      ownerTutorId: true,
      userId: true,
      fullName: true,
    },
  });
}

export async function findEnrollmentWithDetails(enrollmentId: string) {
  return prisma.enrollment.findUnique({
    where: { id: enrollmentId },
    select: {
      id: true,
      classId: true,
      studentProfileId: true,
      status: true,
      class: {
        select: {
          id: true,
          name: true,
          subject: true,
          ownerTutorId: true,
          status: true,
        },
      },
      studentProfile: {
        select: {
          id: true,
          fullName: true,
          userId: true,
          ownerTutorId: true,
        },
      },
    },
  });
}

export async function findStudentActiveEnrollments(studentUserId: string) {
  return prisma.enrollment.findMany({
    where: {
      status: 'ACTIVE',
      studentProfile: {
        userId: studentUserId,
      },
    },
    select: {
      id: true,
      classId: true,
      studentProfileId: true,
      joinedAt: true,
      class: {
        select: {
          id: true,
          name: true,
          subject: true,
          ownerTutorId: true,
          status: true,
        },
      },
      studentProfile: {
        select: {
          id: true,
          fullName: true,
          userId: true,
          ownerTutorId: true,
        },
      },
    },
    orderBy: { joinedAt: 'desc' },
  });
}

export async function findStudentActiveEnrollmentInClass(
  studentUserId: string,
  classId: string,
) {
  const rows = await prisma.enrollment.findMany({
    where: {
      classId,
      status: 'ACTIVE',
      class: {
        status: 'ACTIVE',
      },
      studentProfile: {
        userId: studentUserId,
      },
    },
    select: {
      id: true,
      classId: true,
      studentProfileId: true,
      joinedAt: true,
      class: {
        select: {
          id: true,
          name: true,
          subject: true,
          ownerTutorId: true,
          status: true,
        },
      },
      studentProfile: {
        select: {
          id: true,
          fullName: true,
          userId: true,
          ownerTutorId: true,
        },
      },
    },
    orderBy: { joinedAt: 'desc' },
    take: 1,
  });
  return rows[0] ?? null;
}

export async function findStudentClassViewedVocabulary(params: {
  studentUserId: string;
  classId: string;
  studentProfileId: string;
  ownerTutorId: string;
  rangeStart?: Date;
  rangeEnd?: Date;
}): Promise<{ normalizedTerms: string[]; viewActivityInstants: string[] }> {
  const viewLogs = await prisma.materialViewLog.findMany({
    where: {
      viewerUserId: params.studentUserId,
      ...(params.rangeStart || params.rangeEnd
        ? {
            viewedAt: {
              ...(params.rangeStart ? { gte: params.rangeStart } : {}),
              ...(params.rangeEnd ? { lte: params.rangeEnd } : {}),
            },
          }
        : {}),
      material: {
        ownerTutorId: params.ownerTutorId,
        shares: {
          some: {
            revokedAt: null,
            OR: [
              {
                targetType: 'CLASS',
                targetClassId: params.classId,
              },
              {
                targetType: 'STUDENT',
                targetStudentProfileId: params.studentProfileId,
              },
            ],
          },
        },
      },
    },
    select: {
      viewedAt: true,
      material: {
        select: {
          materialType: true,
          flashcardSet: {
            select: {
              cards: {
                select: {
                  term: true,
                },
              },
            },
          },
        },
      },
    },
    orderBy: {
      viewedAt: 'desc',
    },
  });

  const terms = new Set<string>();
  const instants: string[] = [];

  for (const log of viewLogs) {
    instants.push(log.viewedAt.toISOString());
    if (log.material.materialType === 'FLASHCARD_SET' && log.material.flashcardSet) {
      for (const card of log.material.flashcardSet.cards) {
        const clean = card.term.trim().toLowerCase();
        if (clean.length > 0) {
          terms.add(clean);
        }
      }
    }
  }

  return {
    normalizedTerms: Array.from(terms),
    viewActivityInstants: instants,
  };
}

export async function findUserTimezone(userId: string): Promise<string | null> {
  const pref = await prisma.userPreference.findUnique({
    where: { userId },
    select: { timezone: true },
  });
  return pref?.timezone ?? null;
}

export async function findStudyActivityDays(userId: string) {
  return prisma.studyActivityDay.findMany({
    where: { userId },
    select: {
      localDate: true,
      timezone: true,
      activityCount: true,
      sources: true,
    },
    orderBy: { localDate: 'asc' },
  });
}

export async function upsertStudyActivityDay(
  userId: string,
  localDate: string,
  timezone: string,
  source: string,
) {
  const existing = await prisma.studyActivityDay.findUnique({
    where: {
      userId_localDate: { userId, localDate },
    },
    select: {
      id: true,
      sources: true,
    },
  });

  if (existing) {
    const nextSources = existing.sources.includes(source)
      ? existing.sources
      : [...existing.sources, source];
    return prisma.studyActivityDay.update({
      where: { id: existing.id },
      data: {
        activityCount: { increment: 1 },
        timezone,
        sources: nextSources,
      },
    });
  }

  return prisma.studyActivityDay.create({
    data: {
      userId,
      localDate,
      timezone,
      activityCount: 1,
      sources: [source],
    },
  });
}

export async function findGoalsForStudent(params: {
  studentUserId?: string | null;
  studentProfileIds?: string[];
  tutorId?: string;
}) {
  const orConditions: Array<Record<string, unknown>> = [];

  if (params.studentUserId) {
    orConditions.push({ ownerUserId: params.studentUserId });
  }
  if (params.studentProfileIds && params.studentProfileIds.length > 0) {
    orConditions.push({
      studentProfileId: { in: params.studentProfileIds },
      ...(params.tutorId ? { createdByUserId: params.tutorId } : {}),
    });
  }

  if (orConditions.length === 0) {
    return [];
  }

  return prisma.learningGoal.findMany({
    where: {
      OR: orConditions,
    },
    orderBy: { createdAt: 'desc' },
  });
}

export async function findGoalById(goalId: string) {
  return prisma.learningGoal.findUnique({
    where: { id: goalId },
    include: {
      studentProfile: {
        select: {
          id: true,
          ownerTutorId: true,
          userId: true,
        },
      },
    },
  });
}

export async function createLearningGoalRecord(data: {
  ownerUserId: string;
  studentProfileId: string | null;
  createdByUserId: string;
  createdByRole: 'TUTOR' | 'STUDENT';
  title: string;
  description: string | null;
  metricType: LearningGoalMetricType;
  targetValue: number;
  targetDate: Date | null;
}) {
  return prisma.learningGoal.create({
    data: {
      ownerUserId: data.ownerUserId,
      studentProfileId: data.studentProfileId,
      createdByUserId: data.createdByUserId,
      createdByRole: data.createdByRole,
      title: data.title,
      description: data.description,
      metricType: data.metricType,
      targetValue: new Prisma.Decimal(data.targetValue),
      targetDate: data.targetDate,
      status: 'ACTIVE',
    },
  });
}

export async function updateLearningGoalRecord(
  goalId: string,
  data: {
    title?: string;
    description?: string | null;
    targetValue?: number;
    targetDate?: Date | null;
    status?: LearningGoalStatus;
  },
) {
  return prisma.learningGoal.update({
    where: { id: goalId },
    data: {
      ...(data.title !== undefined ? { title: data.title } : {}),
      ...(data.description !== undefined ? { description: data.description } : {}),
      ...(data.targetValue !== undefined
        ? { targetValue: new Prisma.Decimal(data.targetValue) }
        : {}),
      ...(data.targetDate !== undefined ? { targetDate: data.targetDate } : {}),
      ...(data.status !== undefined ? { status: data.status } : {}),
    },
  });
}

export async function deleteLearningGoalRecord(goalId: string) {
  return prisma.learningGoal.delete({
    where: { id: goalId },
    select: { id: true },
  });
}

const REPORT_DETAIL_INCLUDE = {
  class: {
    select: {
      id: true,
      name: true,
      subject: true,
    },
  },
  studentProfile: {
    select: {
      id: true,
      fullName: true,
      userId: true,
    },
  },
  versions: {
    orderBy: { versionNumber: 'desc' as const },
    include: {
      recipients: {
        orderBy: { deliveredAt: 'desc' as const },
        include: {
          recipientUser: {
            select: {
              id: true,
              name: true,
            },
          },
        },
      },
    },
  },
};

export async function findReportsByTutor(
  ownerTutorId: string,
  filters: {
    classId?: string;
    studentProfileId?: string;
    periodType?: ReportPeriodType | 'ALL';
    status?: ReportStatus | 'ALL';
  } = {},
) {
  return prisma.report.findMany({
    where: {
      ownerTutorId,
      ...(filters.classId ? { classId: filters.classId } : {}),
      ...(filters.studentProfileId
        ? { studentProfileId: filters.studentProfileId }
        : {}),
      ...(filters.periodType && filters.periodType !== 'ALL'
        ? { periodType: filters.periodType }
        : {}),
      ...(filters.status && filters.status !== 'ALL'
        ? { status: filters.status }
        : {}),
    },
    include: {
      class: {
        select: {
          id: true,
          name: true,
        },
      },
      studentProfile: {
        select: {
          id: true,
          fullName: true,
          userId: true,
        },
      },
    },
    orderBy: [{ updatedAt: 'desc' }],
  });
}

export async function findReportById(reportId: string) {
  return prisma.report.findUnique({
    where: { id: reportId },
    include: REPORT_DETAIL_INCLUDE,
  });
}

export async function findReportByUniquePeriod(
  enrollmentId: string,
  periodType: ReportPeriodType,
  periodStart: Date,
  periodEnd: Date,
) {
  return prisma.report.findUnique({
    where: {
      enrollmentId_periodType_periodStart_periodEnd: {
        enrollmentId,
        periodType,
        periodStart,
        periodEnd,
      },
    },
    select: { id: true },
  });
}

export async function createReportDraftRecord(data: {
  ownerTutorId: string;
  classId: string;
  enrollmentId: string;
  studentProfileId: string;
  periodType: ReportPeriodType;
  periodStart: Date;
  periodEnd: Date;
  draftMetrics: Prisma.InputJsonValue;
  strengths: string | null;
  areasForImprovement: string | null;
  tutorComments: string;
  recommendedNextGoals: string[];
}) {
  return prisma.report.create({
    data: {
      ownerTutorId: data.ownerTutorId,
      classId: data.classId,
      enrollmentId: data.enrollmentId,
      studentProfileId: data.studentProfileId,
      periodType: data.periodType,
      periodStart: data.periodStart,
      periodEnd: data.periodEnd,
      status: 'DRAFT',
      currentVersionNumber: 0,
      draftMetrics: data.draftMetrics,
      strengths: data.strengths,
      areasForImprovement: data.areasForImprovement,
      tutorComments: data.tutorComments,
      recommendedNextGoals: data.recommendedNextGoals,
    },
    include: REPORT_DETAIL_INCLUDE,
  });
}

export async function updateReportDraftRecord(
  reportId: string,
  data: {
    strengths?: string | null;
    areasForImprovement?: string | null;
    tutorComments?: string;
    recommendedNextGoals?: string[];
    draftMetrics?: Prisma.InputJsonValue;
  },
) {
  return prisma.report.update({
    where: { id: reportId },
    data: {
      ...(data.strengths !== undefined ? { strengths: data.strengths } : {}),
      ...(data.areasForImprovement !== undefined
        ? { areasForImprovement: data.areasForImprovement }
        : {}),
      ...(data.tutorComments !== undefined ? { tutorComments: data.tutorComments } : {}),
      ...(data.recommendedNextGoals !== undefined
        ? { recommendedNextGoals: data.recommendedNextGoals }
        : {}),
      ...(data.draftMetrics !== undefined ? { draftMetrics: data.draftMetrics } : {}),
    },
    include: REPORT_DETAIL_INCLUDE,
  });
}

export async function publishPeriodicReportTx(params: {
  reportId: string;
  actorUserId: string;
  nextVersionNumber: number;
  snapshot: Prisma.InputJsonValue;
  recipientStudentUserId: string | null;
}) {
  const now = new Date();
  return prisma.$transaction(async (tx) => {
    await tx.report.update({
      where: { id: params.reportId },
      data: {
        status: 'PUBLISHED',
        currentVersionNumber: params.nextVersionNumber,
        draftMetrics: params.snapshot,
        publishedAt: now,
      },
    });

    const createdVersion = await tx.reportVersion.create({
      data: {
        reportId: params.reportId,
        versionNumber: params.nextVersionNumber,
        snapshotSchemaVersion: 1,
        snapshot: params.snapshot,
        publishedByUserId: params.actorUserId,
        publishedAt: now,
      },
    });

    if (params.recipientStudentUserId) {
      await tx.reportRecipient.create({
        data: {
          reportVersionId: createdVersion.id,
          recipientUserId: params.recipientStudentUserId,
          recipientRole: 'STUDENT',
          deliveredAt: now,
        },
      });
    }

    await tx.auditEvent.create({
      data: {
        actorUserId: params.actorUserId,
        module: 'reports',
        action: 'REPORT_VERSION_PUBLISHED',
        targetType: 'ReportVersion',
        targetId: createdVersion.id,
        metadata: {
          reportId: params.reportId,
          versionNumber: params.nextVersionNumber,
          sharedWithStudent: Boolean(params.recipientStudentUserId),
        },
      },
    });

    await tx.outboxEvent.create({
      data: {
        topic: 'REPORT_VERSION_PUBLISHED',
        aggregateType: 'ReportVersion',
        aggregateId: createdVersion.id,
        payload: {
          reportId: params.reportId,
          reportVersionId: createdVersion.id,
          versionNumber: params.nextVersionNumber,
          publishedByUserId: params.actorUserId,
          recipientUserIds: params.recipientStudentUserId
            ? [params.recipientStudentUserId]
            : [],
          publishedAt: now.toISOString(),
        },
      },
    });

    const updated = await tx.report.findUnique({
      where: { id: params.reportId },
      include: REPORT_DETAIL_INCLUDE,
    });
    return updated!;
  });
}

export async function archiveReportRecord(reportId: string, actorUserId: string) {
  const now = new Date();
  return prisma.$transaction(async (tx) => {
    const updated = await tx.report.update({
      where: { id: reportId },
      data: {
        status: 'ARCHIVED',
        archivedAt: now,
      },
      select: { id: true },
    });

    await tx.auditEvent.create({
      data: {
        actorUserId,
        module: 'reports',
        action: 'REPORT_ARCHIVED',
        targetType: 'Report',
        targetId: reportId,
        metadata: {
          archivedAt: now.toISOString(),
        },
      },
    });

    return updated;
  });
}

export async function findStudentPublishedReports(studentUserId: string) {
  return prisma.report.findMany({
    where: {
      status: 'PUBLISHED',
      versions: {
        some: {
          recipients: {
            some: {
              recipientUserId: studentUserId,
              recipientRole: 'STUDENT',
            },
          },
        },
      },
    },
    include: {
      class: {
        select: {
          id: true,
          name: true,
        },
      },
      studentProfile: {
        select: {
          id: true,
          fullName: true,
          userId: true,
        },
      },
    },
    orderBy: [{ publishedAt: 'desc' }],
  });
}

export async function findStudentPublishedReportsByClass(params: {
  studentUserId: string;
  enrollmentId: string;
  classId: string;
}) {
  return prisma.report.findMany({
    where: {
      enrollmentId: params.enrollmentId,
      classId: params.classId,
      status: 'PUBLISHED',
      versions: {
        some: {
          recipients: {
            some: {
              recipientUserId: params.studentUserId,
              recipientRole: 'STUDENT',
            },
          },
        },
      },
    },
    include: {
      class: {
        select: {
          id: true,
          name: true,
        },
      },
      studentProfile: {
        select: {
          id: true,
          fullName: true,
          userId: true,
        },
      },
      versions: {
        where: {
          recipients: {
            some: {
              recipientUserId: params.studentUserId,
              recipientRole: 'STUDENT',
            },
          },
        },
        orderBy: { versionNumber: 'desc' },
        take: 1,
        include: {
          recipients: {
            where: {
              recipientUserId: params.studentUserId,
              recipientRole: 'STUDENT',
            },
            select: {
              id: true,
              recipientUserId: true,
              recipientRole: true,
              firstOpenedAt: true,
              deliveredAt: true,
            },
          },
        },
      },
    },
    orderBy: [{ publishedAt: 'desc' }],
  });
}

export async function findStudentPublishedReportDetail(
  reportId: string,
  studentUserId: string,
) {
  return prisma.report.findUnique({
    where: { id: reportId },
    include: {
      versions: {
        where: {
          recipients: {
            some: {
              recipientUserId: studentUserId,
              recipientRole: 'STUDENT',
            },
          },
        },
        orderBy: { versionNumber: 'desc' },
        take: 1,
        include: {
          recipients: {
            where: {
              recipientUserId: studentUserId,
              recipientRole: 'STUDENT',
            },
            include: {
              recipientUser: {
                select: {
                  id: true,
                  name: true,
                },
              },
            },
          },
        },
      },
    },
  });
}

export async function findRecipientByVersionAndUser(
  reportVersionId: string,
  recipientUserId: string,
) {
  return prisma.reportRecipient.findUnique({
    where: {
      reportVersionId_recipientUserId: {
        reportVersionId,
        recipientUserId,
      },
    },
    include: {
      reportVersion: {
        select: {
          id: true,
          report: {
            select: {
              id: true,
              status: true,
            },
          },
        },
      },
    },
  });
}

export async function stampRecipientFirstOpenedAt(recipientId: string): Promise<Date> {
  const existing = await prisma.reportRecipient.findUnique({
    where: { id: recipientId },
    select: { firstOpenedAt: true },
  });
  if (existing?.firstOpenedAt) {
    return existing.firstOpenedAt;
  }

  const now = new Date();
  await prisma.reportRecipient.updateMany({
    where: {
      id: recipientId,
      firstOpenedAt: null,
    },
    data: {
      firstOpenedAt: now,
    },
  });

  const refreshed = await prisma.reportRecipient.findUnique({
    where: { id: recipientId },
    select: { firstOpenedAt: true },
  });
  return refreshed?.firstOpenedAt ?? now;
}
