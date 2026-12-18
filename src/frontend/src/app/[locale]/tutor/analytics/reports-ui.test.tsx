import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import enMessages from '../../../../../messages/en.json';
import viMessages from '../../../../../messages/vi.json';
import type {
  ReportDetailDTO,
  ReportVersionDTO,
  StudentPersonalProgressBundleDTO,
  TutorAnalyticsOverviewDTO,
} from '@/modules/reports/contracts/report-contract';

vi.mock('server-only', () => ({}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
  }),
  usePathname: () => '/vi/tutor/analytics',
}));

vi.mock('next-intl/server', () => ({
  getTranslations: vi.fn(async (namespace: string) => {
    const parts = namespace.split('.');
    let node: Record<string, unknown> = enMessages as Record<string, unknown>;
    for (const p of parts) {
      node = (node?.[p] as Record<string, unknown>) ?? {};
    }
    return (key: string) => String(node[key] ?? key);
  }),
}));

vi.mock('@/modules/reports/actions', () => ({
  createLearningGoalAction: vi.fn(),
  updateLearningGoalAction: vi.fn(),
  deleteLearningGoalAction: vi.fn(),
  createPeriodicReportAction: vi.fn(),
  updatePeriodicReportDraftAction: vi.fn(),
  publishPeriodicReportAction: vi.fn(),
  archivePeriodicReportAction: vi.fn(),
  markStudentReportOpenedAction: vi.fn(),
}));

vi.mock('@/modules/parents/queries', () => ({
  getParentChildOverviewBundleQuery: vi.fn(async () => null),
}));

vi.mock('@/modules/parents/actions', () => ({
  redeemParentInvitationAction: vi.fn(),
  submitParentLinkRequestAction: vi.fn(),
}));

import { TutorAnalyticsClient } from './tutor-analytics-client';
import { TutorReportDetailClient } from '../reports/[reportId]/tutor-report-detail-client';
import { StudentProgressClient } from '../../student/progress/student-progress-client';
import { StudentReportReaderClient } from '../../student/progress/reports/[reportId]/student-report-reader-client';
import ParentReportsPage from '../../parent/reports/page';

function collectKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  const keys: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      keys.push(...collectKeys(v as Record<string, unknown>, full));
    } else {
      keys.push(full);
    }
  }
  return keys;
}

const SAMPLE_OVERVIEW: TutorAnalyticsOverviewDTO = {
  totalActiveClasses: 2,
  totalActiveStudents: 14,
  totalAssignedHomework: 18,
  totalPendingGrading: 4,
  overallHomeworkCompletionPercent: 86,
  overallAttendanceRatePercent: 93,
  overallAverageScorePercent: 84,
  classes: [
    {
      classId: 'cls_01',
      className: 'IELTS Intensive 6.5+',
      subjectCode: 'ENGLISH',
      activeStudentsCount: 8,
      assignedHomeworkCount: 10,
      pendingGradingCount: 3,
      averagePublishedScorePercent: 85,
      homeworkCompletionRatePercent: 88,
      attendanceRatePercent: 95,
      atRiskStudentsCount: 1,
    },
  ],
  students: [
    {
      enrollmentId: 'enr_01',
      studentProfileId: 'stu_01',
      studentName: 'Nguyen Minh Anh',
      hasAccount: true,
      classId: 'cls_01',
      className: 'IELTS Intensive 6.5+',
      assignedCount: 10,
      submittedOnTimeCount: 5,
      submittedLateCount: 1,
      missingHomeworkCount: 4,
      homeworkCompletionRatePercent: 60,
      averagePublishedScorePercent: 72,
      attendanceRatePercent: 68,
      presentCount: 6,
      absentCount: 3,
      lateCount: 1,
      excusedCount: 0,
      vocabularyLearnedCount: 145,
      isAtRisk: true,
    },
  ],
  atRiskAlerts: [
    {
      enrollmentId: 'enr_01',
      studentProfileId: 'stu_01',
      studentName: 'Nguyen Minh Anh',
      classId: 'cls_01',
      className: 'IELTS Intensive 6.5+',
      missedAssignmentsCount: 4,
      homeworkCompletionRatePercent: 60,
      unexcusedAbsencesCount: 3,
      attendanceRatePercent: 68,
      riskReasons: ['FREQUENT_MISSED_HOMEWORK', 'FREQUENT_ABSENCES'],
    },
  ],
  scoreTrend: [
    {
      submissionOrAssignmentId: 'asg_01',
      title: 'Listening Mock 1',
      date: '2026-04-01T12:00:00.000Z',
      score: 15,
      maxPoints: 20,
      percentage: 75,
    },
    {
      submissionOrAssignmentId: 'asg_02',
      title: 'Reading Passage 2',
      date: '2026-04-08T12:00:00.000Z',
      score: 18,
      maxPoints: 20,
      percentage: 90,
    },
  ],
};

