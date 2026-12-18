import 'server-only';

import type { UserDTO } from '@/modules/accounts/contracts/auth-contract';
import {
  getEnrollmentAssessmentAnalyticsBridge,
  type BridgeSkillAggregateDTO,
  type EnrollmentAssessmentAnalyticsBridgeDTO,
} from '@/modules/assessments/public-api';
import { getEnrollmentLessonAnalyticsBridge } from '@/modules/lessons/public-api';
import type { EnrollmentLessonAnalyticsBridgeDTO } from '@/modules/lessons/contracts/lesson-contract';
import { getLearnerViewedVocabularyBridge } from '@/modules/materials/public-api';
import type {
  AtRiskStudentAlertDTO,
  ClassAnalyticsDetailDTO,
  ClassAnalyticsSummaryRowDTO,
  CreateLearningGoalInput,
  LanguageSkillCategory,
  LearningGoalDTO,
  LearningStreakSummaryDTO,
  LearningTimelineItemDTO,
  PeriodProgressComparisonDTO,
  ProgressComparisonWindow,
  PublishedGradeHistoryItemDTO,
  ReportAggregatedMetricsSnapshotDTO,
  ReportSummaryDTO,
  ScoreTrendPointDTO,
  SkillPerformanceItemDTO,
  StudentAnalyticsDetailDTO,
  StudentAnalyticsRowDTO,
  StudentClassProgressAndReportsDTO,
  StudentPersonalProgressBundleDTO,
  StudentPublishedClassReportItemDTO,
  TutorAnalyticsOverviewDTO,
  UpdateLearningGoalInput,
} from '../contracts/report-contract';
import {
  LANGUAGE_SKILL_CATEGORIES,
  PROGRESS_COMPARISON_WINDOWS,
} from '../contracts/report-contract';
import { canReport } from '../lib/authorization';
import { ReportDomainError } from '../lib/errors';
import {
  computeStreakSummary,
  formatLocalDate,
  normalizeTimezone,
} from '../lib/timezone';
import * as repo from '../repositories/report-repository';
import {
  assertZodSchema,
  CreateLearningGoalSchema,
  parseOptionalTargetDate,
  UpdateLearningGoalSchema,
} from '../validators/report-validators';

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function buildEmptySkillBuckets(): Map<
  LanguageSkillCategory,
  { earnedPoints: number; maxPoints: number; questionCount: number }
> {
  return new Map(
    LANGUAGE_SKILL_CATEGORIES.map((skill) => [
      skill,
      { earnedPoints: 0, maxPoints: 0, questionCount: 0 },
    ]),
  );
}

export function mergeSkillAggregates(
  aggregatesList: BridgeSkillAggregateDTO[][],
): SkillPerformanceItemDTO[] {
  const buckets = buildEmptySkillBuckets();
  for (const aggregates of aggregatesList) {
    for (const item of aggregates) {
      const bucket = buckets.get(item.skill as LanguageSkillCategory);
      if (!bucket) continue;
      bucket.earnedPoints = round2(bucket.earnedPoints + item.earnedPoints);
      bucket.maxPoints = round2(bucket.maxPoints + item.maxPoints);
      bucket.questionCount += item.questionCount;
    }
  }

  return LANGUAGE_SKILL_CATEGORIES.map((skill) => {
    const b = buckets.get(skill)!;
    return {
      skill,
      earnedPoints: b.earnedPoints,
      maxPoints: b.maxPoints,
      accuracyPercent:
        b.maxPoints > 0 ? round2((b.earnedPoints / b.maxPoints) * 100) : null,
      questionCount: b.questionCount,
    };
  });
}

export function computeWeightedAttendanceRate(
  lessons: Array<{
    presentCount: number;
    lateCount: number;
    absentCount: number;
    excusedCount: number;
  }>,
): number {
  let attended = 0;
  let totalDenominator = 0;
  for (const item of lessons) {
    attended += item.presentCount + item.lateCount;
    totalDenominator += item.presentCount + item.lateCount + item.absentCount;
  }
  return totalDenominator > 0 ? round2((attended / totalDenominator) * 100) : 100;
}

export function computeRiskReasons(params: {
  assignedCount: number;
  missingHomeworkCount: number;
  homeworkCompletionRatePercent: number;
  unexcusedAbsencesCount: number;
  recordedAttendanceCount: number;
  attendanceRatePercent: number;
}): AtRiskStudentAlertDTO['riskReasons'] {
  const reasons: AtRiskStudentAlertDTO['riskReasons'] = [];
  if (params.missingHomeworkCount >= 2) {
    reasons.push('FREQUENT_MISSED_HOMEWORK');
  }
  if (
    params.assignedCount >= 1 &&
    params.missingHomeworkCount >= 1 &&
    params.homeworkCompletionRatePercent < 60
  ) {
    reasons.push('LOW_HOMEWORK_COMPLETION');
  }
  if (params.unexcusedAbsencesCount >= 2) {
    reasons.push('FREQUENT_ABSENCES');
  }
  if (params.recordedAttendanceCount >= 2 && params.attendanceRatePercent < 75) {
    reasons.push('LOW_ATTENDANCE_RATE');
  }
  return reasons;
}

function combineDeduplicatedVocabCount(
  assessmentTerms: string[],
  materialTerms: string[],
): number {
  const combined = new Set<string>();
  for (const t of assessmentTerms) {
    const clean = t.trim().toLowerCase();
    if (clean) combined.add(clean);
  }
  for (const t of materialTerms) {
    const clean = t.trim().toLowerCase();
    if (clean) combined.add(clean);
  }
  return combined.size;
}

