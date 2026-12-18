import type {
  AttendanceHistoryItemDTO,
  LessonAttachedMaterialRefDTO,
  LessonAttendanceRowTutorDTO,
  LessonLinkedAssignmentRefDTO,
  LessonRescheduleRequestDTO,
  LessonSeriesDTO,
  StudentAttendanceRateSummaryDTO,
  StudentLessonItemDTO,
  TutorHolidayDTO,
  TutorLessonDetailDTO,
  TutorLessonSummaryDTO,
  TutorTeachingStatsDTO,
} from '../contracts/lesson-contract';

export function toIsoString(dateOrStr: Date | string): string {
  return dateOrStr instanceof Date ? dateOrStr.toISOString() : String(dateOrStr);
}

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function computeAttendanceRatePercent(
  presentCount: number,
  lateCount: number,
  absentCount: number,
  _excusedCount: number,
): number {
  const effectiveDenominator = Math.max(1, presentCount + lateCount + absentCount);
  if (presentCount + lateCount === 0 && absentCount === 0) {
    return 0;
  }
  return round2(((presentCount + lateCount) / effectiveDenominator) * 100);
}

export function toTutorHolidayDTO(h: any): TutorHolidayDTO {
  return {
    id: h.id,
    title: h.title,
    startDate: h.startDate,
    endDate: h.endDate,
    isRecurringYearly: Boolean(h.isRecurringYearly),
    notes: h.notes ?? null,
    createdAt: toIsoString(h.createdAt),
  };
}

export function toLessonSeriesDTO(series: any): LessonSeriesDTO {
  return {
    id: series.id,
    classId: series.classId,
    className: series.class?.name ?? '',
    title: series.title,
    daysOfWeek: series.daysOfWeek ?? [],
    startTimeLocal: series.startTimeLocal,
    durationMinutes: series.durationMinutes,
    timezone: series.timezone,
    seriesStartDate: series.seriesStartDate,
    seriesEndDate: series.seriesEndDate,
    deliveryMode: series.deliveryMode,
    locationText: series.locationText ?? null,
    meetingUrl: series.meetingUrl ?? null,
    isActive: Boolean(series.isActive),
    generatedCount: series.generatedCount ?? 0,
    skippedHolidayCount: series.skippedHolidayCount ?? 0,
    createdAt: toIsoString(series.createdAt),
  };
}

export function toLessonRescheduleRequestDTO(req: any): LessonRescheduleRequestDTO {
  const currentStart = req.lesson?.scheduledStartAt ?? req.proposedStartAt;
  const currentEnd = req.lesson?.scheduledEndAt ?? req.proposedEndAt;
  return {
    id: req.id,
    lessonId: req.lessonId,
    lessonTitle: req.lesson?.title ?? '',
    classId: req.classId,
    className: req.class?.name ?? '',
    requestedByUserId: req.requestedByUserId,
    requestedByName:
      req.requestedBy?.name ?? req.requestedBy?.username ?? 'Student',
    studentProfileId: req.studentProfileId ?? null,
    currentStartAt: toIsoString(currentStart),
    currentEndAt: toIsoString(currentEnd),
    proposedStartAt: toIsoString(req.proposedStartAt),
    proposedEndAt: toIsoString(req.proposedEndAt),
    reason: req.reason,
    status: req.status,
    tutorResponseNote: req.tutorResponseNote ?? null,
    resolvedAt: req.resolvedAt ? toIsoString(req.resolvedAt) : null,
    createdAt: toIsoString(req.createdAt),
  };
}

