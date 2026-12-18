import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import enMessages from '../../../../messages/en.json';
import viMessages from '../../../../messages/vi.json';
import type {
  ActiveParentLinkDTO,
  ParentChildOverviewBundleDTO,
  ParentInvitationSummaryDTO,
  ParentLeaveRequestDTO,
  ParentLinkRequestDTO,
  ParentPedagogicalNoteDTO,
  ParentReportDetailViewDTO,
} from '@/modules/parents/contracts/parent-contract';

vi.mock('server-only', () => ({}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
  }),
  usePathname: () => '/vi/parent',
}));

vi.mock('@/modules/parents/actions', () => ({
  issueParentInvitationAction: vi.fn(),
  revokeParentInvitationAction: vi.fn(),
  redeemParentInvitationAction: vi.fn(),
  submitParentLinkRequestAction: vi.fn(),
  resolveParentLinkRequestAction: vi.fn(),
  revokeParentLinkAction: vi.fn(),
  createParentLeaveRequestAction: vi.fn(),
  resolveParentLeaveRequestAction: vi.fn(),
  createParentRescheduleRequestAction: vi.fn(),
  createParentPedagogicalNoteAction: vi.fn(),
  replyParentPedagogicalNoteAction: vi.fn(),
  acknowledgeParentReportAction: vi.fn(),
}));

import { TutorParentsClient } from '../tutor/parents/tutor-parents-client';
import { ParentInviteClient } from '../invite/parent/parent-invite-client';
import { ParentOverviewClient } from './parent-overview-client';
import { ParentAttendanceClient } from './attendance/parent-attendance-client';
import { ParentAssignmentsClient } from './assignments/parent-assignments-client';
import { ParentMaterialsClient } from './materials/parent-materials-client';
import { ParentProgressClient } from './progress/parent-progress-client';
import { ParentReportsClient } from './reports/parent-reports-client';
import { ParentReportDetailClient } from './reports/[reportId]/parent-report-detail-client';
import { ParentSidebar } from '@/components/parent/parent-sidebar';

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

const SAMPLE_LINKS: ActiveParentLinkDTO[] = [
  {
    id: 'lnk_01',
    parentUserId: 'usr_parent_1',
    parentName: 'Chị Lan',
    parentEmail: 'lan.parent@example.com',
    enrollmentId: 'enr_01',
    classId: 'cls_01',
    className: 'IELTS Intensive 6.5+',
    subjectCode: 'ENGLISH',
    tutorId: 'tut_01',
    tutorName: 'Cô Minh',
    studentProfileId: 'stu_01',
    studentName: 'Bé Minh Anh',
    studentGradeLevel: 'Grade 8',
    hasStudentAccount: false,
    relationshipLabel: 'Mẹ',
    status: 'ACTIVE',
    linkedAt: '2026-04-01T10:00:00.000Z',
    revokedAt: null,
  },
];

const SAMPLE_REQUESTS: ParentLinkRequestDTO[] = [
  {
    id: 'preq_01',
    invitationId: 'pinv_01',
    enrollmentId: 'enr_01',
    classId: 'cls_01',
    className: 'IELTS Intensive 6.5+',
    studentProfileId: 'stu_01',
    studentName: 'Bé Minh Anh',
    parentUserId: 'usr_parent_2',
    parentName: 'Anh Tuấn',
    parentEmail: 'tuan.parent@example.com',
    relationshipLabel: 'Bố',
    message: 'Phụ huynh bé Minh Anh xin kết nối tài khoản.',
    status: 'PENDING',
    resolvedAt: null,
    createdAt: '2026-04-02T09:00:00.000Z',
  },
];

const SAMPLE_INVITES: ParentInvitationSummaryDTO[] = [
  {
    id: 'pinv_01',
    enrollmentId: 'enr_01',
    classId: 'cls_01',
    className: 'IELTS Intensive 6.5+',
    studentProfileId: 'stu_01',
    studentName: 'Bé Minh Anh',
    mode: 'LINK_CODE',
    recipientEmailMasked: null,
    relationshipLabel: 'Parent',
    codeHint: 'P-8K2M',
    expiresAt: '2026-12-30T00:00:00.000Z',
    revokedAt: null,
    redeemedAt: null,
    createdAt: '2026-04-01T08:00:00.000Z',
  },
];