const SAMPLE_VERSION: ReportVersionDTO = {
  id: 'ver_01',
  versionNumber: 1,
  snapshotSchemaVersion: 1,
  publishedAt: '2026-04-12T10:00:00.000Z',
  publishedByUserId: 'usr_tutor',
  recipients: [
    {
      id: 'rec_01',
      recipientUserId: 'usr_stu_01',
      recipientName: 'Nguyen Minh Anh',
      recipientRole: 'STUDENT',
      firstOpenedAt: '2026-04-12T12:30:00.000Z',
      deliveredAt: '2026-04-12T10:00:00.000Z',
    },
  ],
  snapshot: {
    snapshotSchemaVersion: 1,
    periodStart: '2026-04-01T00:00:00.000Z',
    periodEnd: '2026-04-07T23:59:59.000Z',
    attendance: {
      completedLessonsCount: 4,
      presentCount: 3,
      lateCount: 1,
      absentCount: 0,
      excusedCount: 0,
      attendanceRatePercent: 100,
    },
    homework: {
      assignedCount: 5,
      submittedOnTimeCount: 4,
      submittedLateCount: 1,
      missingCount: 0,
      completionRatePercent: 100,
    },
    grades: {
      gradedPublishedCount: 2,
      averageScorePercent: 88,
      items: [
        {
          assignmentId: 'asg_02',
          title: 'Reading Passage 2',
          score: 18,
          maxPoints: 20,
          percentage: 90,
          publishedAt: '2026-04-08T12:00:00.000Z',
        },
      ],
    },
    skillBreakdown: [
      {
        skill: 'LISTENING',
        earnedPoints: 18,
        maxPoints: 20,
        accuracyPercent: 90,
        questionCount: 10,
      },
      {
        skill: 'WRITING',
        earnedPoints: 14,
        maxPoints: 20,
        accuracyPercent: 70,
        questionCount: 4,
      },
    ],
    vocabularyLearnedCount: 165,
    lessonFeedbackHighlights: [
      {
        lessonId: 'les_01',
        lessonTitle: 'Listening Map Focus',
        lessonDate: '2026-04-05T12:00:00.000Z',
        taughtSummary: 'Compass & landmark phrases',
        parentSummaryNote: 'Confident recall during map drill.',
        topicsToReview: ['Prepositions'],
      },
    ],
    narrative: {
      strengths: 'Accurate keyword scanning in Reading',
      areasForImprovement: 'Complex sentence variety in Writing Task 2',
      tutorComments: 'Strong weekly momentum across listening and reading.',
      recommendedNextGoals: ['Write 2 timed Task 2 outlines next week'],
    },
  },
};

const SAMPLE_REPORT_DETAIL: ReportDetailDTO = {
  id: 'rep_01',
  enrollmentId: 'enr_01',
  classId: 'cls_01',
  className: 'IELTS Intensive 6.5+',
  studentProfileId: 'stu_01',
  studentName: 'Nguyen Minh Anh',
  hasStudentAccount: true,
  periodType: 'WEEKLY',
  periodStart: '2026-04-01T00:00:00.000Z',
  periodEnd: '2026-04-07T23:59:59.000Z',
  status: 'PUBLISHED',
  currentVersionNumber: 1,
  attendanceRatePercent: 100,
  homeworkCompletionRatePercent: 100,
  averageScorePercent: 88,
  tutorCommentsPreview: 'Strong weekly momentum',
  publishedAt: '2026-04-12T10:00:00.000Z',
  updatedAt: '2026-04-12T10:00:00.000Z',
  draftMetrics: SAMPLE_VERSION.snapshot,
  strengths: SAMPLE_VERSION.snapshot.narrative.strengths,
  areasForImprovement: SAMPLE_VERSION.snapshot.narrative.areasForImprovement,
  tutorComments: SAMPLE_VERSION.snapshot.narrative.tutorComments,
  recommendedNextGoals: SAMPLE_VERSION.snapshot.narrative.recommendedNextGoals,
  versions: [SAMPLE_VERSION],
  parentSharingBlockedReason: 'PARENT_LINK_MODULE_07_PENDING',
};