export function toTutorLessonSummaryDTO(lesson: any): TutorLessonSummaryDTO {
  const activeEnrollments: any[] = lesson.class?.enrollments ?? [];
  const activeEnrollmentIds = new Set(activeEnrollments.map((e) => e.id));
  const attendances: any[] = lesson.attendances ?? [];

  let presentCount = 0;
  let lateCount = 0;
  let absentCount = 0;
  let excusedCount = 0;

  for (const att of attendances) {
    if (activeEnrollmentIds.size > 0 && !activeEnrollmentIds.has(att.enrollmentId)) {
      continue;
    }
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
  }

  const pendingRescheduleCount = (lesson.rescheduleRequests ?? []).filter(
    (r: any) => r.status === 'PENDING',
  ).length;

  const hasPrivateNote = Boolean(
    lesson.privateNote &&
      ((lesson.privateNote.content && lesson.privateNote.content.trim().length > 0) ||
        (lesson.privateNote.followUp && lesson.privateNote.followUp.trim().length > 0)),
  );

  return {
    id: lesson.id,
    classId: lesson.classId,
    className: lesson.class?.name ?? '',
    subjectCode: lesson.class?.subject ?? 'ENGLISH',
    seriesId: lesson.seriesId ?? null,
    occurrenceType: lesson.occurrenceType,
    makeupForLessonId: lesson.makeupForLessonId ?? null,
    title: lesson.title,
    scheduledStartAt: toIsoString(lesson.scheduledStartAt),
    scheduledEndAt: toIsoString(lesson.scheduledEndAt),
    actualStartedAt: lesson.actualStartedAt ? toIsoString(lesson.actualStartedAt) : null,
    actualEndedAt: lesson.actualEndedAt ? toIsoString(lesson.actualEndedAt) : null,
    timezone: lesson.timezone,
    status: lesson.status,
    deliveryMode: lesson.deliveryMode,
    locationText: lesson.locationText ?? null,
    meetingUrl: lesson.meetingUrl ?? null,
    presentCount,
    lateCount,
    absentCount,
    excusedCount,
    totalStudents: activeEnrollments.length,
    pendingRescheduleCount,
    hasPrivateNote,
  };
}

export function toTutorLessonDetailDTO(params: {
  lesson: any;
  lessonPlanTitle: string | null;
  attachedMaterials: LessonAttachedMaterialRefDTO[];
  linkedAssignments: LessonLinkedAssignmentRefDTO[];
}): TutorLessonDetailDTO {
  const { lesson } = params;
  const summary = toTutorLessonSummaryDTO(lesson);

  const attendanceByEnrollmentId = new Map<string, any>();
  for (const att of lesson.attendances ?? []) {
    attendanceByEnrollmentId.set(att.enrollmentId, att);
  }

  const feedbackByEnrollmentId = new Map<string, any>();
  for (const fb of lesson.parentFeedbacks ?? []) {
    feedbackByEnrollmentId.set(fb.enrollmentId, fb);
  }

  const rosterAttendance: LessonAttendanceRowTutorDTO[] = (
    lesson.class?.enrollments ?? []
  ).map((enr: any) => {
    const att = attendanceByEnrollmentId.get(enr.id) ?? null;
    const fb = feedbackByEnrollmentId.get(enr.id) ?? null;
    const history: AttendanceHistoryItemDTO[] = (att?.histories ?? []).map((h: any) => ({
      id: h.id,
      previousStatus: h.previousStatus ?? null,
      newStatus: h.newStatus,
      previousReason: h.previousReason ?? null,
      newReason: h.newReason ?? null,
      changedByUserId: h.changedByUserId,
      changedByName: h.changedBy?.name ?? h.changedBy?.username ?? 'Tutor',
      changedAt: toIsoString(h.changedAt),
    }));

    return {
      enrollmentId: enr.id,
      studentProfileId: enr.studentProfileId,
      studentName: enr.studentProfile?.fullName ?? 'Student',
      hasAccount: Boolean(enr.studentProfile?.userId),
      status: att?.status ?? null,
      lateMinutes: att?.lateMinutes ?? null,
      reason: att?.reason ?? null,
      absenceAlertQueuedAt: att?.absenceAlertQueuedAt
        ? toIsoString(att.absenceAlertQueuedAt)
        : null,
      comprehensionRating: fb?.comprehensionRating ?? null,
      comprehensionNotes: fb?.comprehensionNotes ?? null,
      participationRating: fb?.participationRating ?? null,
      attitudeNotes: fb?.attitudeNotes ?? null,
      individualTopicsToReview: fb?.individualTopicsToReview ?? [],
      parentSummaryNote: fb?.parentSummaryNote ?? null,
      isFeedbackPublished: Boolean(fb?.isPublished),
      feedbackPublishedAt: fb?.publishedAt ? toIsoString(fb.publishedAt) : null,
      updatedAt: att?.updatedAt
        ? toIsoString(att.updatedAt)
        : fb?.updatedAt
          ? toIsoString(fb.updatedAt)
          : null,
      history,
    };
  });

  const rescheduleRequests: LessonRescheduleRequestDTO[] = (
    lesson.rescheduleRequests ?? []
  ).map((req: any) =>
    toLessonRescheduleRequestDTO({
      ...req,
      lesson: {
        id: lesson.id,
        title: lesson.title,
        scheduledStartAt: lesson.scheduledStartAt,
        scheduledEndAt: lesson.scheduledEndAt,
      },
      class: {
        id: lesson.classId,
        name: lesson.class?.name ?? '',
      },
    }),
  );

  return {
    ...summary,
    statusReason: lesson.statusReason ?? null,
    objectives: lesson.objectives ?? [],
    plannedContent: lesson.plannedContent ?? null,
    taughtSummary: lesson.taughtSummary ?? null,
    topicsToReview: lesson.topicsToReview ?? [],
    lessonPlanId: lesson.lessonPlanId ?? null,
    lessonPlanTitle: params.lessonPlanTitle,
    attachedMaterials: params.attachedMaterials,
    linkedAssignments: params.linkedAssignments,
    privateNote: lesson.privateNote?.content ?? null,
    privateFollowUp: lesson.privateNote?.followUp ?? null,
    rosterAttendance,
    rescheduleRequests,
    createdAt: toIsoString(lesson.createdAt),
    updatedAt: toIsoString(lesson.updatedAt),
  };
}

