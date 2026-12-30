import 'server-only';

import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db/prisma';
import type { UserDTO } from '@/modules/accounts/contracts/auth-contract';
import { generateProgressInsightForReportBridge } from '@/modules/ai/public-api';
import { getEnrollmentAssessmentAnalyticsBridge } from '@/modules/assessments/public-api';
import { getEnrollmentLessonAnalyticsBridge } from '@/modules/lessons/public-api';
import { getLearnerViewedVocabularyBridge } from '@/modules/materials/public-api';
import { getActiveParentLinksForEnrollment } from '@/modules/parents/public-api';
import type {
  CreatePeriodicReportInput,
  GenerateZaloReportDraftInput,
  PublishPeriodicReportInput,
  ReportAggregatedMetricsSnapshotDTO,
  ReportDetailDTO,
  ReportPeriodType,
  ReportStatus,
  ReportSummaryDTO,
  ReportVersionDTO,
  UpdatePeriodicReportDraftInput,
  ZaloReportCardDraftDTO,
} from '../contracts/report-contract';
import { canReport } from '../lib/authorization';
import { ReportDomainError } from '../lib/errors';
import * as repo from '../repositories/report-repository';
import {
  assertZodSchema,
  CreatePeriodicReportSchema,
  GenerateZaloReportDraftSchema,
  parseReportPeriodBounds,
  PublishPeriodicReportSchema,
  UpdatePeriodicReportDraftSchema,
} from '../validators/report-validators';
import {
  computeWeightedAttendanceRate,
  mergeSkillAggregates,
  round2,
} from './analytics-service';

async function buildAggregatedSnapshot(params: {
  ownerTutorId: string;
  enrollmentId: string;
  studentUserId: string | null;
  periodStart: Date;
  periodEnd: Date;
  narrative: {
    strengths: string | null;
    areasForImprovement: string | null;
    tutorComments: string;
    recommendedNextGoals: string[];
  };
}): Promise<ReportAggregatedMetricsSnapshotDTO> {
  const [lessonBridges, assessmentBridges, materialVocab] = await Promise.all([
    getEnrollmentLessonAnalyticsBridge({
      ownerTutorId: params.ownerTutorId,
      enrollmentIds: [params.enrollmentId],
      rangeStart: params.periodStart,
      rangeEnd: params.periodEnd,
    }),
    getEnrollmentAssessmentAnalyticsBridge({
      ownerTutorId: params.ownerTutorId,
      enrollmentIds: [params.enrollmentId],
      rangeStart: params.periodStart,
      rangeEnd: params.periodEnd,
    }),
    params.studentUserId
      ? getLearnerViewedVocabularyBridge(
          params.studentUserId,
          params.periodStart,
          params.periodEnd,
        )
      : Promise.resolve({ normalizedTerms: [], viewActivityInstants: [] }),
  ]);

  const lb = lessonBridges[0];
  const ab = assessmentBridges[0];

  const presentCount = lb?.presentCount ?? 0;
  const lateCount = lb?.lateCount ?? 0;
  const absentCount = lb?.absentCount ?? 0;
  const excusedCount = lb?.excusedCount ?? 0;
  const attendanceRatePercent = lb
    ? lb.attendanceRatePercent
    : computeWeightedAttendanceRate([]);

  const vocabSet = new Set<string>([
    ...(ab?.completedFlashcardTerms ?? []).map((t) => t.trim().toLowerCase()),
    ...materialVocab.normalizedTerms.map((t) => t.trim().toLowerCase()),
  ]);

  const publishedGrades = ab?.publishedGrades ?? [];
  const averageScorePercent =
    publishedGrades.length > 0
      ? round2(
          publishedGrades.reduce((sum, g) => sum + g.percentage, 0) /
            publishedGrades.length,
        )
      : null;

  return {
    snapshotSchemaVersion: 1,
    periodStart: params.periodStart.toISOString(),
    periodEnd: params.periodEnd.toISOString(),
    attendance: {
      completedLessonsCount: lb?.completedLessonsCount ?? 0,
      presentCount,
      lateCount,
      absentCount,
      excusedCount,
      attendanceRatePercent,
    },
    homework: {
      assignedCount: ab?.assignedCount ?? 0,
      submittedOnTimeCount: ab?.submittedOnTimeCount ?? 0,
      submittedLateCount: ab?.submittedLateCount ?? 0,
      missingCount: ab?.missingHomeworkCount ?? 0,
      completionRatePercent: ab?.homeworkCompletionRatePercent ?? 0,
    },
    grades: {
      gradedPublishedCount: publishedGrades.length,
      averageScorePercent,
      items: publishedGrades.map((g) => ({
        assignmentId: g.assignmentId,
        title: g.assignmentTitle,
        score: g.score,
        maxPoints: g.maxPoints,
        percentage: g.percentage,
        publishedAt: g.publishedAt,
      })),
    },
    skillBreakdown: mergeSkillAggregates(ab ? [ab.skillAggregates] : []),
    vocabularyLearnedCount: Array.from(vocabSet).filter(Boolean).length,
    lessonFeedbackHighlights: (lb?.publishedFeedbackHighlights ?? []).map((hl) => ({
      lessonId: hl.lessonId,
      lessonTitle: hl.lessonTitle,
      lessonDate: hl.lessonDate,
      taughtSummary: hl.taughtSummary,
      parentSummaryNote: hl.parentSummaryNote,
      topicsToReview: hl.topicsToReview,
    })),
    narrative: {
      strengths: params.narrative.strengths,
      areasForImprovement: params.narrative.areasForImprovement,
      tutorComments: params.narrative.tutorComments,
      recommendedNextGoals: params.narrative.recommendedNextGoals,
    },
  };
}

