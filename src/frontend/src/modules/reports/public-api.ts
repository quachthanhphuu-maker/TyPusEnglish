import 'server-only';

import { prisma } from '@/lib/db/prisma';
import { getEnrollmentAssessmentAnalyticsBridge } from '@/modules/assessments/public-api';
import { getEnrollmentLessonAnalyticsBridge } from '@/modules/lessons/public-api';
import { getLearnerViewedVocabularyBridge } from '@/modules/materials/public-api';
import type {
  LearningGoalDTO,
  LearningStreakSummaryDTO,
  PublishedGradeHistoryItemDTO,
  ReportAggregatedMetricsSnapshotDTO,
  ReportSummaryDTO,
  ReportVersionDTO,
  SkillPerformanceItemDTO,
} from './contracts/report-contract';
import { ReportDomainError } from './lib/errors';
import { computeStreakSummary, formatLocalDate, normalizeTimezone } from './lib/timezone';
import * as repo from './repositories/report-repository';
import {
  computeWeightedAttendanceRate,
  mergeSkillAggregates,
  round2,
} from './services/analytics-service';

export interface ChildReportAnalyticsForParentBridgeDTO {
  attendanceRatePercent: number;
  homeworkCompletionRatePercent: number;
  averagePublishedScorePercent: number | null;
  gradeHistory: PublishedGradeHistoryItemDTO[];
  skillBreakdown: SkillPerformanceItemDTO[];
  streak: LearningStreakSummaryDTO;
  goals: LearningGoalDTO[];
  publishedReports: Array<
    ReportSummaryDTO & {
      latestVersionId: string | null;
      acknowledgedAt: string | null;
    }
  >;
}

/**
 * Server-only bridge for Module 07 (`06-023` unlocked, `07-014`, `07-015`, `07-017`, `07-018`).
 * Aggregates read-only child progress and published periodic reports delivered to `parentUserId`.
 */
