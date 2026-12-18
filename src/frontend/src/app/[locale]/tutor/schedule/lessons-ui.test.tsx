import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import enMessages from '../../../../../messages/en.json';
import viMessages from '../../../../../messages/vi.json';
import type {
  LessonRescheduleRequestDTO,
  LessonSeriesDTO,
  StudentLessonItemDTO,
  TutorCalendarBundleDTO,
  TutorLessonDetailDTO,
} from '@/modules/lessons/contracts/lesson-contract';
import type { TutorClassSummaryDTO } from '@/types';

vi.mock('server-only', () => ({}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
  }),
  usePathname: () => '/vi/tutor/schedule',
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

vi.mock('@/modules/lessons/actions', () => ({
  createLessonAction: vi.fn(),
  createLessonSeriesAction: vi.fn(),
  deactivateLessonSeriesAction: vi.fn(),
  updateLessonAction: vi.fn(),
  recordLessonAttendanceAction: vi.fn(),
  createTutorHolidayAction: vi.fn(),
  deleteTutorHolidayAction: vi.fn(),
  createRescheduleRequestAction: vi.fn(),
  resolveRescheduleRequestAction: vi.fn(),
}));

vi.mock('@/modules/parents/queries', () => ({
  getParentChildOverviewBundleQuery: vi.fn(async () => null),
}));

vi.mock('@/modules/parents/actions', () => ({
  redeemParentInvitationAction: vi.fn(),
  submitParentLinkRequestAction: vi.fn(),
  createParentLeaveRequestAction: vi.fn(),
  createParentRescheduleRequestAction: vi.fn(),
}));

import { TutorScheduleClient } from './tutor-schedule-client';
import { TutorLessonDetailClient } from '../lessons/[lessonId]/tutor-lesson-detail-client';
import { TutorAttendanceClient } from '../attendance/tutor-attendance-client';
import { StudentScheduleClient } from '../../student/schedule/student-schedule-client';
import ParentAttendancePage from '../../parent/attendance/page';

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

const today = new Date();
const yyyy = today.getFullYear();
const mm = String(today.getMonth() + 1).padStart(2, '0');
const dd = String(today.getDate()).padStart(2, '0');
const TODAY_KEY = `${yyyy}-${mm}-${dd}`;
const START_ISO = new Date(`${TODAY_KEY}T19:00:00+07:00`).toISOString();
const END_ISO = new Date(`${TODAY_KEY}T20:30:00+07:00`).toISOString();

const SAMPLE_CLASSES: TutorClassSummaryDTO[] = [
  {
    id: 'cls_01',
    name: 'IELTS Intensive 6.5+',
    nameEn: 'IELTS Intensive 6.5+',
    subjectCode: 'ENGLISH',
    customSubjectLabel: null,
    gradeLevel: 'Grade 11',
    proficiencyLevel: 'UPPER_INTERMEDIATE',
    proficiencyTag: null,
    classType: 'SMALL_GROUP',
    maxStudents: 12,
    studentCount: 2,
    pendingJoinRequestsCount: 0,
    status: 'ACTIVE',
    timezone: 'Asia/Ho_Chi_Minh',
    archivedAt: null,
  },
];