function mapReportSummary(row: {
  id: string;
  enrollmentId: string;
  classId: string;
  studentProfileId: string;
  periodType: ReportPeriodType;
  periodStart: Date;
  periodEnd: Date;
  status: ReportStatus;
  currentVersionNumber: number;
  draftMetrics: unknown;
  tutorComments: string;
  publishedAt: Date | null;
  updatedAt: Date;
  class: { id: string; name: string };
  studentProfile: { id: string; fullName: string; userId: string | null };
}): ReportSummaryDTO {
  const metrics = row.draftMetrics as ReportAggregatedMetricsSnapshotDTO;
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
  };
}

function mapReportVersion(v: {
  id: string;
  versionNumber: number;
  snapshotSchemaVersion: number;
  snapshot: unknown;
  publishedAt: Date;
  publishedByUserId: string;
  recipients: Array<{
    id: string;
    recipientUserId: string;
    recipientRole: 'STUDENT' | 'PARENT';
    firstOpenedAt: Date | null;
    deliveredAt: Date;
    recipientUser?: { id: string; name: string | null } | null;
  }>;
}): ReportVersionDTO {
  return {
    id: v.id,
    versionNumber: v.versionNumber,
    snapshotSchemaVersion: v.snapshotSchemaVersion,
    snapshot: v.snapshot as ReportAggregatedMetricsSnapshotDTO,
    publishedAt: v.publishedAt.toISOString(),
    publishedByUserId: v.publishedByUserId,
    recipients: v.recipients.map((r) => ({
      id: r.id,
      recipientUserId: r.recipientUserId,
      recipientName: r.recipientUser?.name ?? '',
      recipientRole: r.recipientRole,
      firstOpenedAt: r.firstOpenedAt ? r.firstOpenedAt.toISOString() : null,
      deliveredAt: r.deliveredAt.toISOString(),
    })),
  };
}

function mapReportDetail(
  row: NonNullable<Awaited<ReturnType<typeof repo.findReportById>>>,
): ReportDetailDTO {
  return {
    ...mapReportSummary(row),
    draftMetrics: row.draftMetrics as unknown as ReportAggregatedMetricsSnapshotDTO,
    strengths: row.strengths ?? null,
    areasForImprovement: row.areasForImprovement ?? null,
    tutorComments: row.tutorComments,
    recommendedNextGoals: row.recommendedNextGoals ?? [],
    versions: row.versions.map(mapReportVersion),
    parentSharingBlockedReason: 'PARENT_LINK_MODULE_07_PENDING',
  };
}