const SAMPLE_STUDENT_BUNDLE: StudentPersonalProgressBundleDTO = {
  vocabularyLearnedCount: 210,
  averagePublishedScorePercent: 87,
  homeworkCompletionRatePercent: 92,
  attendanceRatePercent: 96,
  streak: {
    currentStreakDays: 6,
    longestStreakDays: 14,
    totalActiveDays: 42,
    timezone: 'Asia/Ho_Chi_Minh',
    todayActive: true,
    recentActiveLocalDates: ['2026-12-03', '2026-12-04'],
  },
  skillBreakdown: [
    {
      skill: 'LISTENING',
      earnedPoints: 18,
      maxPoints: 20,
      accuracyPercent: 90,
      questionCount: 8,
    },
    {
      skill: 'SPEAKING',
      earnedPoints: 16,
      maxPoints: 20,
      accuracyPercent: 80,
      questionCount: 4,
    },
    {
      skill: 'READING',
      earnedPoints: 19,
      maxPoints: 20,
      accuracyPercent: 95,
      questionCount: 10,
    },
    {
      skill: 'WRITING',
      earnedPoints: 15,
      maxPoints: 20,
      accuracyPercent: 75,
      questionCount: 3,
    },
    {
      skill: 'GRAMMAR_VOCAB',
      earnedPoints: 22,
      maxPoints: 25,
      accuracyPercent: 88,
      questionCount: 15,
    },
  ],
  periodComparisons: {
    WEEK: {
      window: 'WEEK',
      currentPeriodLabel: 'This week',
      previousPeriodLabel: 'Last week',
      currentAveragePercent: 89,
      previousAveragePercent: 83,
      scoreDeltaPercent: 6,
      currentCompletionPercent: 95,
      previousCompletionPercent: 85,
      currentAttendancePercent: 100,
      previousAttendancePercent: 90,
      completedLessonsCount: 3,
      vocabularyLearnedDelta: 25,
    },
    MONTH: {
      window: 'MONTH',
      currentPeriodLabel: 'This month',
      previousPeriodLabel: 'Last month',
      currentAveragePercent: 87,
      previousAveragePercent: 82,
      scoreDeltaPercent: 5,
      currentCompletionPercent: 92,
      previousCompletionPercent: 88,
      currentAttendancePercent: 96,
      previousAttendancePercent: 91,
      completedLessonsCount: 12,
      vocabularyLearnedDelta: 80,
    },
    YEAR: {
      window: 'YEAR',
      currentPeriodLabel: 'This year',
      previousPeriodLabel: 'Last year',
      currentAveragePercent: 87,
      previousAveragePercent: null,
      scoreDeltaPercent: null,
      currentCompletionPercent: 92,
      previousCompletionPercent: 0,
      currentAttendancePercent: 96,
      previousAttendancePercent: 0,
      completedLessonsCount: 40,
      vocabularyLearnedDelta: 210,
    },
  },
  goals: [
    {
      id: 'goal_01',
      studentProfileId: 'stu_01',
      ownerUserId: 'usr_stu_01',
      title: 'Master 250 academic flashcards',
      description: null,
      metricType: 'VOCABULARY_COUNT',
      targetValue: 250,
      currentValue: 210,
      progressPercent: 84,
      status: 'ACTIVE',
      targetDate: null,
      createdByRole: 'TUTOR',
      createdAt: '2026-11-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    },
  ],
  gradeHistory: [
    {
      submissionId: 'sub_01',
      assignmentId: 'asg_02',
      assignmentTitle: 'Reading Passage 2',
      classId: 'cls_01',
      className: 'IELTS Intensive 6.5+',
      score: 18,
      maxPoints: 20,
      percentage: 90,
      overallFeedback: 'Great paraphrase matching!',
      publishedAt: '2026-12-02T10:00:00.000Z',
    },
  ],
  timeline: [
    {
      id: 'tl_01',
      kind: 'GRADE_PUBLISHED',
      title: 'Reading Passage 2 graded',
      className: 'IELTS Intensive 6.5+',
      occurredAt: '2026-12-02T10:00:00.000Z',
      summary: '90% — Great paraphrase matching!',
    },
  ],
  publishedReports: [SAMPLE_REPORT_DETAIL],
};

describe('Task 06 Learning Analytics & Periodic Reports UI', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('keeps 100% i18n parity for reports namespace between vi.json and en.json', () => {
    const enKeys = collectKeys(enMessages.reports as Record<string, unknown>);
    const viKeys = collectKeys(viMessages.reports as Record<string, unknown>);
    expect(enKeys.sort()).toEqual(viKeys.sort());
    expect(enMessages.student.nav.progress).toBeTruthy();
    expect(viMessages.student.nav.progress).toBeTruthy();
  });

  it('renders TutorAnalyticsClient in English and Vietnamese with pending grading KPI, SVG score trend, at-risk alerts, and CSV link', () => {
    const enHtml = renderToStaticMarkup(
      <NextIntlClientProvider
        locale="en"
        timeZone="Asia/Ho_Chi_Minh"
        messages={enMessages}
      >
        <TutorAnalyticsClient locale="en" overview={SAMPLE_OVERVIEW} />
      </NextIntlClientProvider>,
    );

    expect(enHtml).toContain('Learning Analytics &amp; Scorebook');
    expect(enHtml).toContain('18 assigned • 4 pending');
    expect(enHtml).toContain('<svg role="img"');
    expect(enHtml).toContain('Listening Mock 1');
    expect(enHtml).toContain('Frequent missed homework');
    expect(enHtml).toContain('Frequent unexcused absences');
    expect(enHtml).toContain('Nguyen Minh Anh');
    expect(enHtml).toContain('href="/api/v1/reports/export?scope=analytics"');

    const viHtml = renderToStaticMarkup(
      <NextIntlClientProvider
        locale="vi"
        timeZone="Asia/Ho_Chi_Minh"
        messages={viMessages}
      >
        <TutorAnalyticsClient locale="vi" overview={SAMPLE_OVERVIEW} />
      </NextIntlClientProvider>,
    );

    expect(viHtml).toContain('Thống kê học tập &amp; Bảng điểm');
    expect(viHtml).toContain('Thường xuyên bỏ bài tập');
  });

  it('renders TutorReportDetailClient with metrics snapshot, draft narrative editor, immutable version history, and Module 07 ParentLink notice', () => {
    const html = renderToStaticMarkup(
      <NextIntlClientProvider
        locale="en"
        timeZone="Asia/Ho_Chi_Minh"
        messages={enMessages}
      >
        <TutorReportDetailClient
          locale="en"
          initialDetail={SAMPLE_REPORT_DETAIL}
        />
      </NextIntlClientProvider>,
    );

    expect(html).toContain('Weekly Report');
    expect(html).toContain('165 words/cards');
    expect(html).toContain('Accurate keyword scanning in Reading');
    expect(html).toContain('Write 2 timed Task 2 outlines next week');
    expect(html).toContain('ParentLink');
    expect(html).toContain('Snapshot v1');
    expect(html).toContain('Opened');
  });

  it('renders StudentProgressClient with streak, vocabulary count, 4-skill breakdown, period comparison tabs, goals, and published reports', () => {
    const html = renderToStaticMarkup(
      <NextIntlClientProvider
        locale="en"
        timeZone="Asia/Ho_Chi_Minh"
        messages={enMessages}
      >
        <StudentProgressClient locale="en" bundle={SAMPLE_STUDENT_BUNDLE} />
      </NextIntlClientProvider>,
    );

    expect(html).toContain('6 day streak');
    expect(html).toContain('210 words');
    expect(html).toContain('Listening');
    expect(html).toContain('Speaking');
    expect(html).toContain('Reading');
    expect(html).toContain('Writing');
    expect(html).toContain('Grammar &amp; Vocabulary');
    expect(html).toContain('Weekly Comparison');
    expect(html).toContain('Monthly Comparison');
    expect(html).toContain('Yearly Comparison');
    expect(html).toContain('Master 250 academic flashcards');
    expect(html).toContain('Assigned by Tutor');
    expect(html).toContain('Great paraphrase matching!');
    expect(html).toContain('href="/en/student/progress/reports/rep_01"');
  });

  it('renders StudentReportReaderClient and unlinked ParentReportsPage safely', async () => {
    const readerHtml = renderToStaticMarkup(
      <NextIntlClientProvider
        locale="en"
        timeZone="Asia/Ho_Chi_Minh"
        messages={enMessages}
      >
        <StudentReportReaderClient locale="en" version={SAMPLE_VERSION} />
      </NextIntlClientProvider>,
    );

    expect(readerHtml).toContain('Version v1');
    expect(readerHtml).toContain('Strong weekly momentum across listening and reading.');
    expect(readerHtml).toContain('Write 2 timed Task 2 outlines next week');

    const parentEl = await ParentReportsPage({ params: { locale: 'en' } });
    const parentHtml = renderToStaticMarkup(
      <NextIntlClientProvider
        locale="en"
        timeZone="Asia/Ho_Chi_Minh"
        messages={enMessages}
      >
        {parentEl}
      </NextIntlClientProvider>,
    );

    expect(parentHtml).toContain('No linked children yet');
    expect(parentHtml).not.toContain('Nguyen Minh Anh');
  });
});