const SAMPLE_BUNDLE: TutorCalendarBundleDTO = {
  lessons: [
    {
      id: 'les_01',
      classId: 'cls_01',
      className: 'IELTS Intensive 6.5+',
      subjectCode: 'ENGLISH',
      seriesId: 'ser_01',
      occurrenceType: 'RECURRING',
      makeupForLessonId: null,
      title: 'Listening Section 2 Map Labeling',
      scheduledStartAt: START_ISO,
      scheduledEndAt: END_ISO,
      actualStartedAt: null,
      actualEndedAt: null,
      timezone: 'Asia/Ho_Chi_Minh',
      status: 'SCHEDULED',
      deliveryMode: 'ONLINE',
      locationText: null,
      meetingUrl: 'https://meet.google.com/abc-defg-hij',
      presentCount: 1,
      lateCount: 0,
      absentCount: 0,
      excusedCount: 0,
      totalStudents: 2,
      pendingRescheduleCount: 1,
      hasPrivateNote: true,
    },
    {
      id: 'les_unsafe',
      classId: 'cls_01',
      className: 'IELTS Intensive 6.5+',
      subjectCode: 'ENGLISH',
      seriesId: null,
      occurrenceType: 'SINGLE',
      makeupForLessonId: null,
      title: 'Unsafe Meeting Link Lesson',
      scheduledStartAt: START_ISO,
      scheduledEndAt: END_ISO,
      actualStartedAt: null,
      actualEndedAt: null,
      timezone: 'Asia/Ho_Chi_Minh',
      status: 'SCHEDULED',
      deliveryMode: 'ONLINE',
      locationText: null,
      meetingUrl: 'javascript:alert(1)',
      presentCount: 0,
      lateCount: 0,
      absentCount: 0,
      excusedCount: 0,
      totalStudents: 2,
      pendingRescheduleCount: 0,
      hasPrivateNote: false,
    },
  ],
  holidays: [
    {
      id: 'hol_01',
      title: 'Foundation Day Holiday',
      startDate: TODAY_KEY,
      endDate: TODAY_KEY,
      isRecurringYearly: false,
      notes: null,
      createdAt: '2026-01-01T00:00:00.000Z',
    },
  ],
  stats: {
    rangeStart: null,
    rangeEnd: null,
    scheduledLessonsCount: 2,
    completedLessonsCount: 5,
    cancelledLessonsCount: 0,
    postponedLessonsCount: 0,
    makeupLessonsCount: 1,
    scheduledHours: 12.5,
    actualTaughtHours: 11.0,
    overallAttendanceRatePercent: 92,
    pendingRescheduleRequestsCount: 1,
    studentAttendanceRates: [
      {
        enrollmentId: 'enr_01',
        studentProfileId: 'stu_01',
        studentName: 'Nguyen Minh Anh',
        classId: 'cls_01',
        className: 'IELTS Intensive 6.5+',
        completedLessonsCount: 5,
        presentCount: 4,
        lateCount: 1,
        absentCount: 0,
        excusedCount: 0,
        attendanceRatePercent: 100,
      },
    ],
  },
};

const SAMPLE_SERIES: LessonSeriesDTO[] = [
  {
    id: 'ser_01',
    classId: 'cls_01',
    className: 'IELTS Intensive 6.5+',
    title: 'Weekly IELTS Practice',
    daysOfWeek: [1, 3],
    startTimeLocal: '19:00',
    durationMinutes: 90,
    timezone: 'Asia/Ho_Chi_Minh',
    seriesStartDate: TODAY_KEY,
    seriesEndDate: '2026-12-31',
    deliveryMode: 'ONLINE',
    locationText: null,
    meetingUrl: 'https://meet.google.com/abc-defg-hij',
    isActive: true,
    generatedCount: 8,
    skippedHolidayCount: 0,
    createdAt: START_ISO,
  },
];

const SAMPLE_RESCHEDULE_REQUESTS: LessonRescheduleRequestDTO[] = [
  {
    id: 'req_01',
    lessonId: 'les_01',
    lessonTitle: 'Listening Section 2 Map Labeling',
    classId: 'cls_01',
    className: 'IELTS Intensive 6.5+',
    requestedByUserId: 'usr_stu_01',
    requestedByName: 'Nguyen Minh Anh',
    studentProfileId: 'stu_01',
    currentStartAt: START_ISO,
    currentEndAt: END_ISO,
    proposedStartAt: START_ISO,
    proposedEndAt: END_ISO,
    reason: 'School physics competition',
    status: 'PENDING',
    tutorResponseNote: null,
    resolvedAt: null,
    createdAt: START_ISO,
  },
];

const SAMPLE_DETAIL: TutorLessonDetailDTO = {
  ...SAMPLE_BUNDLE.lessons[0],
  statusReason: null,
  objectives: ['Master compass directions in Listening Part 2'],
  plannedContent: 'Map vocabulary + 2 full recordings',
  taughtSummary: 'Covered compass & street landmarks',
  topicsToReview: ['Prepositions of place'],
  lessonPlanId: 'lp_01',
  lessonPlanTitle: 'Unit 4 Lesson Plan',
  attachedMaterials: [
    {
      materialId: 'mat_01',
      title: 'Listening Map Pack.pdf',
      materialType: 'DOCUMENT',
      downloadUrl: '/api/v1/materials/mat_01/download',
    },
  ],
  linkedAssignments: [
    {
      assignmentId: 'asg_01',
      title: 'Map Labeling Drill',
      dueAt: END_ISO,
      status: 'PUBLISHED',
    },
  ],
  privateNote: 'Confidential tutor note: student needs extra drill on Section 2',
  privateFollowUp: 'Revisit map landmarks next Monday',
  rosterAttendance: [
    {
      enrollmentId: 'enr_01',
      studentProfileId: 'stu_01',
      studentName: 'Nguyen Minh Anh',
      hasAccount: true,
      status: 'ABSENT',
      lateMinutes: null,
      reason: 'Sick leave',
      absenceAlertQueuedAt: '2026-04-10T12:15:00.000Z',
      comprehensionRating: 4,
      comprehensionNotes: 'Strong map recall',
      participationRating: 5,
      attitudeNotes: 'Very attentive',
      individualTopicsToReview: ['Direction idioms'],
      parentSummaryNote: 'Great progress today',
      isFeedbackPublished: true,
      feedbackPublishedAt: '2026-04-10T14:00:00.000Z',
      updatedAt: '2026-04-10T12:15:00.000Z',
      history: [
        {
          id: 'hist_01',
          previousStatus: 'PRESENT',
          newStatus: 'ABSENT',
          previousReason: null,
          newReason: 'Sick leave',
          changedByUserId: 'usr_tutor',
          changedByName: 'Co Minh',
          changedAt: '2026-04-10T12:15:00.000Z',
        },
      ],
    },
  ],
  rescheduleRequests: SAMPLE_RESCHEDULE_REQUESTS,
  createdAt: START_ISO,
  updatedAt: START_ISO,
};