export async function listTutorPeriodicReports(
  actor: UserDTO,
  filters: {
    classId?: string;
    studentProfileId?: string;
    periodType?: ReportPeriodType | 'ALL';
    status?: ReportStatus | 'ALL';
  } = {},
): Promise<ReportSummaryDTO[]> {
  if (!canReport(actor, 'REPORT_LIST')) {
    throw new ReportDomainError('FORBIDDEN');
  }

  const rows = await repo.findReportsByTutor(actor.id, filters);
  return rows.map(mapReportSummary);
}

export async function getTutorPeriodicReportDetail(
  actor: UserDTO,
  reportId: string,
): Promise<ReportDetailDTO | null> {
  if (!actor || !actor.roles.includes('tutor')) {
    throw new ReportDomainError('FORBIDDEN');
  }

  const row = await repo.findReportById(reportId);
  if (!row) {
    return null;
  }

  if (!canReport(actor, 'REPORT_READ', { ownerTutorId: row.ownerTutorId })) {
    throw new ReportDomainError('FORBIDDEN');
  }

  return mapReportDetail(row);
}

export async function createPeriodicReport(
  actor: UserDTO,
  rawInput: CreatePeriodicReportInput,
): Promise<ReportDetailDTO> {
  if (!canReport(actor, 'REPORT_CREATE')) {
    throw new ReportDomainError('FORBIDDEN');
  }

  const input = assertZodSchema(CreatePeriodicReportSchema, rawInput);
  const { periodStart, periodEnd } = parseReportPeriodBounds(
    input.periodStart,
    input.periodEnd,
  );

  const enrollment = await repo.findEnrollmentWithDetails(input.enrollmentId);
  if (!enrollment || enrollment.status !== 'ACTIVE') {
    throw new ReportDomainError('ENROLLMENT_NOT_FOUND');
  }
  if (enrollment.class.ownerTutorId !== actor.id) {
    throw new ReportDomainError('FORBIDDEN');
  }

  const duplicate = await repo.findReportByUniquePeriod(
    enrollment.id,
    input.periodType,
    periodStart,
    periodEnd,
  );
  if (duplicate) {
    throw new ReportDomainError('REPORT_ALREADY_EXISTS_FOR_PERIOD', {
      periodStart: 'REPORT_ALREADY_EXISTS_FOR_PERIOD',
    });
  }

  const narrative = {
    strengths: input.strengths ?? null,
    areasForImprovement: input.areasForImprovement ?? null,
    tutorComments: input.tutorComments,
    recommendedNextGoals: input.recommendedNextGoals ?? [],
  };

  const draftSnapshot = await buildAggregatedSnapshot({
    ownerTutorId: actor.id,
    enrollmentId: enrollment.id,
    studentUserId: enrollment.studentProfile.userId ?? null,
    periodStart,
    periodEnd,
    narrative,
  });

  const created = await repo.createReportDraftRecord({
    ownerTutorId: actor.id,
    classId: enrollment.classId,
    enrollmentId: enrollment.id,
    studentProfileId: enrollment.studentProfileId,
    periodType: input.periodType,
    periodStart,
    periodEnd,
    draftMetrics: draftSnapshot as unknown as Prisma.InputJsonValue,
    strengths: narrative.strengths,
    areasForImprovement: narrative.areasForImprovement,
    tutorComments: narrative.tutorComments,
    recommendedNextGoals: narrative.recommendedNextGoals,
  });

  if (input.publishNow) {
    return publishPeriodicReport(actor, created.id, {
      shareWithLinkedStudent: true,
    });
  }

  return mapReportDetail(created);
}