function mapGoalToDTO(
  goal: {
    id: string;
    studentProfileId: string | null;
    ownerUserId: string;
    title: string;
    description: string | null;
    metricType: LearningGoalDTO['metricType'];
    targetValue: unknown;
    status: LearningGoalDTO['status'];
    targetDate: Date | null;
    createdByRole: string;
    createdAt: Date;
    updatedAt: Date;
  },
  metrics: {
    averagePublishedScorePercent: number | null;
    homeworkCompletionRatePercent: number;
    attendanceRatePercent: number;
    vocabularyLearnedCount: number;
    currentStreakDays: number;
  },
  now: Date = new Date(),
): LearningGoalDTO {
  let currentValue = 0;
  switch (goal.metricType) {
    case 'AVERAGE_SCORE':
      currentValue = metrics.averagePublishedScorePercent ?? 0;
      break;
    case 'HOMEWORK_COMPLETION':
      currentValue = metrics.homeworkCompletionRatePercent;
      break;
    case 'ATTENDANCE_RATE':
      currentValue = metrics.attendanceRatePercent;
      break;
    case 'VOCABULARY_COUNT':
      currentValue = metrics.vocabularyLearnedCount;
      break;
    case 'LEARNING_STREAK':
      currentValue = metrics.currentStreakDays;
      break;
  }

  const targetValue = round2(Number(goal.targetValue));
  const progressPercent =
    targetValue > 0 ? Math.min(100, round2((currentValue / targetValue) * 100)) : 0;

  let effectiveStatus = goal.status;
  if (effectiveStatus === 'ACTIVE') {
    if (currentValue >= targetValue && targetValue > 0) {
      effectiveStatus = 'COMPLETED';
    } else if (goal.targetDate && goal.targetDate.getTime() < now.getTime()) {
      effectiveStatus = 'MISSED';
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
    status: effectiveStatus,
    targetDate: goal.targetDate ? goal.targetDate.toISOString() : null,
    createdByRole: goal.createdByRole === 'TUTOR' ? 'TUTOR' : 'STUDENT',
    createdAt: goal.createdAt.toISOString(),
    updatedAt: goal.updatedAt.toISOString(),
  };
}

async function computeLearnerStreak(params: {
  studentUserId: string | null;
  lessonBridges: EnrollmentLessonAnalyticsBridgeDTO[];
  assessmentBridges: EnrollmentAssessmentAnalyticsBridgeDTO[];
  materialViewInstants?: string[];
  includeGlobalStudyActivityDays?: boolean;
  now?: Date;
}): Promise<LearningStreakSummaryDTO> {
  const tz = params.studentUserId
    ? normalizeTimezone(await repo.findUserTimezone(params.studentUserId))
    : normalizeTimezone(null);

  const localDates: string[] = [];

  for (const lb of params.lessonBridges) {
    for (const d of lb.attendedLocalDates) {
      localDates.push(d);
    }
  }

  for (const ab of params.assessmentBridges) {
    for (const act of ab.submissionActivities) {
      localDates.push(formatLocalDate(new Date(act.submittedAt), tz));
    }
  }

  if (params.materialViewInstants) {
    for (const iso of params.materialViewInstants) {
      localDates.push(formatLocalDate(new Date(iso), tz));
    }
  }

  if (params.studentUserId && params.includeGlobalStudyActivityDays !== false) {
    const activityDays = await repo.findStudyActivityDays(params.studentUserId);
    for (const day of activityDays) {
      localDates.push(day.localDate);
    }
  }

  return computeStreakSummary(localDates, tz, params.now ?? new Date());
}

export async function getTutorAnalyticsOverview(
  actor: UserDTO,
  filters: { classId?: string } = {},
): Promise<TutorAnalyticsOverviewDTO> {
  if (!canReport(actor, 'TUTOR_ANALYTICS_READ')) {
    throw new ReportDomainError('FORBIDDEN');
  }

  if (filters.classId) {
    const cls = await repo.findTutorClassById(filters.classId);
    if (!cls) {
      throw new ReportDomainError('CLASS_NOT_FOUND');
    }
    if (!canReport(actor, 'CLASS_ANALYTICS_READ', { ownerTutorId: cls.ownerTutorId })) {
      throw new ReportDomainError('FORBIDDEN');
    }
  }

  const enrollments = await repo.findTutorActiveEnrollments(actor.id, {
    classId: filters.classId,
  });

  if (enrollments.length === 0) {
    return {
      totalActiveClasses: 0,
      totalActiveStudents: 0,
      totalAssignedHomework: 0,
      totalPendingGrading: 0,
      overallHomeworkCompletionPercent: 0,
      overallAttendanceRatePercent: 100,
      overallAverageScorePercent: null,
      classes: [],
      students: [],
      atRiskAlerts: [],
      scoreTrend: [],
    };
  }

  const enrollmentIds = enrollments.map((e) => e.id);
  const [lessonBridges, assessmentBridges] = await Promise.all([
    getEnrollmentLessonAnalyticsBridge({
      ownerTutorId: actor.id,
      classId: filters.classId,
      enrollmentIds,
    }),
    getEnrollmentAssessmentAnalyticsBridge({
      ownerTutorId: actor.id,
      classId: filters.classId,
      enrollmentIds,
    }),
  ]);

  const lessonByEnrollment = new Map(lessonBridges.map((l) => [l.enrollmentId, l]));
  const assessmentByEnrollment = new Map(
    assessmentBridges.map((a) => [a.enrollmentId, a]),
  );

  // Deduplicated viewed vocab for linked student accounts
  const linkedUserIds = Array.from(
    new Set(
      enrollments
        .map((e) => e.studentProfile.userId)
        .filter((uid): uid is string => Boolean(uid)),
    ),
  );
  const materialVocabByUser = new Map<string, string[]>();
  await Promise.all(
    linkedUserIds.map(async (uid) => {
      const res = await getLearnerViewedVocabularyBridge(uid);
      materialVocabByUser.set(uid, res.normalizedTerms);
    }),
  );

  const studentRows: StudentAnalyticsRowDTO[] = [];
  const atRiskAlerts: AtRiskStudentAlertDTO[] = [];
  const classAccumulator = new Map<
    string,
    {
      classId: string;
      className: string;
      subjectCode: ClassAnalyticsSummaryRowDTO['subjectCode'];
      enrollments: typeof enrollments;
      assignedCount: number;
      submittedCount: number;
      pendingGradingCount: number;
      publishedPercentages: number[];
      lessonsForAttendance: Array<{
        presentCount: number;
        lateCount: number;
        absentCount: number;
        excusedCount: number;
      }>;
      atRiskCount: number;
    }
  >();

  const allPublishedPercentages: number[] = [];
  const scoreTrendPoints: ScoreTrendPointDTO[] = [];

  for (const enrollment of enrollments) {
    const lb = lessonByEnrollment.get(enrollment.id);
    const ab = assessmentByEnrollment.get(enrollment.id);

    const assignedCount = ab?.assignedCount ?? 0;
    const submittedOnTimeCount = ab?.submittedOnTimeCount ?? 0;
    const submittedLateCount = ab?.submittedLateCount ?? 0;
    const missingHomeworkCount = ab?.missingHomeworkCount ?? 0;
    const homeworkCompletionRatePercent = ab?.homeworkCompletionRatePercent ?? 0;
    const averagePublishedScorePercent = ab?.averagePublishedScorePercent ?? null;

    const presentCount = lb?.presentCount ?? 0;
    const lateCount = lb?.lateCount ?? 0;
    const absentCount = lb?.absentCount ?? 0;
    const excusedCount = lb?.excusedCount ?? 0;
    const attendanceRatePercent = lb?.attendanceRatePercent ?? 100;

    const materialTerms = enrollment.studentProfile.userId
      ? materialVocabByUser.get(enrollment.studentProfile.userId) ?? []
      : [];
    const vocabularyLearnedCount = combineDeduplicatedVocabCount(
      ab?.completedFlashcardTerms ?? [],
      materialTerms,
    );

    const riskReasons = computeRiskReasons({
      assignedCount,
      missingHomeworkCount,
      homeworkCompletionRatePercent,
      unexcusedAbsencesCount: lb?.unexcusedAbsentCount ?? absentCount,
      recordedAttendanceCount: presentCount + lateCount + absentCount + excusedCount,
      attendanceRatePercent,
    });
    const isAtRisk = riskReasons.length > 0;

    if (isAtRisk) {
      atRiskAlerts.push({
        enrollmentId: enrollment.id,
        studentProfileId: enrollment.studentProfileId,
        studentName: enrollment.studentProfile.fullName,
        classId: enrollment.classId,
        className: enrollment.class.name,
        missedAssignmentsCount: missingHomeworkCount,
        homeworkCompletionRatePercent,
        unexcusedAbsencesCount: lb?.unexcusedAbsentCount ?? absentCount,
        attendanceRatePercent,
        riskReasons,
      });
    }

    studentRows.push({
      enrollmentId: enrollment.id,
      studentProfileId: enrollment.studentProfileId,
      studentName: enrollment.studentProfile.fullName,
      hasAccount: Boolean(enrollment.studentProfile.userId),
      classId: enrollment.classId,
      className: enrollment.class.name,
      assignedCount,
      submittedOnTimeCount,
      submittedLateCount,
      missingHomeworkCount,
      homeworkCompletionRatePercent,
      averagePublishedScorePercent,
      attendanceRatePercent,
      presentCount,
      absentCount,
      lateCount,
      excusedCount,
      vocabularyLearnedCount,
      isAtRisk,
    });

    if (!classAccumulator.has(enrollment.classId)) {
      classAccumulator.set(enrollment.classId, {
        classId: enrollment.classId,
        className: enrollment.class.name,
        subjectCode: enrollment.class.subject,
        enrollments: [],
        assignedCount: 0,
        submittedCount: 0,
        pendingGradingCount: 0,
        publishedPercentages: [],
        lessonsForAttendance: [],
        atRiskCount: 0,
      });
    }

    const clsBucket = classAccumulator.get(enrollment.classId)!;
    clsBucket.enrollments.push(enrollment);
    clsBucket.assignedCount += assignedCount;
    clsBucket.submittedCount += submittedOnTimeCount + submittedLateCount;
    clsBucket.pendingGradingCount += ab?.pendingGradingCount ?? 0;
    clsBucket.lessonsForAttendance.push({
      presentCount,
      lateCount,
      absentCount,
      excusedCount,
    });
    if (isAtRisk) clsBucket.atRiskCount += 1;

    for (const pg of ab?.publishedGrades ?? []) {
      clsBucket.publishedPercentages.push(pg.percentage);
      allPublishedPercentages.push(pg.percentage);
      scoreTrendPoints.push({
        submissionOrAssignmentId: pg.submissionId,
        title: pg.assignmentTitle,
        date: pg.publishedAt,
        score: pg.score,
        maxPoints: pg.maxPoints,
        percentage: pg.percentage,
      });
    }
  }

  const classRows: ClassAnalyticsSummaryRowDTO[] = Array.from(
    classAccumulator.values(),
  ).map((cls) => ({
    classId: cls.classId,
    className: cls.className,
    subjectCode: cls.subjectCode,
    activeStudentsCount: cls.enrollments.length,
    assignedHomeworkCount: cls.assignedCount,
    pendingGradingCount: cls.pendingGradingCount,
    averagePublishedScorePercent:
      cls.publishedPercentages.length > 0
        ? round2(
            cls.publishedPercentages.reduce((a, b) => a + b, 0) /
              cls.publishedPercentages.length,
          )
        : null,
    homeworkCompletionRatePercent:
      cls.assignedCount > 0
        ? round2((cls.submittedCount / cls.assignedCount) * 100)
        : 0,
    attendanceRatePercent: computeWeightedAttendanceRate(cls.lessonsForAttendance),
    atRiskStudentsCount: cls.atRiskCount,
  }));

  const totalAssignedHomework = classRows.reduce(
    (sum, c) => sum + c.assignedHomeworkCount,
    0,
  );
  const totalSubmittedOverall = studentRows.reduce(
    (sum, s) => sum + s.submittedOnTimeCount + s.submittedLateCount,
    0,
  );
  const totalPendingGrading = classRows.reduce(
    (sum, c) => sum + c.pendingGradingCount,
    0,
  );

  scoreTrendPoints.sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime(),
  );

  const uniqueStudentProfileIds = new Set(enrollments.map((e) => e.studentProfileId));

  return {
    totalActiveClasses: classRows.length,
    totalActiveStudents: uniqueStudentProfileIds.size,
    totalAssignedHomework,
    totalPendingGrading,
    overallHomeworkCompletionPercent:
      totalAssignedHomework > 0
        ? round2((totalSubmittedOverall / totalAssignedHomework) * 100)
        : 0,
    overallAttendanceRatePercent: computeWeightedAttendanceRate(
      studentRows.map((s) => ({
        presentCount: s.presentCount,
        lateCount: s.lateCount,
        absentCount: s.absentCount,
        excusedCount: s.excusedCount,
      })),
    ),
    overallAverageScorePercent:
      allPublishedPercentages.length > 0
        ? round2(
            allPublishedPercentages.reduce((a, b) => a + b, 0) /
              allPublishedPercentages.length,
          )
        : null,
    classes: classRows,
    students: studentRows,
    atRiskAlerts,
    scoreTrend: scoreTrendPoints,
  };
}