const SAMPLE_LEAVE: ParentLeaveRequestDTO[] = [
  {
    id: 'lv_01',
    parentLinkId: 'lnk_01',
    enrollmentId: 'enr_01',
    lessonId: 'les_01',
    lessonTitle: 'Speaking Part 2 Fluency',
    lessonStartAt: '2026-04-15T12:00:00.000Z',
    classId: 'cls_01',
    className: 'IELTS Intensive 6.5+',
    studentName: 'Bé Minh Anh',
    parentName: 'Chị Lan',
    reason: 'Family trip this Friday',
    requestMakeup: true,
    preferredMakeupTimeNote: 'Sunday morning 09:00',
    status: 'PENDING',
    tutorResponseNote: null,
    resolvedAt: null,
    createdAt: '2026-04-10T08:00:00.000Z',
  },
];

const SAMPLE_NOTES: ParentPedagogicalNoteDTO[] = [
  {
    id: 'note_01',
    parentLinkId: 'lnk_01',
    enrollmentId: 'enr_01',
    classId: 'cls_01',
    className: 'IELTS Intensive 6.5+',
    studentName: 'Bé Minh Anh',
    authorUserId: 'usr_parent_1',
    authorName: 'Chị Lan',
    authorRole: 'PARENT',
    category: 'GOAL_DISCUSSION',
    goalId: 'goal_01',
    lessonId: null,
    content: 'Con đang cần thêm bài luyện nghe Part 3.',
    tutorReply: 'Cô đã bổ sung 2 bài nghe tốc độ chậm hơn tuần này.',
    repliedAt: '2026-04-10T10:00:00.000Z',
    createdAt: '2026-04-10T09:00:00.000Z',
  },
];