export async function updatePeriodicReportDraft(
  actor: UserDTO,
  reportId: string,
  rawInput: UpdatePeriodicReportDraftInput,
): Promise<ReportDetailDTO> {
  const existing = await repo.findReportById(reportId);
  if (!existing) {
    throw new ReportDomainError('REPORT_NOT_FOUND');
  }
  if (!canReport(actor, 'REPORT_UPDATE', { ownerTutorId: existing.ownerTutorId })) {
    throw new ReportDomainError('FORBIDDEN');
  }
  if (existing.status === 'ARCHIVED') {
    throw new ReportDomainError('REPORT_ARCHIVED');
  }

  const input = assertZodSchema(UpdatePeriodicReportDraftSchema, rawInput);
  const nextNarrative = {
    strengths:
      input.strengths !== undefined ? input.strengths : existing.strengths ?? null,
    areasForImprovement:
      input.areasForImprovement !== undefined
        ? input.areasForImprovement
        : existing.areasForImprovement ?? null,
    tutorComments:
      input.tutorComments !== undefined
        ? input.tutorComments
        : existing.tutorComments,
    recommendedNextGoals:
      input.recommendedNextGoals !== undefined
        ? input.recommendedNextGoals
        : existing.recommendedNextGoals ?? [],
  };

  let nextMetrics: Prisma.InputJsonValue | undefined;
  if (input.refreshAggregatedMetrics) {
    const refreshed = await buildAggregatedSnapshot({
      ownerTutorId: actor.id,
      enrollmentId: existing.enrollmentId,
      studentUserId: existing.studentProfile.userId ?? null,
      periodStart: existing.periodStart,
      periodEnd: existing.periodEnd,
      narrative: nextNarrative,
    });
    nextMetrics = refreshed as unknown as Prisma.InputJsonValue;
  } else {
    const currentSnapshot =
      existing.draftMetrics as unknown as ReportAggregatedMetricsSnapshotDTO;
    nextMetrics = {
      ...currentSnapshot,
      narrative: nextNarrative,
    } as unknown as Prisma.InputJsonValue;
  }

  const updated = await repo.updateReportDraftRecord(reportId, {
    strengths: nextNarrative.strengths,
    areasForImprovement: nextNarrative.areasForImprovement,
    tutorComments: nextNarrative.tutorComments,
    recommendedNextGoals: nextNarrative.recommendedNextGoals,
    draftMetrics: nextMetrics,
  });

  return mapReportDetail(updated);
}

export async function publishPeriodicReport(
  actor: UserDTO,
  reportId: string,
  rawInput: PublishPeriodicReportInput = {},
): Promise<ReportDetailDTO> {
  const existing = await repo.findReportById(reportId);
  if (!existing) {
    throw new ReportDomainError('REPORT_NOT_FOUND');
  }
  if (!canReport(actor, 'REPORT_PUBLISH', { ownerTutorId: existing.ownerTutorId })) {
    throw new ReportDomainError('FORBIDDEN');
  }
  if (existing.status === 'ARCHIVED') {
    throw new ReportDomainError('REPORT_ARCHIVED');
  }

  const input = assertZodSchema(PublishPeriodicReportSchema, rawInput ?? {});
  const shareWithLinkedStudent = input.shareWithLinkedStudent ?? true;

  const snapshot = await buildAggregatedSnapshot({
    ownerTutorId: actor.id,
    enrollmentId: existing.enrollmentId,
    studentUserId: existing.studentProfile.userId ?? null,
    periodStart: existing.periodStart,
    periodEnd: existing.periodEnd,
    narrative: {
      strengths: existing.strengths ?? null,
      areasForImprovement: existing.areasForImprovement ?? null,
      tutorComments: existing.tutorComments,
      recommendedNextGoals: existing.recommendedNextGoals ?? [],
    },
  });

  const recipientStudentUserId =
    shareWithLinkedStudent && existing.studentProfile.userId
      ? existing.studentProfile.userId
      : null;

  const published = await repo.publishPeriodicReportTx({
    reportId: existing.id,
    actorUserId: actor.id,
    nextVersionNumber: existing.currentVersionNumber + 1,
    snapshot: snapshot as unknown as Prisma.InputJsonValue,
    recipientStudentUserId,
  });

  // 06-023: Unlock active ParentLink recipients (`recipientRole: 'PARENT'`)
  const activeParentLinks = await getActiveParentLinksForEnrollment(
    existing.enrollmentId,
  );
  const latestVersion = published.versions[0];
  if (latestVersion && activeParentLinks.length > 0) {
    const deliveredAt = new Date();
    const seenParentIds = new Set<string>();
    for (const link of activeParentLinks) {
      if (seenParentIds.has(link.parentUserId)) continue;
      seenParentIds.add(link.parentUserId);
      await prisma.reportRecipient.create({
        data: {
          reportVersionId: latestVersion.id,
          recipientUserId: link.parentUserId,
          recipientRole: 'PARENT',
          deliveredAt,
        },
      });
    }
    const refreshed = await repo.findReportById(existing.id);
    if (refreshed) {
      return mapReportDetail(refreshed);
    }
  }

  return mapReportDetail(published);
}