export async function getClassAnalyticsDetail(
  actor: UserDTO,
  classId: string,
): Promise<ClassAnalyticsDetailDTO | null> {
  if (!actor || !actor.roles.includes('tutor')) {
    throw new ReportDomainError('FORBIDDEN');
  }

  const cls = await repo.findTutorClassById(classId);
  if (!cls) {
    return null;
  }
  if (!canReport(actor, 'CLASS_ANALYTICS_READ', { ownerTutorId: cls.ownerTutorId })) {
    throw new ReportDomainError('FORBIDDEN');
  }

  const overview = await getTutorAnalyticsOverview(actor, { classId });
  const classSummary = overview.classes[0] ?? {
    classId: cls.id,
    className: cls.name,
    subjectCode: cls.subject,
    activeStudentsCount: 0,
    assignedHomeworkCount: 0,
    pendingGradingCount: 0,
    averagePublishedScorePercent: null,
    homeworkCompletionRatePercent: 0,
    attendanceRatePercent: 100,
    atRiskStudentsCount: 0,
  };

  const assessmentBridges = await getEnrollmentAssessmentAnalyticsBridge({
    ownerTutorId: actor.id,
    classId,
  });

  return {
    classSummary,
    students: overview.students,
    scoreTrend: overview.scoreTrend,
    skillBreakdown: mergeSkillAggregates(
      assessmentBridges.map((a) => a.skillAggregates),
    ),
    atRiskAlerts: overview.atRiskAlerts,
  };
}

