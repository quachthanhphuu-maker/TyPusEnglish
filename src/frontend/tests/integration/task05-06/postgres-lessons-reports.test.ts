import crypto from 'node:crypto';
import { Prisma } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { UserDTO } from '@/modules/accounts/contracts/auth-contract';
import { prisma } from '@/lib/db/prisma';
import {
  createTutorAssignment,
  publishAssignmentGrades,
} from '@/modules/assessments/services/assignment-service';
import {
  gradeTutorSubmission,
  submitStudentWork,
} from '@/modules/assessments/services/submission-service';
import {
  createLessonSeries,
  createTutorHoliday,
  createTutorLesson,
  getStudentLessonDetail,
  updateTutorLesson,
} from '@/modules/lessons/services/lesson-service';
import { recordLessonAttendance } from '@/modules/lessons/services/attendance-service';
import {
  createStudentRescheduleRequest,
  resolveTutorRescheduleRequest,
} from '@/modules/lessons/services/reschedule-service';
import { getEnrollmentLessonAnalyticsBridge } from '@/modules/lessons/public-api';
import {
  createLearningGoal,
  getStudentPersonalProgressBundle,
  getTutorAnalyticsOverview,
} from '@/modules/reports/services/analytics-service';
import {
  createPeriodicReport,
  getStudentPublishedReportDetail,
  getTutorPeriodicReportDetail,
  markStudentReportOpened,
  publishPeriodicReport,
  updatePeriodicReportDraft,
} from '@/modules/reports/services/report-service';

vi.mock('server-only', () => ({}));