export async function archivePeriodicReport(
  actor: UserDTO,
  reportId: string,
): Promise<{ id: string }> {
  const existing = await repo.findReportById(reportId);
  if (!existing) {
    throw new ReportDomainError('REPORT_NOT_FOUND');
  }
  if (!canReport(actor, 'REPORT_ARCHIVE', { ownerTutorId: existing.ownerTutorId })) {
    throw new ReportDomainError('FORBIDDEN');
  }
  if (existing.status === 'ARCHIVED') {
    return { id: existing.id };
  }
  await repo.archiveReportRecord(existing.id, actor.id);
  return { id: existing.id };
}

export async function getStudentPublishedReportDetail(
  actor: UserDTO,
  reportId: string,
): Promise<ReportVersionDTO | null> {
  if (!actor || !actor.roles.includes('student')) {
    throw new ReportDomainError('FORBIDDEN');
  }

  const report = await repo.findStudentPublishedReportDetail(reportId, actor.id);
  if (!report || report.status !== 'PUBLISHED') {
    return null;
  }

  const version = report.versions[0];
  if (!version) {
    return null;
  }

  const recipient = version.recipients.find((r) => r.recipientUserId === actor.id);
  if (
    !recipient ||
    !canReport(actor, 'STUDENT_REPORT_READ', {
      recipientUserId: recipient.recipientUserId,
    })
  ) {
    throw new ReportDomainError('FORBIDDEN');
  }

  return mapReportVersion(version);
}

export async function markStudentReportOpened(
  actor: UserDTO,
  reportVersionId: string,
): Promise<{ firstOpenedAt: string }> {
  if (!actor || !actor.roles.includes('student')) {
    throw new ReportDomainError('FORBIDDEN');
  }

  const recipient = await repo.findRecipientByVersionAndUser(
    reportVersionId,
    actor.id,
  );
  if (!recipient || recipient.reportVersion.report.status !== 'PUBLISHED') {
    throw new ReportDomainError('REPORT_NOT_FOUND');
  }

  if (
    !canReport(actor, 'STUDENT_REPORT_OPEN', {
      recipientUserId: recipient.recipientUserId,
    })
  ) {
    throw new ReportDomainError('FORBIDDEN');
  }

  const openedAt = await repo.stampRecipientFirstOpenedAt(recipient.id);
  return { firstOpenedAt: openedAt.toISOString() };
}

function formatZaloPeriodLabel(params: {
  periodType: 'WEEKLY' | 'MONTHLY';
  periodStart: Date;
  periodEnd: Date;
  locale: 'vi' | 'en';
}): string {
  const { periodType, periodStart, periodEnd, locale } = params;
  const sameMonth =
    periodStart.getUTCFullYear() === periodEnd.getUTCFullYear() &&
    periodStart.getUTCMonth() === periodEnd.getUTCMonth();

  if (periodType === 'MONTHLY' && sameMonth) {
    if (locale === 'en') {
      return new Intl.DateTimeFormat('en-US', {
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
      }).format(periodStart);
    }
    const mm = String(periodStart.getUTCMonth() + 1).padStart(2, '0');
    return `Tháng ${mm}/${periodStart.getUTCFullYear()}`;
  }

  if (locale === 'en') {
    const fmt = new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'UTC',
    });
    return `${fmt.format(periodStart)} – ${fmt.format(periodEnd)}`;
  }

  const pad = (n: number) => String(n).padStart(2, '0');
  const startStr = `${pad(periodStart.getUTCDate())}/${pad(periodStart.getUTCMonth() + 1)}`;
  const endStr = `${pad(periodEnd.getUTCDate())}/${pad(periodEnd.getUTCMonth() + 1)}/${periodEnd.getUTCFullYear()}`;
  return `${startStr} – ${endStr}`;
}