export async function getTutorStudentAnalyticsDetail(
  actor: UserDTO,
  studentProfileId: string,
  classId?: string,
): Promise<StudentAnalyticsDetailDTO | null> {
  if (!actor || !actor.roles.includes('tutor')) {
    throw new ReportDomainError('FORBIDDEN');
  }

  const profile = await repo.findStudentProfileById(studentProfileId);
  if (!profile) {
    return null;
  }
  if (
    !canReport(actor, 'STUDENT_ANALYTICS_READ', { ownerTutorId: profile.ownerTutorId })
  ) {
    throw new ReportDomainError('FORBIDDEN');
  }

  if (classId) {
    const cls = await repo.findTutorClassById(classId);
    if (!cls) {
      throw new ReportDomainError('CLASS_NOT_FOUND');
    }
    if (!canReport(actor, 'CLASS_ANALYTICS_READ', { ownerTutorId: cls.ownerTutorId })) {
      throw new ReportDomainError('FORBIDDEN');
    }
  }

  const enrollments = await repo.findTutorActiveEnrollments(actor.id, {
    studentProfileId,
    classId,
  });

  if (enrollments.length === 0) {
    return null;
  }

  const enrollmentIds = enrollments.map((e) => e.id);
  const [lessonBridges, assessmentBridges, materialVocab, goalRows] =
    await Promise.all([
      getEnrollmentLessonAnalyticsBridge({
        ownerTutorId: actor.id,
        classId,
        enrollmentIds,
      }),
      getEnrollmentAssessmentAnalyticsBridge({
        ownerTutorId: actor.id,
        classId,
        enrollmentIds,
      }),
      profile.userId
        ? getLearnerViewedVocabularyBridge(profile.userId)
        : Promise.resolve({ normalizedTerms: [], viewActivityInstants: [] }),
      repo.findGoalsForStudent({
        studentUserId: profile.userId,
        studentProfileIds: [profile.id],
        tutorId: actor.id,
      }),
    ]);

  let assignedCount = 0;
  let submittedOnTimeCount = 0;
  let submittedLateCount = 0;
  let missingHomeworkCount = 0;
  let presentCount = 0;
  let lateCount = 0;
  let absentCount = 0;
  let excusedCount = 0;
  const publishedGradeHistory: PublishedGradeHistoryItemDTO[] = [];
  const flashcardTerms: string[] = [];

  for (const ab of assessmentBridges) {
    assignedCount += ab.assignedCount;
    submittedOnTimeCount += ab.submittedOnTimeCount;
    submittedLateCount += ab.submittedLateCount;
    missingHomeworkCount += ab.missingHomeworkCount;
    publishedGradeHistory.push(...ab.publishedGrades);
    flashcardTerms.push(...ab.completedFlashcardTerms);
  }

  for (const lb of lessonBridges) {
    presentCount += lb.presentCount;
    lateCount += lb.lateCount;
    absentCount += lb.absentCount;
    excusedCount += lb.excusedCount;
  }

  publishedGradeHistory.sort(
    (a, b) => new Date(a.publishedAt).getTime() - new Date(b.publishedAt).getTime(),
  );

  const averagePublishedScorePercent =
    publishedGradeHistory.length > 0
      ? round2(
          publishedGradeHistory.reduce((sum, g) => sum + g.percentage, 0) /
            publishedGradeHistory.length,
        )
      : null;

  const homeworkCompletionRatePercent =
    assignedCount > 0
      ? round2(((submittedOnTimeCount + submittedLateCount) / assignedCount) * 100)
      : 0;

  const attendanceRatePercent = computeWeightedAttendanceRate([
    { presentCount, lateCount, absentCount, excusedCount },
  ]);

  const vocabularyLearnedCount = combineDeduplicatedVocabCount(
    flashcardTerms,
    materialVocab.normalizedTerms,
  );

  const primaryEnrollment = enrollments[0]!;
  const riskReasons = computeRiskReasons({
    assignedCount,
    missingHomeworkCount,
    homeworkCompletionRatePercent,
    unexcusedAbsencesCount: absentCount,
    recordedAttendanceCount: presentCount + lateCount + absentCount + excusedCount,
    attendanceRatePercent,
  });

  const streak = await computeLearnerStreak({
    studentUserId: profile.userId,
    lessonBridges,
    assessmentBridges,
    materialViewInstants: materialVocab.viewActivityInstants,
  });

  const goals = goalRows.map((g) =>
    mapGoalToDTO(g, {
      averagePublishedScorePercent,
      homeworkCompletionRatePercent,
      attendanceRatePercent,
      vocabularyLearnedCount,
      currentStreakDays: streak.currentStreakDays,
    }),
  );

  return {
    studentSummary: {
      enrollmentId: primaryEnrollment.id,
      studentProfileId: profile.id,
      studentName: profile.fullName,
      hasAccount: Boolean(profile.userId),
      classId: primaryEnrollment.classId,
      className: primaryEnrollment.class.name,
      assignedCount,
      submittedOnTimeCount,
      submittedLateCount,
      missingHomeworkCount,
      homeworkCompletionRatePercent,
      averagePublishedScorePercent,
      attendanceRatePercent,
      presentCount,
      absentCount,
      lateCount,
      excusedCount,
      vocabularyLearnedCount,
      isAtRisk: riskReasons.length > 0,
    },
    scoreTrend: publishedGradeHistory.map((g) => ({
      submissionOrAssignmentId: g.submissionId,
      title: g.assignmentTitle,
      date: g.publishedAt,
      score: g.score,
      maxPoints: g.maxPoints,
      percentage: g.percentage,
    })),
    skillBreakdown: mergeSkillAggregates(
      assessmentBridges.map((a) => a.skillAggregates),
    ),
    publishedGradeHistory: [...publishedGradeHistory].reverse(),
    goals,
    streak,
  };
}

function getWindowBounds(
  window: ProgressComparisonWindow,
  now: Date,
): {
  currentStart: Date;
  currentEnd: Date;
  previousStart: Date;
  previousEnd: Date;
  currentLabel: string;
  previousLabel: string;
} {
  const days = window === 'WEEK' ? 7 : window === 'MONTH' ? 30 : 365;
  const msPerDay = 86_400_000;
  const currentEnd = now;
  const currentStart = new Date(now.getTime() - days * msPerDay);
  const previousEnd = new Date(currentStart.getTime() - 1);
  const previousStart = new Date(currentStart.getTime() - days * msPerDay);

  return {
    currentStart,
    currentEnd,
    previousStart,
    previousEnd,
    currentLabel:
      window === 'WEEK'
        ? 'Current 7 days'
        : window === 'MONTH'
          ? 'Current 30 days'
          : 'Current 365 days',
    previousLabel:
      window === 'WEEK'
        ? 'Previous 7 days'
        : window === 'MONTH'
          ? 'Previous 30 days'
          : 'Previous 365 days',
  };
}