const SAMPLE_STUDENT_LESSONS: StudentLessonItemDTO[] = [
  {
    id: 'les_01',
    classId: 'cls_01',
    className: 'IELTS Intensive 6.5+',
    tutorName: 'Co Minh',
    subjectCode: 'ENGLISH',
    occurrenceType: 'RECURRING',
    title: 'Published Feedback Lesson',
    scheduledStartAt: START_ISO,
    scheduledEndAt: END_ISO,
    timezone: 'Asia/Ho_Chi_Minh',
    status: 'SCHEDULED',
    deliveryMode: 'ONLINE',
    locationText: null,
    meetingUrl: 'https://meet.google.com/abc-defg-hij',
    objectives: ['Practice listening'],
    plannedContent: 'Part 2 map practice',
    taughtSummary: 'Completed map vocabulary drill',
    topicsToReview: ['Prepositions'],
    attachedMaterials: [
      {
        materialId: 'mat_01',
        title: 'Listening Map Pack.pdf',
        materialType: 'DOCUMENT',
        downloadUrl: '/api/v1/materials/mat_01/download',
      },
    ],
    linkedAssignments: [
      {
        assignmentId: 'asg_01',
        title: 'Map Labeling Drill',
        dueAt: END_ISO,
        status: 'PUBLISHED',
      },
    ],
    myAttendance: {
      status: 'PRESENT',
      lateMinutes: null,
      reason: null,
      comprehensionRating: 5,
      comprehensionNotes: 'Excellent focus',
      participationRating: 5,
      attitudeNotes: 'Active speaker',
      individualTopicsToReview: ['Spelling'],
      publishedSummaryNote: 'Keep up the strong listening pace.',
    },
    myRescheduleRequests: SAMPLE_RESCHEDULE_REQUESTS,
  },
  {
    id: 'les_02',
    classId: 'cls_01',
    className: 'IELTS Intensive 6.5+',
    tutorName: 'Co Minh',
    subjectCode: 'ENGLISH',
    occurrenceType: 'SINGLE',
    title: 'Unpublished Feedback Lesson',
    scheduledStartAt: START_ISO,
    scheduledEndAt: END_ISO,
    timezone: 'Asia/Ho_Chi_Minh',
    status: 'COMPLETED',
    deliveryMode: 'OFFLINE',
    locationText: 'Room 302',
    meetingUrl: 'javascript:alert(2)',
    objectives: [],
    plannedContent: null,
    taughtSummary: null,
    topicsToReview: [],
    attachedMaterials: [],
    linkedAssignments: [],
    myAttendance: {
      status: 'LATE',
      lateMinutes: 10,
      reason: 'Traffic jam',
      comprehensionRating: null,
      comprehensionNotes: null,
      participationRating: null,
      attitudeNotes: null,
      individualTopicsToReview: [],
      publishedSummaryNote: null,
    },
    myRescheduleRequests: [],
  },
];