export async function generateZaloReportDraft(
  actor: UserDTO,
  rawInput: GenerateZaloReportDraftInput,
): Promise<ZaloReportCardDraftDTO> {
  if (!canReport(actor, 'REPORT_CREATE')) {
    throw new ReportDomainError('FORBIDDEN');
  }

  const input = assertZodSchema(GenerateZaloReportDraftSchema, rawInput);
  const { periodStart, periodEnd } = parseReportPeriodBounds(
    input.periodStart,
    input.periodEnd,
  );

  const enrollment = await repo.findEnrollmentWithDetails(input.enrollmentId);
  if (!enrollment || enrollment.status !== 'ACTIVE') {
    throw new ReportDomainError('ENROLLMENT_NOT_FOUND');
  }
  if (
    !canReport(actor, 'STUDENT_ANALYTICS_READ', {
      ownerTutorId: enrollment.class.ownerTutorId,
    })
  ) {
    throw new ReportDomainError('FORBIDDEN');
  }

  // Strictly aggregate attendance, published feedback highlights, & assessments ONLY
  // (Zero Tuition imports, zero PrivateLessonNote access!)
  const [lessonBridges, assessmentBridges] = await Promise.all([
    getEnrollmentLessonAnalyticsBridge({
      ownerTutorId: actor.id,
      enrollmentIds: [enrollment.id],
      rangeStart: periodStart,
      rangeEnd: periodEnd,
    }),
    getEnrollmentAssessmentAnalyticsBridge({
      ownerTutorId: actor.id,
      enrollmentIds: [enrollment.id],
      rangeStart: periodStart,
      rangeEnd: periodEnd,
    }),
  ]);

  const lb = lessonBridges[0];
  const ab = assessmentBridges[0];

  const completedSessionsCount = lb?.completedLessonsCount ?? 0;
  const attendanceRatePercent = lb
    ? lb.attendanceRatePercent
    : computeWeightedAttendanceRate([]);
  const homeworkCompletionPercent = ab?.homeworkCompletionRatePercent ?? 0;

  const publishedGrades = ab?.publishedGrades ?? [];
  const averageScorePercent =
    publishedGrades.length > 0
      ? round2(
          publishedGrades.reduce((sum, g) => sum + g.percentage, 0) /
            publishedGrades.length,
        )
      : null;

  const mergedSkills = mergeSkillAggregates(ab ? [ab.skillAggregates] : []);
  let weakestSkill: string | null = null;
  let lowestAccuracy = 101;
  for (const sk of mergedSkills) {
    if (sk.accuracyPercent !== null && sk.accuracyPercent < lowestAccuracy) {
      lowestAccuracy = sk.accuracyPercent;
      weakestSkill = sk.skill;
    }
  }

  const periodLabel = formatZaloPeriodLabel({
    periodType: input.periodType,
    periodStart,
    periodEnd,
    locale: input.locale,
  });

  const publishedFeedbackSummaries = (lb?.publishedFeedbackHighlights ?? [])
    .map((hl) => hl.parentSummaryNote ?? hl.taughtSummary ?? '')
    .map((s) => s.trim())
    .filter((s) => s.length > 0)
    .slice(0, 5);

  const { insight, providerName } =
    await generateProgressInsightForReportBridge({
      enrollmentId: enrollment.id,
      horizon: input.periodType,
      attendanceRatePercent,
      homeworkCompletionPercent,
      averageScorePercent,
      scoreTrendPercentages: publishedGrades.map((g) => g.percentage),
      weakestSkill,
      locale: input.locale,
      completedSessionsCount,
      subjectCode: enrollment.class.subject,
      periodLabel,
      publishedFeedbackSummaries,
      redactNames: [enrollment.studentProfile.fullName],
    });

  return {
    enrollmentId: enrollment.id,
    studentName: enrollment.studentProfile.fullName,
    className: enrollment.class.name,
    subjectCode: enrollment.class.subject,
    periodLabel,
    attendanceRatePercent,
    completedSessionsCount,
    averageScorePercent,
    homeworkCompletionPercent,
    narrativeText: insight.parentReportDraftNarrative,
    strengths: insight.strengths,
    areasForImprovement: insight.weaknesses,
    nextGoals: insight.recommendedNextGoals,
    providerName,
  };
}