async function computePeriodComparison(
  studentUserId: string,
  enrollmentIds: string[],
  window: ProgressComparisonWindow,
  now: Date,
  classScope?: {
    classId: string;
    studentProfileId: string;
    ownerTutorId: string;
  },
): Promise<PeriodProgressComparisonDTO> {
  const bounds = getWindowBounds(window, now);

  const [
    currLessons,
    prevLessons,
    currAssessments,
    prevAssessments,
    currMatVocab,
    prevMatVocab,
  ] = await Promise.all([
    getEnrollmentLessonAnalyticsBridge({
      studentUserId,
      ...(classScope ? { classId: classScope.classId } : {}),
      enrollmentIds,
      rangeStart: bounds.currentStart,
      rangeEnd: bounds.currentEnd,
    }),
    getEnrollmentLessonAnalyticsBridge({
      studentUserId,
      ...(classScope ? { classId: classScope.classId } : {}),
      enrollmentIds,
      rangeStart: bounds.previousStart,
      rangeEnd: bounds.previousEnd,
    }),
    getEnrollmentAssessmentAnalyticsBridge({
      studentUserId,
      ...(classScope ? { classId: classScope.classId } : {}),
      enrollmentIds,
      rangeStart: bounds.currentStart,
      rangeEnd: bounds.currentEnd,
    }),
    getEnrollmentAssessmentAnalyticsBridge({
      studentUserId,
      ...(classScope ? { classId: classScope.classId } : {}),
      enrollmentIds,
      rangeStart: bounds.previousStart,
      rangeEnd: bounds.previousEnd,
    }),
    classScope
      ? repo.findStudentClassViewedVocabulary({
          studentUserId,
          classId: classScope.classId,
          studentProfileId: classScope.studentProfileId,
          ownerTutorId: classScope.ownerTutorId,
          rangeStart: bounds.currentStart,
          rangeEnd: bounds.currentEnd,
        })
      : getLearnerViewedVocabularyBridge(
          studentUserId,
          bounds.currentStart,
          bounds.currentEnd,
        ),
    classScope
      ? repo.findStudentClassViewedVocabulary({
          studentUserId,
          classId: classScope.classId,
          studentProfileId: classScope.studentProfileId,
          ownerTutorId: classScope.ownerTutorId,
          rangeStart: bounds.previousStart,
          rangeEnd: bounds.previousEnd,
        })
      : getLearnerViewedVocabularyBridge(
          studentUserId,
          bounds.previousStart,
          bounds.previousEnd,
        ),
  ]);

  const summarizeScores = (bridges: EnrollmentAssessmentAnalyticsBridgeDTO[]) => {
    const pcts: number[] = [];
    let assigned = 0;
    let submitted = 0;
    const vocab: string[] = [];
    for (const b of bridges) {
      assigned += b.assignedCount;
      submitted += b.submittedOnTimeCount + b.submittedLateCount;
      for (const g of b.publishedGrades) pcts.push(g.percentage);
      vocab.push(...b.completedFlashcardTerms);
    }
    return {
      averagePercent:
        pcts.length > 0
          ? round2(pcts.reduce((a, b) => a + b, 0) / pcts.length)
          : null,
      completionPercent: assigned > 0 ? round2((submitted / assigned) * 100) : 0,
      vocabTerms: vocab,
    };
  };

  const currScoreStats = summarizeScores(currAssessments);
  const prevScoreStats = summarizeScores(prevAssessments);

  const scoreDeltaPercent =
    currScoreStats.averagePercent !== null && prevScoreStats.averagePercent !== null
      ? round2(currScoreStats.averagePercent - prevScoreStats.averagePercent)
      : null;

  const currVocab = combineDeduplicatedVocabCount(
    currScoreStats.vocabTerms,
    currMatVocab.normalizedTerms,
  );
  const prevVocab = combineDeduplicatedVocabCount(
    prevScoreStats.vocabTerms,
    prevMatVocab.normalizedTerms,
  );

  return {
    window,
    currentPeriodLabel: bounds.currentLabel,
    previousPeriodLabel: bounds.previousLabel,
    currentAveragePercent: currScoreStats.averagePercent,
    previousAveragePercent: prevScoreStats.averagePercent,
    scoreDeltaPercent,
    currentCompletionPercent: currScoreStats.completionPercent,
    previousCompletionPercent: prevScoreStats.completionPercent,
    currentAttendancePercent: computeWeightedAttendanceRate(currLessons),
    previousAttendancePercent: computeWeightedAttendanceRate(prevLessons),
    completedLessonsCount: currLessons.reduce(
      (sum, l) => sum + l.completedLessonsCount,
      0,
    ),
    vocabularyLearnedDelta: currVocab - prevVocab,
  };
}