describe('Task 05 Scheduling & Attendance UI', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('keeps 100% i18n parity for lessons namespace between vi.json and en.json', () => {
    const enKeys = collectKeys(enMessages.lessons as Record<string, unknown>);
    const viKeys = collectKeys(viMessages.lessons as Record<string, unknown>);
    expect(enKeys.sort()).toEqual(viKeys.sort());
  });

  it('renders TutorScheduleClient in English and Vietnamese with holidays, stats, safe Meet links, and private badge', () => {
    const enHtml = renderToStaticMarkup(
      <NextIntlClientProvider
        locale="en"
        timeZone="Asia/Ho_Chi_Minh"
        messages={enMessages}
      >
        <TutorScheduleClient
          locale="en"
          initialBundle={SAMPLE_BUNDLE}
          classes={SAMPLE_CLASSES}
          initialSeries={SAMPLE_SERIES}
          initialRescheduleRequests={SAMPLE_RESCHEDULE_REQUESTS}
          initialDateKey={TODAY_KEY}
        />
      </NextIntlClientProvider>,
    );

    expect(enHtml).toContain('Teaching Schedule &amp; Calendar');
    expect(enHtml).toContain('Foundation Day Holiday');
    expect(enHtml).toContain('Listening Section 2 Map Labeling');
    expect(enHtml).toContain('https://meet.google.com/abc-defg-hij');
    expect(enHtml).not.toContain('javascript:alert(1)');
    expect(enHtml).toContain('Private note');
    expect(enHtml).toContain('92%');

    const viHtml = renderToStaticMarkup(
      <NextIntlClientProvider
        locale="vi"
        timeZone="Asia/Ho_Chi_Minh"
        messages={viMessages}
      >
        <TutorScheduleClient
          locale="vi"
          initialBundle={SAMPLE_BUNDLE}
          classes={SAMPLE_CLASSES}
          initialSeries={SAMPLE_SERIES}
          initialRescheduleRequests={SAMPLE_RESCHEDULE_REQUESTS}
          initialDateKey={TODAY_KEY}
        />
      </NextIntlClientProvider>,
    );

    expect(viHtml).toContain('Lịch giảng dạy');
    expect(viHtml).toContain('Có ghi chú riêng');
  });

  it('renders TutorLessonDetailClient with bulk attendance, history count, absence alert, and tutor-only private note', () => {
    const html = renderToStaticMarkup(
      <NextIntlClientProvider
        locale="en"
        timeZone="Asia/Ho_Chi_Minh"
        messages={enMessages}
      >
        <TutorLessonDetailClient
          locale="en"
          initialDetail={SAMPLE_DETAIL}
          lessonPlans={[]}
          materials={[]}
          assignments={[]}
        />
      </NextIntlClientProvider>,
    );

    expect(html).toContain('Mark All Present');
    expect(html).toContain('Nguyen Minh Anh');
    expect(html).toContain('Absence alert queued (05-023)');
    expect(html).toContain('History (1)');
    expect(html).toContain('Tutor-Only');
    expect(html).toContain(
      'Confidential tutor note: student needs extra drill on Section 2',
    );
    expect(html).toContain('Publish session feedback');
  });

  it('renders TutorAttendanceClient with student rate summary table and CSV export link', () => {
    const html = renderToStaticMarkup(
      <NextIntlClientProvider
        locale="en"
        timeZone="Asia/Ho_Chi_Minh"
        messages={enMessages}
      >
        <TutorAttendanceClient
          locale="en"
          bundle={SAMPLE_BUNDLE}
          classes={SAMPLE_CLASSES}
        />
      </NextIntlClientProvider>,
    );

    expect(html).toContain('Attendance Rates &amp; Teaching Hours');
    expect(html).toContain('href="/api/v1/lessons/export?format=csv"');
    expect(html).toContain('Nguyen Minh Anh');
    expect(html).toContain('100%');
  });

  it('renders StudentScheduleClient with published feedback, pending feedback fallback, safe Meet links, and reschedule actions', () => {
    const html = renderToStaticMarkup(
      <NextIntlClientProvider
        locale="en"
        timeZone="Asia/Ho_Chi_Minh"
        messages={enMessages}
      >
        <StudentScheduleClient
          locale="en"
          initialLessons={SAMPLE_STUDENT_LESSONS}
          initialDateKey={TODAY_KEY}
        />
      </NextIntlClientProvider>,
    );

    expect(html).toContain('My Class Schedule');
    expect(html).toContain('https://meet.google.com/abc-defg-hij');
    expect(html).not.toContain('javascript:alert(2)');
    expect(html).toContain('Keep up the strong listening pace.');
    expect(html).toContain(
      'Session feedback will appear here once published by your tutor.',
    );
    expect(html).toContain('Request Reschedule');
    expect(html).toContain('School physics competition');
    expect(html).not.toContain('Confidential tutor note');
  });

  it('renders ParentAttendancePage safely with unlinked prompt and no mock child records when unlinked', async () => {
    const element = await ParentAttendancePage({ params: { locale: 'en' } });
    const html = renderToStaticMarkup(
      <NextIntlClientProvider
        locale="en"
        timeZone="Asia/Ho_Chi_Minh"
        messages={enMessages}
      >
        {element}
      </NextIntlClientProvider>,
    );

    expect(html).toContain('No linked children yet');
    expect(html).not.toContain('Nguyen Minh Anh');
  });
});