const SAMPLE_BUNDLE: ParentChildOverviewBundleDTO = {
  selectedChild: {
    parentLinkId: 'lnk_01',
    enrollmentId: 'enr_01',
    studentProfileId: 'stu_01',
    studentName: 'Bé Minh Anh',
    gradeLevel: 'Grade 8',
    hasStudentAccount: false,
    classId: 'cls_01',
    className: 'IELTS Intensive 6.5+',
    subjectCode: 'ENGLISH',
    tutorId: 'tut_01',
    tutorName: 'Cô Minh',
    tutorHeadline: 'IELTS 8.5 Specialist',
    relationshipLabel: 'Mẹ',
    attendanceRatePercent: 95,
    homeworkCompletionRatePercent: 90,
    averagePublishedScorePercent: 86,
    upcomingLessonsCount: 2,
    unreadReportsCount: 1,
  },
  allLinkedChildren: [
    {
      parentLinkId: 'lnk_01',
      enrollmentId: 'enr_01',
      studentProfileId: 'stu_01',
      studentName: 'Bé Minh Anh',
      gradeLevel: 'Grade 8',
      hasStudentAccount: false,
      classId: 'cls_01',
      className: 'IELTS Intensive 6.5+',
      subjectCode: 'ENGLISH',
      tutorId: 'tut_01',
      tutorName: 'Cô Minh',
      tutorHeadline: 'IELTS 8.5 Specialist',
      relationshipLabel: 'Mẹ',
      attendanceRatePercent: 95,
      homeworkCompletionRatePercent: 90,
      averagePublishedScorePercent: 86,
      upcomingLessonsCount: 2,
      unreadReportsCount: 1,
    },
    {
      parentLinkId: 'lnk_02',
      enrollmentId: 'enr_02',
      studentProfileId: 'stu_02',
      studentName: 'Bé Gia Huy',
      gradeLevel: 'Grade 5',
      hasStudentAccount: true,
      classId: 'cls_02',
      className: 'Cambridge Flyers',
      subjectCode: 'ENGLISH',
      tutorId: 'tut_01',
      tutorName: 'Cô Minh',
      tutorHeadline: null,
      relationshipLabel: 'Mẹ',
      attendanceRatePercent: 100,
      homeworkCompletionRatePercent: 100,
      averagePublishedScorePercent: 92,
      upcomingLessonsCount: 1,
      unreadReportsCount: 0,
    },
  ],
  coParentsCount: 2,
  lessons: [
    {
      id: 'les_01',
      classId: 'cls_01',
      className: 'IELTS Intensive 6.5+',
      tutorName: 'Cô Minh',
      occurrenceType: 'MAKEUP',
      title: 'Speaking Part 2 Fluency',
      scheduledStartAt: '2026-04-15T12:00:00.000Z',
      scheduledEndAt: '2026-04-15T13:30:00.000Z',
      timezone: 'Asia/Ho_Chi_Minh',
      status: 'SCHEDULED',
      deliveryMode: 'ONLINE',
      locationText: null,
      meetingUrl: 'https://meet.google.com/parent-safe',
      objectives: ['Fluency markers'],
      taughtSummary: 'Reviewed linking phrases',
      topicsToReview: ['Speaking cadence'],
      childAttendance: {
        status: 'PRESENT',
        lateMinutes: null,
        reason: null,
        comprehensionRating: 5,
        comprehensionNotes: 'Confident ideas',
        participationRating: 5,
        attitudeNotes: 'Active',
        publishedSummaryNote: 'Excellent speaking initiative today!',
      },
    },
  ],
  assignments: [
    {
      assignmentId: 'asg_01',
      classId: 'cls_01',
      className: 'IELTS Intensive 6.5+',
      tutorName: 'Cô Minh',
      subjectCode: 'ENGLISH',
      title: 'Reading Passage 3 Homework',
      openAt: null,
      effectiveDueAt: '2026-04-14T16:00:00.000Z',
      hasExtension: false,
      latePolicy: 'ALLOW_LATE',
      canSubmitNow: false,
      timingStatus: 'ON_TIME',
      gradingStatus: 'GRADED',
      totalPoints: 20,
      publishedScore: 18,
      gradesPublishedAt: '2026-04-15T08:00:00.000Z',
    },
  ],
  gradeHistory: [
    {
      submissionId: 'sub_01',
      assignmentId: 'asg_01',
      assignmentTitle: 'Reading Passage 3 Homework',
      classId: 'cls_01',
      className: 'IELTS Intensive 6.5+',
      score: 18,
      maxPoints: 20,
      percentage: 90,
      overallFeedback: 'Accurate True/False/Not Given reasoning!',
      publishedAt: '2026-04-15T08:00:00.000Z',
    },
  ],
  skillBreakdown: [
    {
      skill: 'LISTENING',
      earnedPoints: 18,
      maxPoints: 20,
      accuracyPercent: 90,
      questionCount: 8,
    },
  ],
  streak: {
    currentStreakDays: 5,
    longestStreakDays: 10,
    totalActiveDays: 24,
    timezone: 'Asia/Ho_Chi_Minh',
    todayActive: true,
    recentActiveLocalDates: ['2026-04-14', '2026-04-15'],
  },
  goals: [
    {
      id: 'goal_01',
      studentProfileId: 'stu_01',
      ownerUserId: 'tut_01',
      title: 'Reach 85% Listening Accuracy',
      description: null,
      metricType: 'AVERAGE_SCORE',
      targetValue: 85,
      currentValue: 90,
      progressPercent: 100,
      status: 'COMPLETED',
      targetDate: null,
      createdByRole: 'TUTOR',
      createdAt: '2026-04-01T00:00:00.000Z',
      updatedAt: '2026-04-10T00:00:00.000Z',
    },
  ],
  sharedMaterials: [
    {
      id: 'mat_01',
      title: 'Speaking Band 7 Phrasebook.pdf',
      description: 'Core speaking idioms',
      materialType: 'DOCUMENT',
      subjectCode: 'ENGLISH',
      gradeLevel: 'Grade 8',
      proficiencyLevel: 'INTERMEDIATE',
      tags: ['speaking'],
      fileName: 'phrasebook.pdf',
      fileSize: 102400,
      mimeType: 'application/pdf',
      downloadUrl: '/api/v1/materials/mat_01/download',
      previewUrl: '/api/v1/materials/mat_01/download?disposition=inline',
      flashcardSet: null,
      audioMetadata: null,
      createdAt: '2026-04-01T00:00:00.000Z',
      updatedAt: '2026-04-01T00:00:00.000Z',
    },
  ],
  publishedReports: [
    {
      id: 'rep_01',
      enrollmentId: 'enr_01',
      classId: 'cls_01',
      className: 'IELTS Intensive 6.5+',
      studentProfileId: 'stu_01',
      studentName: 'Bé Minh Anh',
      hasStudentAccount: false,
      periodType: 'WEEKLY',
      periodStart: '2026-04-01T00:00:00.000Z',
      periodEnd: '2026-04-07T23:59:59.000Z',
      status: 'PUBLISHED',
      currentVersionNumber: 1,
      attendanceRatePercent: 95,
      homeworkCompletionRatePercent: 90,
      averageScorePercent: 86,
      tutorCommentsPreview: 'Strong weekly progress',
      publishedAt: '2026-04-08T10:00:00.000Z',
      updatedAt: '2026-04-08T10:00:00.000Z',
      latestVersionId: 'ver_01',
      acknowledgedAt: null,
    },
  ],
  leaveRequests: SAMPLE_LEAVE,
  rescheduleRequests: [],
  pedagogicalNotes: SAMPLE_NOTES,
};