export async function getStudentPersonalProgressBundle(
  actor: UserDTO,
): Promise<StudentPersonalProgressBundleDTO> {
  if (!canReport(actor, 'STUDENT_PROGRESS_READ')) {
    throw new ReportDomainError('FORBIDDEN');
  }

  const now = new Date();
  const enrollments = await repo.findStudentActiveEnrollments(actor.id);
  const enrollmentIds = enrollments.map((e) => e.id);
  const studentProfileIds = Array.from(
    new Set(enrollments.map((e) => e.studentProfileId)),
  );
  const classNameById = new Map(enrollments.map((e) => [e.classId, e.class.name]));

  const [
    lessonBridges,
    assessmentBridges,
    materialVocab,
    goalRows,
    publishedReportRows,
    weekCmp,
    monthCmp,
    yearCmp,
  ] = await Promise.all([
    enrollmentIds.length > 0
      ? getEnrollmentLessonAnalyticsBridge({ studentUserId: actor.id, enrollmentIds })
      : Promise.resolve([]),
    enrollmentIds.length > 0
      ? getEnrollmentAssessmentAnalyticsBridge({
          studentUserId: actor.id,
          enrollmentIds,
        })
      : Promise.resolve([]),
    getLearnerViewedVocabularyBridge(actor.id),
    repo.findGoalsForStudent({
      studentUserId: actor.id,
      studentProfileIds,
    }),
    repo.findStudentPublishedReports(actor.id),
    enrollmentIds.length > 0
      ? computePeriodComparison(actor.id, enrollmentIds, 'WEEK', now)
      : computePeriodComparison(actor.id, [], 'WEEK', now),
    enrollmentIds.length > 0
      ? computePeriodComparison(actor.id, enrollmentIds, 'MONTH', now)
      : computePeriodComparison(actor.id, [], 'MONTH', now),
    enrollmentIds.length > 0
      ? computePeriodComparison(actor.id, enrollmentIds, 'YEAR', now)
      : computePeriodComparison(actor.id, [], 'YEAR', now),
  ]);

  let assignedCount = 0;
  let submittedCount = 0;
  const gradeHistory: PublishedGradeHistoryItemDTO[] = [];
  const flashcardTerms: string[] = [];
  const timeline: LearningTimelineItemDTO[] = [];

  for (const ab of assessmentBridges) {
    assignedCount += ab.assignedCount;
    submittedCount += ab.submittedOnTimeCount + ab.submittedLateCount;
    gradeHistory.push(...ab.publishedGrades);
    flashcardTerms.push(...ab.completedFlashcardTerms);

    for (const act of ab.submissionActivities) {
      timeline.push({
        id: `sub_${act.submissionId}`,
        kind: 'ASSIGNMENT_SUBMITTED',
        title: act.assignmentTitle,
        className: act.className,
        occurredAt: act.submittedAt,
        summary: null,
      });
      if (act.gradePublishedAt) {
        timeline.push({
          id: `grade_${act.submissionId}`,
          kind: 'GRADE_PUBLISHED',
          title: act.assignmentTitle,
          className: act.className,
          occurredAt: act.gradePublishedAt,
          summary: act.percentage !== null ? `${act.percentage}%` : null,
        });
      }
    }
  }

  for (const lb of lessonBridges) {
    const className = classNameById.get(lb.classId) ?? '';
    for (const hl of lb.publishedFeedbackHighlights) {
      timeline.push({
        id: `lesson_${hl.lessonId}`,
        kind: 'LESSON_ATTENDED',
        title: hl.lessonTitle,
        className,
        occurredAt: `${hl.lessonDate}T00:00:00.000Z`,
        summary: hl.parentSummaryNote ?? hl.taughtSummary ?? null,
      });
    }
  }

  const publishedReports = publishedReportRows.map((row) => {
    const metrics = row.draftMetrics as {
      attendance?: { attendanceRatePercent?: number };
      homework?: { completionRatePercent?: number };
      grades?: { averageScorePercent?: number | null };
    } | null;

    if (row.publishedAt) {
      timeline.push({
        id: `report_${row.id}`,
        kind: 'REPORT_PUBLISHED',
        title: `${row.periodType} Report`,
        className: row.class.name,
        occurredAt: row.publishedAt.toISOString(),
        summary: row.tutorComments.slice(0, 140),
      });
    }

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
  });

  gradeHistory.sort(
    (a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime(),
  );
  timeline.sort(
    (a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime(),
  );

  const averagePublishedScorePercent =
    gradeHistory.length > 0
      ? round2(
          gradeHistory.reduce((sum, g) => sum + g.percentage, 0) /
            gradeHistory.length,
        )
      : null;

  const homeworkCompletionRatePercent =
    assignedCount > 0 ? round2((submittedCount / assignedCount) * 100) : 0;

  const attendanceRatePercent = computeWeightedAttendanceRate(lessonBridges);
  const vocabularyLearnedCount = combineDeduplicatedVocabCount(
    flashcardTerms,
    materialVocab.normalizedTerms,
  );

  const streak = await computeLearnerStreak({
    studentUserId: actor.id,
    lessonBridges,
    assessmentBridges,
    materialViewInstants: materialVocab.viewActivityInstants,
    now,
  });

  const goals = goalRows.map((g) =>
    mapGoalToDTO(
      g,
      {
        averagePublishedScorePercent,
        homeworkCompletionRatePercent,
        attendanceRatePercent,
        vocabularyLearnedCount,
        currentStreakDays: streak.currentStreakDays,
      },
      now,
    ),
  );

  const periodComparisons: Record<
    ProgressComparisonWindow,
    PeriodProgressComparisonDTO
  > = {
    [PROGRESS_COMPARISON_WINDOWS[0]]: weekCmp,
    [PROGRESS_COMPARISON_WINDOWS[1]]: monthCmp,
    [PROGRESS_COMPARISON_WINDOWS[2]]: yearCmp,
  };

  return {
    vocabularyLearnedCount,
    averagePublishedScorePercent,
    homeworkCompletionRatePercent,
    attendanceRatePercent,
    streak,
    skillBreakdown: mergeSkillAggregates(
      assessmentBridges.map((a) => a.skillAggregates),
    ),
    periodComparisons,
    goals,
    gradeHistory,
    timeline,
    publishedReports,
  };
}

export async function getStudentClassProgressAndReports(
  actor: UserDTO,
  classId: string,
): Promise<StudentClassProgressAndReportsDTO> {
  if (!actor || !actor.roles.includes('student')) {
    throw new ReportDomainError('FORBIDDEN');
  }

  const normalizedClassId = typeof classId === 'string' ? classId.trim() : '';
  if (!normalizedClassId) {
    throw new ReportDomainError('VALIDATION_ERROR', {
      classId: 'CLASS_ID_REQUIRED',
    });
  }

  const enrollment = await repo.findStudentActiveEnrollmentInClass(
    actor.id,
    normalizedClassId,
  );
  if (
    !enrollment ||
    !canReport(actor, 'STUDENT_CLASS_PROGRESS_READ', {
      hasActiveEnrollment: true,
      studentUserId: enrollment.studentProfile.userId,
    })
  ) {
    throw new ReportDomainError('FORBIDDEN');
  }

  const now = new Date();
  const classScope = {
    classId: enrollment.classId,
    studentProfileId: enrollment.studentProfileId,
    ownerTutorId: enrollment.class.ownerTutorId,
  };

  const [
    lessonBridges,
    assessmentBridges,
    materialVocab,
    goalRows,
    publishedReportRows,
    weekCmp,
    monthCmp,
    yearCmp,
  ] = await Promise.all([
    getEnrollmentLessonAnalyticsBridge({
      studentUserId: actor.id,
      classId: enrollment.classId,
      enrollmentIds: [enrollment.id],
    }),
    getEnrollmentAssessmentAnalyticsBridge({
      studentUserId: actor.id,
      classId: enrollment.classId,
      enrollmentIds: [enrollment.id],
    }),
    repo.findStudentClassViewedVocabulary({
      studentUserId: actor.id,
      classId: enrollment.classId,
      studentProfileId: enrollment.studentProfileId,
      ownerTutorId: enrollment.class.ownerTutorId,
    }),
    repo.findGoalsForStudent({
      studentUserId: actor.id,
      studentProfileIds: [enrollment.studentProfileId],
      tutorId: enrollment.class.ownerTutorId,
    }),
    repo.findStudentPublishedReportsByClass({
      studentUserId: actor.id,
      enrollmentId: enrollment.id,
      classId: enrollment.classId,
    }),
    computePeriodComparison(actor.id, [enrollment.id], 'WEEK', now, classScope),
    computePeriodComparison(actor.id, [enrollment.id], 'MONTH', now, classScope),
    computePeriodComparison(actor.id, [enrollment.id], 'YEAR', now, classScope),
  ]);

  const lb = lessonBridges[0];
  const ab = assessmentBridges[0];

  const assignedHomeworkCount = ab?.assignedCount ?? 0;
  const submittedOnTimeCount = ab?.submittedOnTimeCount ?? 0;
  const submittedLateCount = ab?.submittedLateCount ?? 0;
  const missingHomeworkCount = ab?.missingHomeworkCount ?? 0;
  const submittedCount = submittedOnTimeCount + submittedLateCount;
  const homeworkCompletionRatePercent =
    assignedHomeworkCount > 0
      ? round2((submittedCount / assignedHomeworkCount) * 100)
      : 0;

  const completedLessonsCount = lb?.completedLessonsCount ?? 0;
  const presentCount = lb?.presentCount ?? 0;
  const lateCount = lb?.lateCount ?? 0;
  const absentCount = lb?.absentCount ?? 0;
  const excusedCount = lb?.excusedCount ?? 0;
  const attendanceRatePercent = computeWeightedAttendanceRate(lessonBridges);

  const gradeHistory: PublishedGradeHistoryItemDTO[] = [
    ...(ab?.publishedGrades ?? []),
  ].sort(
    (a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime(),
  );

  const scoreTrend: ScoreTrendPointDTO[] = [...gradeHistory]
    .reverse()
    .map((g) => ({
      submissionOrAssignmentId: g.submissionId,
      title: g.assignmentTitle,
      date: g.publishedAt,
      score: g.score,
      maxPoints: g.maxPoints,
      percentage: g.percentage,
    }));

  const averagePublishedScorePercent =
    gradeHistory.length > 0
      ? round2(
          gradeHistory.reduce((sum, g) => sum + g.percentage, 0) /
            gradeHistory.length,
        )
      : null;

  const vocabularyLearnedCount = combineDeduplicatedVocabCount(
    ab?.completedFlashcardTerms ?? [],
    materialVocab.normalizedTerms,
  );

  const timeline: LearningTimelineItemDTO[] = [];

  for (const act of ab?.submissionActivities ?? []) {
    timeline.push({
      id: `sub_${act.submissionId}`,
      kind: 'ASSIGNMENT_SUBMITTED',
      title: act.assignmentTitle,
      className: enrollment.class.name,
      occurredAt: act.submittedAt,
      summary: null,
    });
    if (act.gradePublishedAt) {
      timeline.push({
        id: `grade_${act.submissionId}`,
        kind: 'GRADE_PUBLISHED',
        title: act.assignmentTitle,
        className: enrollment.class.name,
        occurredAt: act.gradePublishedAt,
        summary: act.percentage !== null ? `${act.percentage}%` : null,
      });
    }
  }

  for (const hl of lb?.publishedFeedbackHighlights ?? []) {
    timeline.push({
      id: `lesson_${hl.lessonId}`,
      kind: 'LESSON_ATTENDED',
      title: hl.lessonTitle,
      className: enrollment.class.name,
      occurredAt: `${hl.lessonDate}T00:00:00.000Z`,
      summary: hl.parentSummaryNote ?? hl.taughtSummary ?? null,
    });
  }

  const publishedReports: ReportSummaryDTO[] = [];
  const publishedReportDetails: StudentPublishedClassReportItemDTO[] = [];

  for (const row of publishedReportRows) {
    const latestDeliveredVersion = row.versions[0];
    if (!latestDeliveredVersion) {
      continue;
    }
    const studentRecipient = latestDeliveredVersion.recipients.find(
      (r) => r.recipientUserId === actor.id && r.recipientRole === 'STUDENT',
    );
    if (!studentRecipient) {
      continue;
    }

    const snapshot =
      latestDeliveredVersion.snapshot as unknown as ReportAggregatedMetricsSnapshotDTO;
    const publishedAtIso = latestDeliveredVersion.publishedAt.toISOString();
    const tutorComments = snapshot.narrative?.tutorComments ?? '';
    const tutorCommentsPreview = tutorComments.slice(0, 140);
    const snapAttendanceRate =
      snapshot.attendance?.attendanceRatePercent ?? 100;
    const snapHomeworkRate = snapshot.homework?.completionRatePercent ?? 0;
    const snapAvgScore = snapshot.grades?.averageScorePercent ?? null;

    timeline.push({
      id: `report_${row.id}`,
      kind: 'REPORT_PUBLISHED',
      title: `${row.periodType} Report`,
      className: enrollment.class.name,
      occurredAt: publishedAtIso,
      summary: tutorCommentsPreview,
    });

    publishedReports.push({
      id: row.id,
      enrollmentId: row.enrollmentId,
      classId: row.classId,
      className: enrollment.class.name,
      studentProfileId: row.studentProfileId,
      studentName: row.studentProfile.fullName,
      hasStudentAccount: true,
      periodType: row.periodType,
      periodStart: row.periodStart.toISOString(),
      periodEnd: row.periodEnd.toISOString(),
      status: 'PUBLISHED',
      currentVersionNumber: latestDeliveredVersion.versionNumber,
      attendanceRatePercent: snapAttendanceRate,
      homeworkCompletionRatePercent: snapHomeworkRate,
      averageScorePercent: snapAvgScore,
      tutorCommentsPreview,
      publishedAt: publishedAtIso,
      updatedAt: publishedAtIso,
    });

    publishedReportDetails.push({
      id: row.id,
      enrollmentId: row.enrollmentId,
      classId: row.classId,
      className: enrollment.class.name,
      periodType: row.periodType,
      periodStart: row.periodStart.toISOString(),
      periodEnd: row.periodEnd.toISOString(),
      currentVersionId: latestDeliveredVersion.id,
      currentVersionNumber: latestDeliveredVersion.versionNumber,
      publishedAt: publishedAtIso,
      firstOpenedAt: studentRecipient.firstOpenedAt
        ? studentRecipient.firstOpenedAt.toISOString()
        : null,
      attendanceRatePercent: snapAttendanceRate,
      homeworkCompletionRatePercent: snapHomeworkRate,
      averageScorePercent: snapAvgScore,
      vocabularyLearnedCount: snapshot.vocabularyLearnedCount ?? 0,
      strengths: snapshot.narrative?.strengths ?? null,
      areasForImprovement: snapshot.narrative?.areasForImprovement ?? null,
      tutorComments,
      tutorCommentsPreview,
      recommendedNextGoals: snapshot.narrative?.recommendedNextGoals ?? [],
    });
  }

  timeline.sort(
    (a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime(),
  );

  const streak = await computeLearnerStreak({
    studentUserId: actor.id,
    lessonBridges,
    assessmentBridges,
    materialViewInstants: materialVocab.viewActivityInstants,
    includeGlobalStudyActivityDays: false,
    now,
  });

  const goals = goalRows.map((g) =>
    mapGoalToDTO(
      g,
      {
        averagePublishedScorePercent,
        homeworkCompletionRatePercent,
        attendanceRatePercent,
        vocabularyLearnedCount,
        currentStreakDays: streak.currentStreakDays,
      },
      now,
    ),
  );

  const periodComparisons: Record<
    ProgressComparisonWindow,
    PeriodProgressComparisonDTO
  > = {
    [PROGRESS_COMPARISON_WINDOWS[0]]: weekCmp,
    [PROGRESS_COMPARISON_WINDOWS[1]]: monthCmp,
    [PROGRESS_COMPARISON_WINDOWS[2]]: yearCmp,
  };

  return {
    classId: enrollment.classId,
    className: enrollment.class.name,
    subjectCode: enrollment.class.subject,
    enrollmentId: enrollment.id,
    assignedHomeworkCount,
    submittedOnTimeCount,
    submittedLateCount,
    missingHomeworkCount,
    homeworkCompletionRatePercent,
    averagePublishedScorePercent,
    attendanceRatePercent,
    completedLessonsCount,
    presentCount,
    lateCount,
    absentCount,
    excusedCount,
    vocabularyLearnedCount,
    streak,
    skillBreakdown: mergeSkillAggregates(
      assessmentBridges.map((a) => a.skillAggregates),
    ),
    periodComparisons,
    goals,
    scoreTrend,
    gradeHistory,
    timeline,
    publishedReports,
    publishedReportDetails,
  };
}

export async function createLearningGoal(
  actor: UserDTO,
  rawInput: CreateLearningGoalInput,
): Promise<LearningGoalDTO> {
  if (!actor || (!actor.roles.includes('tutor') && !actor.roles.includes('student'))) {
    throw new ReportDomainError('FORBIDDEN');
  }

  const input = assertZodSchema(CreateLearningGoalSchema, rawInput);
  const targetDate = parseOptionalTargetDate(input.targetDate) ?? null;

  const isTutorContext = Boolean(input.studentProfileId);
  if (isTutorContext) {
    if (!actor.roles.includes('tutor')) {
      throw new ReportDomainError('FORBIDDEN');
    }
    const profile = await repo.findStudentProfileById(input.studentProfileId!);
    if (!profile) {
      throw new ReportDomainError('STUDENT_PROFILE_NOT_FOUND');
    }
    if (
      !canReport(actor, 'GOAL_CREATE', {
        goalStudentProfileOwnerTutorId: profile.ownerTutorId,
      })
    ) {
      throw new ReportDomainError('FORBIDDEN');
    }

    const created = await repo.createLearningGoalRecord({
      ownerUserId: profile.userId ?? actor.id,
      studentProfileId: profile.id,
      createdByUserId: actor.id,
      createdByRole: 'TUTOR',
      title: input.title,
      description: input.description ?? null,
      metricType: input.metricType,
      targetValue: input.targetValue,
      targetDate,
    });

    const detail = await getTutorStudentAnalyticsDetail(actor, profile.id);
    const matched = detail?.goals.find((g) => g.id === created.id);
    if (matched) return matched;

    return mapGoalToDTO(created, {
      averagePublishedScorePercent: null,
      homeworkCompletionRatePercent: 0,
      attendanceRatePercent: 100,
      vocabularyLearnedCount: 0,
      currentStreakDays: 0,
    });
  }

  // Personal student goal
  if (!actor.roles.includes('student')) {
    throw new ReportDomainError('VALIDATION_ERROR', {
      studentProfileId: 'STUDENT_PROFILE_REQUIRED_FOR_TUTOR',
    });
  }

  if (!canReport(actor, 'GOAL_CREATE', { goalStudentProfileOwnerTutorId: null })) {
    throw new ReportDomainError('FORBIDDEN');
  }

  const created = await repo.createLearningGoalRecord({
    ownerUserId: actor.id,
    studentProfileId: null,
    createdByUserId: actor.id,
    createdByRole: 'STUDENT',
    title: input.title,
    description: input.description ?? null,
    metricType: input.metricType,
    targetValue: input.targetValue,
    targetDate,
  });

  const bundle = await getStudentPersonalProgressBundle(actor);
  const matched = bundle.goals.find((g) => g.id === created.id);
  if (matched) return matched;

  return mapGoalToDTO(created, {
    averagePublishedScorePercent: bundle.averagePublishedScorePercent,
    homeworkCompletionRatePercent: bundle.homeworkCompletionRatePercent,
    attendanceRatePercent: bundle.attendanceRatePercent,
    vocabularyLearnedCount: bundle.vocabularyLearnedCount,
    currentStreakDays: bundle.streak.currentStreakDays,
  });
}

export async function updateLearningGoal(
  actor: UserDTO,
  goalId: string,
  rawInput: UpdateLearningGoalInput,
): Promise<LearningGoalDTO> {
  const existing = await repo.findGoalById(goalId);
  if (!existing) {
    throw new ReportDomainError('GOAL_NOT_FOUND');
  }

  if (
    !canReport(actor, 'GOAL_UPDATE', {
      goalOwnerUserId: existing.ownerUserId,
      goalCreatedByRole:
        existing.createdByRole === 'TUTOR' ? 'TUTOR' : 'STUDENT',
      goalStudentProfileOwnerTutorId:
        existing.studentProfile?.ownerTutorId ?? null,
    })
  ) {
    throw new ReportDomainError('FORBIDDEN');
  }

  const input = assertZodSchema(UpdateLearningGoalSchema, rawInput);
  const targetDate = parseOptionalTargetDate(input.targetDate);

  const updated = await repo.updateLearningGoalRecord(goalId, {
    title: input.title,
    description: input.description,
    targetValue: input.targetValue,
    targetDate,
    status: input.status,
  });

  if (actor.roles.includes('tutor') && existing.studentProfileId) {
    const detail = await getTutorStudentAnalyticsDetail(
      actor,
      existing.studentProfileId,
    );
    const matched = detail?.goals.find((g) => g.id === updated.id);
    if (matched) return matched;
  }

  if (actor.roles.includes('student') && existing.ownerUserId === actor.id) {
    const bundle = await getStudentPersonalProgressBundle(actor);
    const matched = bundle.goals.find((g) => g.id === updated.id);
    if (matched) return matched;
  }

  return mapGoalToDTO(updated, {
    averagePublishedScorePercent: null,
    homeworkCompletionRatePercent: 0,
    attendanceRatePercent: 100,
    vocabularyLearnedCount: 0,
    currentStreakDays: 0,
  });
}

export async function deleteLearningGoal(
  actor: UserDTO,
  goalId: string,
): Promise<{ id: string }> {
  const existing = await repo.findGoalById(goalId);
  if (!existing) {
    throw new ReportDomainError('GOAL_NOT_FOUND');
  }

  if (
    !canReport(actor, 'GOAL_DELETE', {
      goalOwnerUserId: existing.ownerUserId,
      goalCreatedByRole:
        existing.createdByRole === 'TUTOR' ? 'TUTOR' : 'STUDENT',
      goalStudentProfileOwnerTutorId:
        existing.studentProfile?.ownerTutorId ?? null,
    })
  ) {
    throw new ReportDomainError('FORBIDDEN');
  }

  return repo.deleteLearningGoalRecord(goalId);
}