/**
 * Redacts a lesson for student viewing (05-017 & 05-029 boundary):
 * - Strictly excludes `privateNote`, `privateFollowUp`, `lessonPlanId`, `lessonPlanTitle`
 * - Strictly excludes other students' attendance and reschedule requests
 * - Reveals feedback fields ONLY when `ParentLessonFeedback.isPublished === true`.
 */
export function toStudentLessonItemDTO(params: {
  lesson: any;
  studentUserId: string;
  enrollmentId: string;
  attachedMaterials: LessonAttachedMaterialRefDTO[];
  linkedAssignments: LessonLinkedAssignmentRefDTO[];
}): StudentLessonItemDTO {
  const { lesson } = params;
  const myAtt = (lesson.attendances ?? []).find(
    (a: any) => a.enrollmentId === params.enrollmentId,
  );
  const myFb = (lesson.parentFeedbacks ?? []).find(
    (f: any) => f.enrollmentId === params.enrollmentId,
  );

  const isPublished = Boolean(myFb?.isPublished);

  const myAttendance =
    myAtt || isPublished
      ? {
          status: myAtt?.status ?? null,
          lateMinutes: myAtt?.lateMinutes ?? null,
          reason: myAtt?.reason ?? null,
          comprehensionRating: isPublished ? myFb?.comprehensionRating ?? null : null,
          comprehensionNotes: isPublished ? myFb?.comprehensionNotes ?? null : null,
          participationRating: isPublished ? myFb?.participationRating ?? null : null,
          attitudeNotes: isPublished ? myFb?.attitudeNotes ?? null : null,
          individualTopicsToReview: isPublished ? myFb?.individualTopicsToReview ?? [] : [],
          publishedSummaryNote: isPublished ? myFb?.parentSummaryNote ?? null : null,
        }
      : null;

  const myRescheduleRequests: LessonRescheduleRequestDTO[] = (
    lesson.rescheduleRequests ?? []
  )
    .filter((req: any) => req.requestedByUserId === params.studentUserId)
    .map((req: any) =>
      toLessonRescheduleRequestDTO({
        ...req,
        lesson: {
          id: lesson.id,
          title: lesson.title,
          scheduledStartAt: lesson.scheduledStartAt,
          scheduledEndAt: lesson.scheduledEndAt,
        },
        class: {
          id: lesson.classId,
          name: lesson.class?.name ?? '',
        },
      }),
    );

  const tutorName =
    lesson.class?.ownerTutor?.name ??
    lesson.class?.ownerTutor?.username ??
    'Tutor';

  return {
    id: lesson.id,
    classId: lesson.classId,
    className: lesson.class?.name ?? '',
    tutorName,
    subjectCode: lesson.class?.subject ?? 'ENGLISH',
    occurrenceType: lesson.occurrenceType,
    title: lesson.title,
    scheduledStartAt: toIsoString(lesson.scheduledStartAt),
    scheduledEndAt: toIsoString(lesson.scheduledEndAt),
    timezone: lesson.timezone,
    status: lesson.status,
    deliveryMode: lesson.deliveryMode,
    locationText: lesson.locationText ?? null,
    meetingUrl: lesson.meetingUrl ?? null,
    objectives: lesson.objectives ?? [],
    plannedContent: lesson.plannedContent ?? null,
    taughtSummary: lesson.taughtSummary ?? null,
    topicsToReview: lesson.topicsToReview ?? [],
    attachedMaterials: params.attachedMaterials,
    linkedAssignments: params.linkedAssignments,
    myAttendance,
    myRescheduleRequests,
  };
}