const SAMPLE_REPORT_DETAIL: ParentReportDetailViewDTO = {
  reportId: 'rep_01',
  studentName: 'Bé Minh Anh',
  className: 'IELTS Intensive 6.5+',
  periodType: 'WEEKLY',
  version: {
    id: 'ver_01',
    versionNumber: 1,
    snapshotSchemaVersion: 1,
    publishedAt: '2026-04-08T10:00:00.000Z',
    publishedByUserId: 'tut_01',
    recipients: [],
    snapshot: {
      snapshotSchemaVersion: 1,
      periodStart: '2026-04-01T00:00:00.000Z',
      periodEnd: '2026-04-07T23:59:59.000Z',
      attendance: {
        completedLessonsCount: 2,
        presentCount: 2,
        lateCount: 0,
        absentCount: 0,
        excusedCount: 0,
        attendanceRatePercent: 100,
      },
      homework: {
        assignedCount: 3,
        submittedOnTimeCount: 3,
        submittedLateCount: 0,
        missingCount: 0,
        completionRatePercent: 100,
      },
      grades: {
        gradedPublishedCount: 1,
        averageScorePercent: 90,
        items: [],
      },
      skillBreakdown: SAMPLE_BUNDLE.skillBreakdown,
      vocabularyLearnedCount: 55,
      lessonFeedbackHighlights: [],
      narrative: {
        strengths: 'Clear pronunciation',
        areasForImprovement: 'Time management in Part 3',
        tutorComments: 'Con học rất tập trung trong tuần này.',
        recommendedNextGoals: ['Practice 2 timed reading passages'],
      },
    },
  },
  acknowledgedAt: null,
  acknowledgmentComment: null,
};