const RUN_PREFIX = `pg56_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;

function makeActor(id: string, email: string, name: string, roles: UserDTO['roles']): UserDTO {
  return {
    id,
    name,
    email,
    username: id,
    authMethods: ['password'],
    roles,
    onboardingStatus: 'COMPLETE',
    activeWorkspace: roles[0] ?? 'student',
  };
}

describe('PostgreSQL Live Integration — Task 05 (Lessons/Attendance) & Task 06 (Analytics/Periodic Reports)', () => {
  const tutorAId = `${RUN_PREFIX}_tutor_a`;
  const tutorBId = `${RUN_PREFIX}_tutor_b`;
  const studentAUserId = `${RUN_PREFIX}_student_a_user`;
  const parentUserId = `${RUN_PREFIX}_parent_user`;

  const tutorA = makeActor(tutorAId, `${tutorAId}@example.test`, 'PG56 Tutor A', ['tutor']);
  const tutorB = makeActor(tutorBId, `${tutorBId}@example.test`, 'PG56 Tutor B', ['tutor']);
  const studentA = makeActor(studentAUserId, `${studentAUserId}@example.test`, 'PG56 Student A', ['student']);
  const parentActor = makeActor(parentUserId, `${parentUserId}@example.test`, 'PG56 Parent', ['parent']);

  const classAId = `${RUN_PREFIX}_class_a`;
  const profileStudentAId = `${RUN_PREFIX}_prof_a`;
  const profileAtRiskBId = `${RUN_PREFIX}_prof_b`;
  const enrollmentAId = `${RUN_PREFIX}_enr_a`;
  const enrollmentBId = `${RUN_PREFIX}_enr_b`;

  const SECRET_PRIVATE_NOTE = `TOP_SECRET_TUTOR_NOTE_${RUN_PREFIX}`;

  beforeAll(async () => {
    await prisma.$queryRaw`SELECT 1`;

    await prisma.user.createMany({
      data: [
        {
          id: tutorAId,
          email: tutorA.email,
          name: tutorA.name,
          username: tutorAId,
          onboardingStatus: 'COMPLETE',
        },
        {
          id: tutorBId,
          email: tutorB.email,
          name: tutorB.name,
          username: tutorBId,
          onboardingStatus: 'COMPLETE',
        },
        {
          id: studentAUserId,
          email: studentA.email,
          name: studentA.name,
          username: studentAUserId,
          onboardingStatus: 'COMPLETE',
        },
        {
          id: parentUserId,
          email: parentActor.email,
          name: parentActor.name,
          username: parentUserId,
          onboardingStatus: 'COMPLETE',
        },
      ],
    });

    await prisma.userRole.createMany({
      data: [
        { userId: tutorAId, role: 'TUTOR' },
        { userId: tutorBId, role: 'TUTOR' },
        { userId: studentAUserId, role: 'STUDENT' },
        { userId: parentUserId, role: 'PARENT' },
      ],
    });

    await prisma.class.create({
      data: {
        id: classAId,
        ownerTutorId: tutorAId,
        name: 'IELTS Mastery 05-06 Live DB',
        subject: 'ENGLISH',
        gradeLevel: 'GRADE_11',
        proficiencyLevel: 'UPPER_INTERMEDIATE',
        classType: 'SMALL_GROUP',
        maxStudents: 15,
      },
    });

    await prisma.studentProfile.createMany({
      data: [
        {
          id: profileStudentAId,
          ownerTutorId: tutorAId,
          userId: studentAUserId,
          fullName: 'Tran Minh Anh (Synthetic)',
          displayName: 'Minh Anh',
          proficiencyLevel: 'UPPER_INTERMEDIATE',
        },
        {
          id: profileAtRiskBId,
          ownerTutorId: tutorAId,
          userId: null,
          fullName: 'Pham At-Risk Bao (Synthetic)',
          displayName: 'Bao',
          proficiencyLevel: 'INTERMEDIATE',
        },
      ],
    });

    await prisma.enrollment.createMany({
      data: [
        {
          id: enrollmentAId,
          classId: classAId,
          studentProfileId: profileStudentAId,
          ownerTutorId: tutorAId,
          status: 'ACTIVE',
        },
        {
          id: enrollmentBId,
          classId: classAId,
          studentProfileId: profileAtRiskBId,
          ownerTutorId: tutorAId,
          status: 'ACTIVE',
        },
      ],
    });
  });

  afterAll(async () => {
    try {
      const ownedUserIds = [tutorAId, tutorBId, studentAUserId, parentUserId];
      const assignmentRows = await prisma.assignment.findMany({
        where: { ownerTutorId: { in: [tutorAId, tutorBId] } },
        select: { id: true },
      });
      const assignmentIds = assignmentRows.map((a) => a.id);

      const reportRows = await prisma.report.findMany({
        where: { ownerTutorId: { in: [tutorAId, tutorBId] } },
        select: { id: true, versions: { select: { id: true } } },
      });
      const reportIds = reportRows.map((r) => r.id);
      const reportVersionIds = reportRows.flatMap((r) => r.versions.map((v) => v.id));

      const lessonRows = await prisma.lesson.findMany({
        where: { ownerTutorId: { in: [tutorAId, tutorBId] } },
        select: { id: true, attendances: { select: { id: true } } },
      });
      const lessonIds = lessonRows.map((l) => l.id);
      const attendanceIds = lessonRows.flatMap((l) => l.attendances.map((a) => a.id));

      const outboxAggregateIds = [
        ...reportIds,
        ...reportVersionIds,
        ...assignmentIds,
        ...lessonIds,
        ...attendanceIds,
      ];
      if (outboxAggregateIds.length > 0) {
        await prisma.outboxEvent.deleteMany({
          where: { aggregateId: { in: outboxAggregateIds } },
        });
      }
      await prisma.auditEvent.deleteMany({
        where: { actorUserId: { in: ownedUserIds } },
      });
      await prisma.idempotencyRecord.deleteMany({
        where: { actorUserId: { in: ownedUserIds } },
      });
      await prisma.studyActivityDay.deleteMany({
        where: { userId: { in: ownedUserIds } },
      });
      await prisma.learningGoal.deleteMany({
        where: { ownerUserId: { in: ownedUserIds } },
      });
      if (reportIds.length > 0) {
        await prisma.report.deleteMany({
          where: { id: { in: reportIds } },
        });
      }

      if (lessonIds.length > 0) {
        await prisma.lesson.deleteMany({
          where: { id: { in: lessonIds } },
        });
      }
      await prisma.lessonSeries.deleteMany({
        where: { ownerTutorId: { in: [tutorAId, tutorBId] } },
      });
      await prisma.tutorHoliday.deleteMany({
        where: { ownerTutorId: { in: [tutorAId, tutorBId] } },
      });

      if (assignmentIds.length > 0) {
        await prisma.submission.deleteMany({
          where: { assignmentId: { in: assignmentIds } },
        });
        await prisma.assignment.updateMany({
          where: { id: { in: assignmentIds } },
          data: { currentVersionId: null },
        });
        await prisma.assignment.deleteMany({
          where: { id: { in: assignmentIds } },
        });
      }

      await prisma.enrollment.deleteMany({
        where: { ownerTutorId: { in: [tutorAId, tutorBId] } },
      });
      await prisma.studentProfile.deleteMany({
        where: { ownerTutorId: { in: [tutorAId, tutorBId] } },
      });
      await prisma.class.deleteMany({
        where: { ownerTutorId: { in: [tutorAId, tutorBId] } },
      });
      await prisma.user.deleteMany({
        where: { id: { in: ownedUserIds } },
      });
    } finally {
      await prisma.$disconnect();
    }
  });

  it('1. verifies Task 05 & Task 06 tables and PostgreSQL CHECK constraints (lessons_scheduled_window_check)', async () => {
    const tables = await prisma.$queryRaw<Array<{ tablename: string }>>`
      SELECT tablename FROM pg_tables WHERE schemaname = 'public'
    `;
    const names = new Set(tables.map((t) => t.tablename));
    for (const expected of [
      'outbox_events',
      'tutor_holidays',
      'lesson_series',
      'lessons',
      'private_lesson_notes',
      'attendances',
      'attendance_histories',
      'parent_lesson_feedbacks',
      'lesson_reschedule_requests',
      'learning_goals',
      'study_activity_days',
      'reports',
      'report_versions',
      'report_recipients',
    ]) {
      expect(names.has(expected)).toBe(true);
    }

    // Invalid window (end <= start) must fail PostgreSQL CHECK constraint 23514
    const start = new Date('2026-12-15T10:00:00.000Z');
    await expect(
      prisma.lesson.create({
        data: {
          ownerTutorId: tutorAId,
          classId: classAId,
          occurrenceType: 'SINGLE',
          title: 'Invalid Window Lesson',
          scheduledStartAt: start,
          scheduledEndAt: start,
          timezone: 'Asia/Ho_Chi_Minh',
          deliveryMode: 'ONLINE',
        },
      }),
    ).rejects.toSatisfy((err: unknown) => {
      return (
        err instanceof Prisma.PrismaClientKnownRequestError ||
        String(err).includes('lessons_scheduled_window_check') ||
        String(err).includes('23514')
      );
    });
  });

  it('2. runs Task 05 recurring series, holiday skip, conflict detection, attendance history, absence OutboxEvent, reschedule & PrivateLessonNote isolation', async () => {
    // Holiday on Thursday 2026-12-10
    await createTutorHoliday(
      {
        title: 'Tutor Seminar Day Off',
        startDate: '2026-12-10',
        endDate: '2026-12-10',
        isRecurringYearly: false,
      },
      tutorA,
    );

    // Tue (2) & Thu (4) between 2026-12-08 and 2026-12-16 -> 2026-12-08 (Tue), 2026-12-10 (Thu - skipped!), 2026-12-15 (Tue)
    const seriesResult = await createLessonSeries(
      {
        classId: classAId,
        title: 'IELTS Evening Live Series',
        daysOfWeek: [2, 4],
        startTimeLocal: '19:00',
        durationMinutes: 90,
        timezone: 'Asia/Ho_Chi_Minh',
        seriesStartDate: '2026-12-08',
        seriesEndDate: '2026-12-16',
        deliveryMode: 'ONLINE',
        meetingUrl: 'https://meet.google.com/abc-defg-hij',
        objectives: ['Speaking fluency', 'Reading skimming'],
      },
      tutorA,
    );

    expect(seriesResult.lessonsCreated).toBe(2);
    expect(seriesResult.series.skippedHolidayCount).toBe(1);

    const createdLessons = await prisma.lesson.findMany({
      where: { seriesId: seriesResult.series.id },
      orderBy: { scheduledStartAt: 'asc' },
    });
    expect(createdLessons).toHaveLength(2);
    const lesson1 = createdLessons[0]!;
    const lesson2 = createdLessons[1]!;

    // Overlapping lesson without override must throw SCHEDULE_CONFLICT
    await expect(
      createTutorLesson(
        {
          classId: classAId,
          title: 'Conflicting Slot',
          scheduledStartAt: lesson1.scheduledStartAt.toISOString(),
          scheduledEndAt: lesson1.scheduledEndAt.toISOString(),
          deliveryMode: 'OFFLINE',
          locationText: 'Room 102',
        },
        tutorA,
      ),
    ).rejects.toMatchObject({ code: 'SCHEDULE_CONFLICT' });

    // Save private tutor note on lesson 1
    await updateTutorLesson(
      lesson1.id,
      {
        privateNote: SECRET_PRIVATE_NOTE,
        privateFollowUp: 'Call guardian once Module 07 ships',
      },
      tutorA,
    );

    // Record bulk attendance on lesson 1 (Student A PRESENT + published feedback, Student B ABSENT -> triggers OutboxEvent)
    await recordLessonAttendance(
      lesson1.id,
      {
        markLessonCompleted: true,
        taughtSummary: 'Practiced Academic Reading Section 2',
        topicsToReview: ['Paraphrasing headings'],
        items: [
          {
            enrollmentId: enrollmentAId,
            status: 'PRESENT',
            comprehensionRating: 5,
            participationRating: 4,
            parentSummaryNote: 'Excellent focus during timed drill.',
            publishFeedback: true,
          },
          {
            enrollmentId: enrollmentBId,
            status: 'ABSENT',
            reason: 'No notice given',
            publishFeedback: false,
          },
        ],
      },
      tutorA,
    );

    // Record attendance on lesson 2 as well so Student B reaches 2 unexcused absences, then edit lesson 1 status to test AttendanceHistory
    await recordLessonAttendance(
      lesson2.id,
      {
        markLessonCompleted: true,
        taughtSummary: 'Writing Task 2 Argumentation',
        items: [
          {
            enrollmentId: enrollmentAId,
            status: 'LATE',
            lateMinutes: 10,
            reason: 'Traffic delay',
            comprehensionRating: 4,
            participationRating: 5,
            parentSummaryNote: 'Good recovery after arriving.',
            publishFeedback: true,
          },
          {
            enrollmentId: enrollmentBId,
            status: 'ABSENT',
            reason: 'Unexcused miss #2',
          },
        ],
      },
      tutorA,
    );

    // Verify OutboxEvent queued for LESSON_STUDENT_ABSENT (aggregateType: ATTENDANCE)
    const absentAttendanceRow = await prisma.attendance.findFirstOrThrow({
      where: { lessonId: lesson1.id, enrollmentId: enrollmentBId },
    });
    const absenceOutbox = await prisma.outboxEvent.findFirst({
      where: {
        topic: 'LESSON_STUDENT_ABSENT',
        aggregateId: absentAttendanceRow.id,
      },
    });
    expect(absenceOutbox).not.toBeNull();

    // Edit lesson 1 attendance reason for Student A -> verifies append-only AttendanceHistory count === 2
    await recordLessonAttendance(
      lesson1.id,
      {
        items: [
          {
            enrollmentId: enrollmentAId,
            status: 'PRESENT',
            reason: 'Arrived 5 mins early',
            comprehensionRating: 5,
            participationRating: 5,
            parentSummaryNote: 'Excellent focus during timed drill.',
            publishFeedback: true,
          },
        ],
      },
      tutorA,
    );

    const historyRowsA = await prisma.attendanceHistory.findMany({
      where: { lessonId: lesson1.id, enrollmentId: enrollmentAId },
    });
    expect(historyRowsA.length).toBeGreaterThanOrEqual(2);

    // Student A views lesson 1 -> NEVER sees SECRET_PRIVATE_NOTE or Student B's attendance!
    const studentLessonView = await getStudentLessonDetail(lesson1.id, studentA);
    expect(studentLessonView).not.toBeNull();
    const serializedStudentLesson = JSON.stringify(studentLessonView);
    expect(serializedStudentLesson).not.toContain(SECRET_PRIVATE_NOTE);
    expect(studentLessonView?.myAttendance?.publishedSummaryNote).toBe(
      'Excellent focus during timed drill.',
    );

    // Bridge check for Module 06 -> also strictly excludes PrivateLessonNote
    const bridgeData = await getEnrollmentLessonAnalyticsBridge({
      ownerTutorId: tutorAId,
      classId: classAId,
    });
    expect(JSON.stringify(bridgeData)).not.toContain(SECRET_PRIVATE_NOTE);

    // Create a 3rd upcoming SCHEDULED lesson & test Student Reschedule Request -> Tutor Approve
    const upcomingLesson = await createTutorLesson(
      {
        classId: classAId,
        title: 'Upcoming Speaking Mock',
        scheduledStartAt: '2026-12-20T12:00:00.000Z',
        scheduledEndAt: '2026-12-20T13:30:00.000Z',
        deliveryMode: 'ONLINE',
        meetingUrl: 'https://zoom.us/j/123456789',
      },
      tutorA,
    );

    const rescheduleReq = await createStudentRescheduleRequest(
      upcomingLesson.id,
      {
        proposedStartAt: '2026-12-21T12:00:00.000Z',
        proposedEndAt: '2026-12-21T13:30:00.000Z',
        reason: 'School exam overlap',
      },
      studentA,
    );
    expect(rescheduleReq.status).toBe('PENDING');

    const resolvedReq = await resolveTutorRescheduleRequest(
      rescheduleReq.id,
      {
        action: 'APPROVE_RESCHEDULE',
        tutorResponseNote: 'Moved to Monday evening',
      },
      tutorA,
    );
    expect(resolvedReq.status).toBe('APPROVED');

    // Blocked 05-022: Parent receives FORBIDDEN
    await expect(getStudentLessonDetail(lesson1.id, parentActor)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
  });

  it('3. runs Task 06 Analytics, At-Risk Detection, 4-Skill Breakdown, Vocabulary, Streak, Learning Goals & Immutable Periodic Report Versions against PostgreSQL', async () => {
    const pastDueAt = new Date(Date.now() - 2 * 3600 * 1000).toISOString();
    const futureDueAt = new Date(Date.now() + 48 * 3600 * 1000).toISOString();

    // Assignment 1 (past due, ALLOW_LATE): Reading + Writing + Flashcards
    const assignment1 = await createTutorAssignment(
      {
        classId: classAId,
        title: 'Integrated Skills & Vocab Check 1',
        dueAt: pastDueAt,
        latePolicy: 'ALLOW_LATE',
        allowResubmission: false,
        publishNow: true,
        customQuestions: [
          {
            position: 0,
            questionType: 'READING_COMPREHENSION',
            prompt: 'Read the passage and answer.',
            points: 4,
            metadata: {
              passageTitle: 'Urban Trees',
              passageText: 'Trees cool urban neighborhoods significantly.',
              readingSubItems: [
                {
                  subId: 'sub1',
                  prompt: 'What do trees cool?',
                  points: 4,
                  options: [
                    { id: 'o1', text: 'Urban neighborhoods', isCorrect: true },
                    { id: 'o2', text: 'Oceans', isCorrect: false },
                  ],
                },
              ],
            },
          },
          {
            position: 1,
            questionType: 'WRITING',
            prompt: 'Summarize the benefit in one sentence.',
            points: 4,
            rubric: 'Clear summary.',
          },
          {
            position: 2,
            questionType: 'FLASHCARD',
            prompt: 'Review key academic terms.',
            points: 2,
            metadata: {
              flashcardItems: [
                { id: 'fc1', term: 'Mitigate', definition: 'Make less severe', orderIndex: 0 },
                { id: 'fc2', term: 'Canopy', definition: 'Upper layer of trees', orderIndex: 1 },
              ],
            },
          },
        ],
      },
      tutorA,
    );

    // Assignment 2 (also past due -> Student B misses BOTH assignments -> FREQUENT_MISSED_HOMEWORK!)
    const assignment2 = await createTutorAssignment(
      {
        classId: classAId,
        title: 'Quick Grammar Check 2',
        dueAt: pastDueAt,
        latePolicy: 'ALLOW_LATE',
        publishNow: true,
        customQuestions: [
          {
            position: 0,
            questionType: 'TRUE_FALSE',
            prompt: 'Water boils at 100C at sea level.',
            points: 5,
            metadata: { correctBoolean: true },
          },
        ],
      },
      tutorA,
    );

    // Student A submits Assignment 1 & Assignment 2; Student B submits NEITHER
    const qReading = assignment1.questions[0]!;
    const qWriting = assignment1.questions[1]!;
    const qFlash = assignment1.questions[2]!;

    await submitStudentWork(
      assignment1.id,
      {
        idempotencyKey: `idem_${RUN_PREFIX}_a1`,
        answers: [
          { questionId: qReading.id, readingSubAnswers: { sub1: 'o1' } },
          { questionId: qWriting.id, writtenText: 'Urban trees help mitigate city heat.' },
          { questionId: qFlash.id, flashcardCompletedIds: ['fc1', 'fc2'] },
        ],
        attachmentIds: [],
      },
      studentA,
    );

    const subA1 = await prisma.submission.findFirstOrThrow({
      where: { assignmentId: assignment1.id, enrollmentId: enrollmentAId },
    });
    await gradeTutorSubmission(
      subA1.id,
      {
        action: 'SAVE_GRADE',
        overallFeedback: 'Great reading and writing accuracy!',
        questionGrades: [{ questionId: qWriting.id, awardedScore: 3.5, feedback: 'Concise' }],
      },
      tutorA,
    );
    await publishAssignmentGrades(assignment1.id, { publishAnswerKey: true }, tutorA);

    const qTf = assignment2.questions[0]!;
    await submitStudentWork(
      assignment2.id,
      {
        idempotencyKey: `idem_${RUN_PREFIX}_a2`,
        answers: [{ questionId: qTf.id, booleanAnswer: true }],
        attachmentIds: [],
      },
      studentA,
    );
    await publishAssignmentGrades(assignment2.id, { publishAnswerKey: true }, tutorA);

    // Tutor Analytics Overview: check null !== 0 semantics, At-Risk detection on Student B, and zero PrivateLessonNote leak
    const overview = await getTutorAnalyticsOverview(tutorA, { classId: classAId });
    expect(JSON.stringify(overview)).not.toContain(SECRET_PRIVATE_NOTE);

    const rowA = overview.students.find((s) => s.studentProfileId === profileStudentAId);
    const rowB = overview.students.find((s) => s.studentProfileId === profileAtRiskBId);
    expect(rowA).toBeDefined();
    expect(rowB).toBeDefined();
    // Student B has 0 submissions -> averagePublishedScorePercent MUST be null (NOT 0!)
    expect(rowB?.averagePublishedScorePercent).toBeNull();
    expect(rowB?.isAtRisk).toBe(true);

    const alertB = overview.atRiskAlerts.find((a) => a.studentProfileId === profileAtRiskBId);
    expect(alertB).toBeDefined();
    expect(alertB?.riskReasons).toEqual(
      expect.arrayContaining(['FREQUENT_MISSED_HOMEWORK', 'FREQUENT_ABSENCES']),
    );

    // Student A creates a personal Learning Goal & fetches Personal Progress Bundle
    const createdGoal = await createLearningGoal(studentA, {
      title: 'Master 10 Academic Words',
      metricType: 'VOCABULARY_COUNT',
      targetValue: 10,
      targetDate: futureDueAt,
    });
    expect(createdGoal.metricType).toBe('VOCABULARY_COUNT');
    expect(createdGoal.currentValue).toBeGreaterThanOrEqual(2);

    const progressBundle = await getStudentPersonalProgressBundle(studentA);
    expect(progressBundle.vocabularyLearnedCount).toBeGreaterThanOrEqual(2);
    expect(progressBundle.streak.totalActiveDays).toBeGreaterThanOrEqual(1);
    expect(progressBundle.gradeHistory.length).toBe(2);

    const readingSkill = progressBundle.skillBreakdown.find((s) => s.skill === 'READING');
    const writingSkill = progressBundle.skillBreakdown.find((s) => s.skill === 'WRITING');
    expect(readingSkill?.accuracyPercent).toBe(100);
    expect(writingSkill?.accuracyPercent).toBe(87.5);

    // Periodic Report lifecycle: Create Draft -> Edit -> Publish v1 -> Edit -> Re-Publish v2 (Immutable Versions!)
    const reportDraft = await createPeriodicReport(tutorA, {
      enrollmentId: enrollmentAId,
      periodType: 'MONTHLY',
      periodStart: '2026-12-01T00:00:00.000Z',
      periodEnd: '2026-12-31T23:59:59.000Z',
      strengths: 'Consistent reading comprehension',
      areasForImprovement: 'Time management on essays',
      tutorComments: 'Initial draft comment v1',
      recommendedNextGoals: ['Complete 2 timed essays'],
      publishNow: false,
    });
    expect(reportDraft.status).toBe('DRAFT');
    expect(reportDraft.parentSharingBlockedReason).toBe('PARENT_LINK_MODULE_07_PENDING');
    expect(JSON.stringify(reportDraft)).not.toContain(SECRET_PRIVATE_NOTE);

    const publishedV1 = await publishPeriodicReport(tutorA, reportDraft.id, {
      shareWithLinkedStudent: true,
    });
    expect(publishedV1.status).toBe('PUBLISHED');
    expect(publishedV1.currentVersionNumber).toBe(1);
    expect(publishedV1.versions).toHaveLength(1);

    // Edit narrative & re-publish -> creates Version 2 without mutating Version 1!
    await updatePeriodicReportDraft(tutorA, reportDraft.id, {
      tutorComments: 'Updated published comment v2',
      recommendedNextGoals: ['Complete 3 timed essays', 'Expand collocations'],
    });
    const publishedV2 = await publishPeriodicReport(tutorA, reportDraft.id, {
      shareWithLinkedStudent: true,
    });
    expect(publishedV2.currentVersionNumber).toBe(2);

    const fullReport = await getTutorPeriodicReportDetail(tutorA, reportDraft.id);
    expect(fullReport?.versions).toHaveLength(2);
    const v1Snapshot = fullReport?.versions.find((v) => v.versionNumber === 1)?.snapshot;
    const v2Snapshot = fullReport?.versions.find((v) => v.versionNumber === 2)?.snapshot;
    expect(v1Snapshot?.narrative.tutorComments).toBe('Initial draft comment v1');
    expect(v2Snapshot?.narrative.tutorComments).toBe('Updated published comment v2');

    const v2Record = fullReport?.versions.find((v) => v.versionNumber === 2);
    expect(v2Record).toBeDefined();

    // Verify AuditEvent + OutboxEvent written atomically on publish
    const reportAudit = await prisma.auditEvent.findFirst({
      where: {
        actorUserId: tutorAId,
        action: 'REPORT_VERSION_PUBLISHED',
        targetId: v2Record!.id,
      },
    });
    expect(reportAudit).not.toBeNull();

    const reportOutbox = await prisma.outboxEvent.findFirst({
      where: {
        topic: 'REPORT_VERSION_PUBLISHED',
        aggregateId: v2Record!.id,
      },
    });
    expect(reportOutbox).not.toBeNull();

    // Student A reads published report & stamps firstOpenedAt ONCE idempotently
    const studentReportVersion = await getStudentPublishedReportDetail(studentA, reportDraft.id);
    expect(studentReportVersion).not.toBeNull();
    expect(studentReportVersion?.versionNumber).toBe(2);

    const open1 = await markStudentReportOpened(studentA, studentReportVersion!.id);
    await new Promise((r) => setTimeout(r, 15));
    const open2 = await markStudentReportOpened(studentA, studentReportVersion!.id);
    expect(open2.firstOpenedAt).toBe(open1.firstOpenedAt);

    // Cross-tutor & Blocked Parent checks (06-023)
    await expect(getTutorAnalyticsOverview(tutorB, { classId: classAId })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    await expect(
      getStudentPublishedReportDetail(parentActor, reportDraft.id),
    ).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
  });
});