export function computeTutorTeachingStats(
  lessons: any[],
  rangeStart?: string,
  rangeEnd?: string,
): TutorTeachingStatsDTO {
  let scheduledLessonsCount = 0;
  let completedLessonsCount = 0;
  let cancelledLessonsCount = 0;
  let postponedLessonsCount = 0;
  let makeupLessonsCount = 0;
  let scheduledMs = 0;
  let actualTaughtMs = 0;
  let pendingRescheduleRequestsCount = 0;

  let totalPresent = 0;
  let totalLate = 0;
  let totalAbsent = 0;
  let totalExcused = 0;

  const perStudentAgg = new Map<
    string,
    {
      enrollmentId: string;
      studentProfileId: string;
      studentName: string;
      classId: string;
      className: string;
      completedLessonsCount: number;
      presentCount: number;
      lateCount: number;
      absentCount: number;
      excusedCount: number;
    }
  >();

  for (const lesson of lessons) {
    if (lesson.occurrenceType === 'MAKEUP') {
      makeupLessonsCount += 1;
    }

    switch (lesson.status) {
      case 'SCHEDULED':
        scheduledLessonsCount += 1;
        break;
      case 'COMPLETED':
        completedLessonsCount += 1;
        break;
      case 'CANCELLED':
        cancelledLessonsCount += 1;
        break;
      case 'POSTPONED':
        postponedLessonsCount += 1;
        break;
    }

    const schedStart = new Date(lesson.scheduledStartAt).getTime();
    const schedEnd = new Date(lesson.scheduledEndAt).getTime();
    if (lesson.status !== 'CANCELLED' && schedEnd > schedStart) {
      scheduledMs += schedEnd - schedStart;
    }

    if (lesson.status === 'COMPLETED') {
      const actualStart = lesson.actualStartedAt
        ? new Date(lesson.actualStartedAt).getTime()
        : schedStart;
      const actualEnd = lesson.actualEndedAt
        ? new Date(lesson.actualEndedAt).getTime()
        : schedEnd;
      if (actualEnd >= actualStart) {
        actualTaughtMs += actualEnd - actualStart;
      }
    }

    pendingRescheduleRequestsCount += (lesson.rescheduleRequests ?? []).filter(
      (r: any) => r.status === 'PENDING',
    ).length;

    const enrollmentsById = new Map<string, any>();
    for (const enr of lesson.class?.enrollments ?? []) {
      enrollmentsById.set(enr.id, enr);
    }

    for (const att of lesson.attendances ?? []) {
      const enr = enrollmentsById.get(att.enrollmentId);
      if (!enr) continue;

      let entry = perStudentAgg.get(enr.id);
      if (!entry) {
        entry = {
          enrollmentId: enr.id,
          studentProfileId: enr.studentProfileId,
          studentName: enr.studentProfile?.fullName ?? 'Student',
          classId: lesson.classId,
          className: lesson.class?.name ?? '',
          completedLessonsCount: 0,
          presentCount: 0,
          lateCount: 0,
          absentCount: 0,
          excusedCount: 0,
        };
        perStudentAgg.set(enr.id, entry);
      }

      if (lesson.status === 'COMPLETED') {
        entry.completedLessonsCount += 1;
      }

      switch (att.status) {
        case 'PRESENT':
          totalPresent += 1;
          entry.presentCount += 1;
          break;
        case 'LATE':
          totalLate += 1;
          entry.lateCount += 1;
          break;
        case 'ABSENT':
          totalAbsent += 1;
          entry.absentCount += 1;
          break;
        case 'EXCUSED':
          totalExcused += 1;
          entry.excusedCount += 1;
          break;
      }
    }
  }

  const studentAttendanceRates: StudentAttendanceRateSummaryDTO[] = Array.from(
    perStudentAgg.values(),
  ).map((agg) => ({
    ...agg,
    attendanceRatePercent: computeAttendanceRatePercent(
      agg.presentCount,
      agg.lateCount,
      agg.absentCount,
      agg.excusedCount,
    ),
  }));

  return {
    rangeStart: rangeStart ?? null,
    rangeEnd: rangeEnd ?? null,
    scheduledLessonsCount,
    completedLessonsCount,
    cancelledLessonsCount,
    postponedLessonsCount,
    makeupLessonsCount,
    scheduledHours: round2(scheduledMs / 3_600_000),
    actualTaughtHours: round2(actualTaughtMs / 3_600_000),
    overallAttendanceRatePercent: computeAttendanceRatePercent(
      totalPresent,
      totalLate,
      totalAbsent,
      totalExcused,
    ),
    pendingRescheduleRequestsCount,
    studentAttendanceRates,
  };
}