export async function getChildReportAnalyticsForParentBridge(params: {
  enrollmentId: string;
  ownerTutorId: string;
  studentProfileId: string;
  studentUserId: string | null;
  parentUserId: string;
}): Promise<ChildReportAnalyticsForParentBridgeDTO> {
  const [lessonBridges, assessmentBridges, materialVocab, goalRows, rawReports] =
    await Promise.all([
      getEnrollmentLessonAnalyticsBridge({
        ownerTutorId: params.ownerTutorId,
        enrollmentIds: [params.enrollmentId],
      }),
      getEnrollmentAssessmentAnalyticsBridge({
        ownerTutorId: params.ownerTutorId,
        enrollmentIds: [params.enrollmentId],
      }),
      params.studentUserId
        ? getLearnerViewedVocabularyBridge(params.studentUserId)
        : Promise.resolve({ normalizedTerms: [], viewActivityInstants: [] }),
      repo.findGoalsForStudent({
        studentUserId: params.studentUserId,
        studentProfileIds: [params.studentProfileId],
        tutorId: params.ownerTutorId,
      }),
      prisma.report.findMany({
        where: {
          enrollmentId: params.enrollmentId,
          status: 'PUBLISHED',
          versions: {
            some: {
              recipients: {
                some: {
                  recipientUserId: params.parentUserId,
                  recipientRole: 'PARENT',
                },
              },
            },
          },
        },
        include: {
          class: { select: { id: true, name: true } },
          studentProfile: { select: { id: true, fullName: true, userId: true } },
          versions: {
            orderBy: { versionNumber: 'desc' },
            take: 1,
            include: {
              recipients: {
                where: {
                  recipientUserId: params.parentUserId,
                  recipientRole: 'PARENT',
                },
                select: {
                  id: true,
                  acknowledgedAt: true,
                },
              },
            },
          },
        },
        orderBy: { publishedAt: 'desc' },
      }),
    ]);

  const lb = lessonBridges[0];
  const ab = assessmentBridges[0];
  const attendanceRatePercent = computeWeightedAttendanceRate(lessonBridges);
  const homeworkCompletionRatePercent = ab?.homeworkCompletionRatePercent ?? 0;
  const averagePublishedScorePercent = ab?.averagePublishedScorePercent ?? null;

  const vocabSet = new Set<string>([
    ...(ab?.completedFlashcardTerms ?? []).map((t) => t.trim().toLowerCase()),
    ...materialVocab.normalizedTerms.map((t) => t.trim().toLowerCase()),
  ]);
  const vocabularyLearnedCount = Array.from(vocabSet).filter(Boolean).length;

  const tz = params.studentUserId
    ? normalizeTimezone(await repo.findUserTimezone(params.studentUserId))
    : normalizeTimezone(null);
  const localDates: string[] = [];
  if (lb) localDates.push(...lb.attendedLocalDates);
  if (ab) {
    for (const act of ab.submissionActivities) {
      localDates.push(formatLocalDate(new Date(act.submittedAt), tz));
    }
  }
  for (const iso of materialVocab.viewActivityInstants) {
    localDates.push(formatLocalDate(new Date(iso), tz));
  }
  if (params.studentUserId) {
    const days = await repo.findStudyActivityDays(params.studentUserId);
    for (const d of days) localDates.push(d.localDate);
  }
  const streak = computeStreakSummary(localDates, tz);

  const now = new Date();
  const goals: LearningGoalDTO[] = goalRows.map((goal) => {
    let currentValue = 0;
    switch (goal.metricType) {
      case 'AVERAGE_SCORE':
        currentValue = averagePublishedScorePercent ?? 0;
        break;
      case 'HOMEWORK_COMPLETION':
        currentValue = homeworkCompletionRatePercent;
        break;
      case 'ATTENDANCE_RATE':
        currentValue = attendanceRatePercent;
        break;
      case 'VOCABULARY_COUNT':
        currentValue = vocabularyLearnedCount;
        break;
      case 'LEARNING_STREAK':
        currentValue = streak.currentStreakDays;
        break;
    }
    const targetValue = round2(Number(goal.targetValue));
    const progressPercent =
      targetValue > 0 ? Math.min(100, round2((currentValue / targetValue) * 100)) : 0;
    let status = goal.status;
    if (status === 'ACTIVE') {
      if (currentValue >= targetValue && targetValue > 0) status = 'COMPLETED';
      else if (goal.targetDate && goal.targetDate.getTime() < now.getTime()) {
        status = 'MISSED';
      }
    }
    return {
      id: goal.id,
      studentProfileId: goal.studentProfileId ?? null,
      ownerUserId: goal.ownerUserId,
      title: goal.title,
      description: goal.description ?? null,
      metricType: goal.metricType,
      targetValue,
      currentValue: round2(currentValue),
      progressPercent,
      status,
      targetDate: goal.targetDate ? goal.targetDate.toISOString() : null,
      createdByRole: goal.createdByRole === 'TUTOR' ? 'TUTOR' : 'STUDENT',
      createdAt: goal.createdAt.toISOString(),
      updatedAt: goal.updatedAt.toISOString(),
    };
  });

  const publishedReports = rawReports.map((row) => {
    const metrics = row.draftMetrics as unknown as ReportAggregatedMetricsSnapshotDTO;
    const latestVer = row.versions[0] ?? null;
    const rec = latestVer?.recipients[0] ?? null;

    return {
      id: row.id,
      enrollmentId: row.enrollmentId,
      classId: row.classId,
      className: row.class.name,
      studentProfileId: row.studentProfileId,
      studentName: row.studentProfile.fullName,
      hasStudentAccount: Boolean(row.studentProfile.userId),
      periodType: row.periodType,
      periodStart: row.periodStart.toISOString(),
      periodEnd: row.periodEnd.toISOString(),
      status: row.status,
      currentVersionNumber: row.currentVersionNumber,
      attendanceRatePercent: metrics?.attendance?.attendanceRatePercent ?? 100,
      homeworkCompletionRatePercent: metrics?.homework?.completionRatePercent ?? 0,
      averageScorePercent: metrics?.grades?.averageScorePercent ?? null,
      tutorCommentsPreview: row.tutorComments.slice(0, 140),
      publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
      updatedAt: row.updatedAt.toISOString(),
      latestVersionId: latestVer?.id ?? null,
      acknowledgedAt: rec?.acknowledgedAt ? rec.acknowledgedAt.toISOString() : null,
    };
  });

  return {
    attendanceRatePercent,
    homeworkCompletionRatePercent,
    averagePublishedScorePercent,
    gradeHistory: [...(ab?.publishedGrades ?? [])].sort(
      (a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime(),
    ),
    skillBreakdown: mergeSkillAggregates(ab ? [ab.skillAggregates] : []),
    streak,
    goals,
    publishedReports,
  };
}

export async function getPublishedReportVersionForParentBridge(params: {
  reportId: string;
  enrollmentId: string;
  parentUserId: string;
}): Promise<{
  reportId: string;
  studentName: string;
  className: string;
  periodType: string;
  version: ReportVersionDTO;
  acknowledgedAt: string | null;
  acknowledgmentComment: string | null;
} | null> {
  const report = await prisma.report.findUnique({
    where: { id: params.reportId },
    include: {
      class: { select: { id: true, name: true } },
      studentProfile: { select: { id: true, fullName: true } },
      versions: {
        where: {
          recipients: {
            some: {
              recipientUserId: params.parentUserId,
              recipientRole: 'PARENT',
            },
          },
        },
        orderBy: { versionNumber: 'desc' },
        take: 1,
        include: {
          recipients: {
            where: {
              recipientUserId: params.parentUserId,
              recipientRole: 'PARENT',
            },
            include: {
              recipientUser: { select: { id: true, name: true } },
            },
          },
        },
      },
    },
  });

  if (
    !report ||
    report.status !== 'PUBLISHED' ||
    report.enrollmentId !== params.enrollmentId
  ) {
    return null;
  }

  const version = report.versions[0];
  const recipient = version?.recipients[0];
  if (!version || !recipient) {
    return null;
  }

  if (!recipient.firstOpenedAt) {
    const now = new Date();
    await prisma.reportRecipient.updateMany({
      where: { id: recipient.id, firstOpenedAt: null },
      data: { firstOpenedAt: now },
    });
    recipient.firstOpenedAt = now;
  }

  return {
    reportId: report.id,
    studentName: report.studentProfile.fullName,
    className: report.class.name,
    periodType: report.periodType,
    version: {
      id: version.id,
      versionNumber: version.versionNumber,
      snapshotSchemaVersion: version.snapshotSchemaVersion,
      snapshot: version.snapshot as unknown as ReportAggregatedMetricsSnapshotDTO,
      publishedAt: version.publishedAt.toISOString(),
      publishedByUserId: version.publishedByUserId,
      recipients: version.recipients.map((r) => ({
        id: r.id,
        recipientUserId: r.recipientUserId,
        recipientName: r.recipientUser?.name ?? '',
        recipientRole: r.recipientRole,
        firstOpenedAt: r.firstOpenedAt ? r.firstOpenedAt.toISOString() : null,
        deliveredAt: r.deliveredAt.toISOString(),
      })),
    },
    acknowledgedAt: recipient.acknowledgedAt
      ? recipient.acknowledgedAt.toISOString()
      : null,
    acknowledgmentComment: recipient.acknowledgmentComment ?? null,
  };
}

export async function acknowledgeParentReportRecipientBridge(params: {
  reportVersionId: string;
  enrollmentId: string;
  parentUserId: string;
  comment?: string | null;
}): Promise<{ acknowledgedAt: string }> {
  const recipient = await prisma.reportRecipient.findUnique({
    where: {
      reportVersionId_recipientUserId: {
        reportVersionId: params.reportVersionId,
        recipientUserId: params.parentUserId,
      },
    },
    include: {
      reportVersion: {
        select: {
          id: true,
          report: {
            select: {
              id: true,
              enrollmentId: true,
              status: true,
            },
          },
        },
      },
    },
  });

  if (
    !recipient ||
    recipient.recipientRole !== 'PARENT' ||
    recipient.reportVersion.report.status !== 'PUBLISHED' ||
    recipient.reportVersion.report.enrollmentId !== params.enrollmentId
  ) {
    throw new ReportDomainError('REPORT_NOT_FOUND');
  }

  const now = new Date();
  const normalizedComment =
    typeof params.comment === 'string' && params.comment.trim().length > 0
      ? params.comment.trim()
      : null;

  await prisma.$transaction(async (tx) => {
    await tx.reportRecipient.update({
      where: { id: recipient.id },
      data: {
        firstOpenedAt: recipient.firstOpenedAt ?? now,
        acknowledgedAt: recipient.acknowledgedAt ?? now,
        ...(normalizedComment !== null
          ? { acknowledgmentComment: normalizedComment }
          : {}),
      },
    });

    await tx.auditEvent.create({
      data: {
        actorUserId: params.parentUserId,
        module: 'reports',
        action: 'PARENT_REPORT_ACKNOWLEDGED',
        targetType: 'ReportVersion',
        targetId: params.reportVersionId,
        metadata: {
          reportId: recipient.reportVersion.report.id,
          hasComment: Boolean(normalizedComment),
        },
      },
    });
  });

  const effectiveAt = recipient.acknowledgedAt ?? now;
  return { acknowledgedAt: effectiveAt.toISOString() };
}

export { getStudentClassProgressAndReportsQuery } from './queries';
export type {
  StudentClassProgressAndReportsDTO,
  StudentPublishedClassReportItemDTO,
} from './contracts/report-contract';