describe('Task 07 Parent Management & Unlocked Parent Portal UI', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('keeps 100% i18n parity for parents namespace between vi.json and en.json', () => {
    const enKeys = collectKeys(enMessages.parents as Record<string, unknown>);
    const viKeys = collectKeys(viMessages.parents as Record<string, unknown>);
    expect(enKeys.sort()).toEqual(viKeys.sort());
  });

  it('renders TutorParentsClient in VI & EN with multi-parent, offline student badge, invites, requests, leave, and notes', () => {
    const enHtml = renderToStaticMarkup(
      <NextIntlClientProvider
        locale="en"
        timeZone="Asia/Ho_Chi_Minh"
        messages={enMessages}
      >
        <TutorParentsClient
          locale="en"
          initialInvitations={SAMPLE_INVITES}
          initialLinkRequests={SAMPLE_REQUESTS}
          initialActiveLinks={SAMPLE_LINKS}
          initialLeaveRequests={SAMPLE_LEAVE}
          initialNotes={SAMPLE_NOTES}
          enrollments={[
            {
              enrollmentId: 'enr_01',
              classId: 'cls_01',
              className: 'IELTS Intensive 6.5+',
              studentName: 'Bé Minh Anh',
              hasAccount: false,
            },
          ]}
        />
      </NextIntlClientProvider>,
    );

    expect(enHtml).toContain('Parent Management &amp; Communication');
    expect(enHtml).toContain('Chị Lan');
    expect(enHtml).toContain('Offline Profile (No student login)');
    expect(enHtml).toContain('Revoke Link');

    const viHtml = renderToStaticMarkup(
      <NextIntlClientProvider
        locale="vi"
        timeZone="Asia/Ho_Chi_Minh"
        messages={viMessages}
      >
        <TutorParentsClient
          locale="vi"
          initialInvitations={SAMPLE_INVITES}
          initialLinkRequests={SAMPLE_REQUESTS}
          initialActiveLinks={SAMPLE_LINKS}
          initialLeaveRequests={SAMPLE_LEAVE}
          initialNotes={SAMPLE_NOTES}
          enrollments={[]}
        />
      </NextIntlClientProvider>,
    );
    expect(viHtml).toContain('Quản lý Phụ huynh');
    expect(viHtml).toContain('Thu hồi liên kết');
  });

  it('renders ParentInviteClient for unauthenticated and authenticated users outside parent layout', () => {
    const unauthHtml = renderToStaticMarkup(
      <NextIntlClientProvider
        locale="en"
        timeZone="Asia/Ho_Chi_Minh"
        messages={enMessages}
      >
        <ParentInviteClient
          locale="en"
          initialToken="tok_abc"
          initialCode=""
          viewer={{ isAuthenticated: false, email: null, name: null }}
        />
      </NextIntlClientProvider>,
    );
    expect(unauthHtml).toContain('Sign in to link your Parent account');

    const authHtml = renderToStaticMarkup(
      <NextIntlClientProvider
        locale="en"
        timeZone="Asia/Ho_Chi_Minh"
        messages={enMessages}
      >
        <ParentInviteClient
          locale="en"
          initialToken="tok_abc"
          initialCode=""
          viewer={{
            isAuthenticated: true,
            email: 'lan.parent@example.com',
            name: 'Chị Lan',
          }}
        />
      </NextIntlClientProvider>,
    );
    expect(authHtml).toContain('Confirm &amp; Activate Parent Portal');
  });

  it('wires ParentSidebar real routes in portal mode and preserves anchors in preview mode', () => {
    const portalHtml = renderToStaticMarkup(
      <ParentSidebar locale="en" basePath="/en/parent" />,
    );
    expect(portalHtml).toContain('href="/en/parent/attendance"');
    expect(portalHtml).toContain('href="/en/parent/assignments"');
    expect(portalHtml).toContain('href="/en/parent/materials"');
    expect(portalHtml).toContain('href="/en/parent/progress"');
    expect(portalHtml).toContain('href="/en/parent/reports"');

    const previewHtml = renderToStaticMarkup(
      <ParentSidebar locale="vi" basePath="/vi/preview/parent" />,
    );
    expect(previewHtml).toContain('href="/vi/preview/parent#attendance"');
    expect(previewHtml).toContain('href="/vi/preview/parent#materials"');
    expect(previewHtml).toContain('href="/vi/preview/parent#feedback"');
  });

  it('renders unlocked Parent Portal views with Child Switcher, Attendance/Leave, Assignments/Grades, Materials, Progress/Notes, and Report Read Confirm', () => {
    const wrap = (node: React.ReactNode) =>
      renderToStaticMarkup(
        <NextIntlClientProvider
          locale="en"
          timeZone="Asia/Ho_Chi_Minh"
          messages={enMessages}
        >
          {node}
        </NextIntlClientProvider>,
      );

    const overviewHtml = wrap(
      <ParentOverviewClient locale="en" bundle={SAMPLE_BUNDLE} />,
    );
    expect(overviewHtml).toContain('Bé Minh Anh');
    expect(overviewHtml).toContain('Bé Gia Huy');
    expect(overviewHtml).toContain('2 linked guardian(s)');
    expect(overviewHtml).toContain('Cô Minh');

    const attHtml = wrap(
      <ParentAttendanceClient locale="en" bundle={SAMPLE_BUNDLE} />,
    );
    expect(attHtml).toContain('Speaking Part 2 Fluency');
    expect(attHtml).toContain('Excellent speaking initiative today!');
    expect(attHtml).toContain('Request Leave');
    expect(attHtml).toContain('Request Reschedule / Makeup');

    const asgHtml = wrap(
      <ParentAssignmentsClient locale="en" bundle={SAMPLE_BUNDLE} />,
    );
    expect(asgHtml).toContain('Reading Passage 3 Homework');
    expect(asgHtml).toContain('On Time');
    expect(asgHtml).toContain('Accurate True/False/Not Given reasoning!');

    const matHtml = wrap(
      <ParentMaterialsClient locale="en" bundle={SAMPLE_BUNDLE} />,
    );
    expect(matHtml).toContain('Speaking Band 7 Phrasebook.pdf');
    expect(matHtml).toContain('/api/v1/materials/mat_01/download');

    const progHtml = wrap(
      <ParentProgressClient locale="en" bundle={SAMPLE_BUNDLE} />,
    );
    expect(progHtml).toContain('5 day streak');
    expect(progHtml).toContain('Reach 85% Listening Accuracy');
    expect(progHtml).toContain('Con đang cần thêm bài luyện nghe Part 3.');
    expect(progHtml).toContain('Cô đã bổ sung 2 bài nghe tốc độ chậm hơn tuần này.');

    const repListHtml = wrap(
      <ParentReportsClient locale="en" bundle={SAMPLE_BUNDLE} />,
    );
    expect(repListHtml).toContain('New • Unconfirmed');
    expect(repListHtml).toContain('href="/en/parent/reports/rep_01?linkId=lnk_01"');

    const repDetailHtml = wrap(
      <ParentReportDetailClient
        locale="en"
        parentLinkId="lnk_01"
        initialReport={SAMPLE_REPORT_DETAIL}
      />,
    );
    expect(repDetailHtml).toContain('Con học rất tập trung trong tuần này.');
    expect(repDetailHtml).toContain('Confirm Report Read');
  });
});
