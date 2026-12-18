import 'server-only';

import { prisma } from '@/lib/db/prisma';
import type { UserDTO } from '@/modules/accounts/contracts/auth-contract';
import { verifyTutorOwnedClassAssignments } from '@/modules/assessments/public-api';
import {
  verifyTutorOwnedLessonPlan,
  verifyTutorOwnedMaterials,
} from '@/modules/materials/public-api';
import type {
  CalendarLessonsFilter,
  CreateLessonInput,
  CreateLessonSeriesInput,
  CreateTutorHolidayInput,
  LessonAttachedMaterialRefDTO,
  LessonLinkedAssignmentRefDTO,
  LessonSeriesDTO,
  ScheduleConflictDTO,
  StudentLessonItemDTO,
  TutorCalendarBundleDTO,
  TutorHolidayDTO,
  TutorLessonDetailDTO,
  UpdateLessonInput,
} from '../contracts/lesson-contract';
import { canLesson } from '../lib/authorization';
import { LessonDomainError, toSafeLessonDomainError } from '../lib/errors';
import {
  enumerateCalendarDates,
  isDateInHoliday,
  localDateTimeToUtcDate,
} from '../lib/timezone';
import {
  computeTutorTeachingStats,
  toIsoString,
  toLessonSeriesDTO,
  toStudentLessonItemDTO,
  toTutorHolidayDTO,
  toTutorLessonDetailDTO,
  toTutorLessonSummaryDTO,
} from '../mappers/lesson-dto-mapper';
import * as repo from '../repositories/lesson-repository';
import {
  assertSafeMeetingUrlOrNull,
  CreateLessonSchema,
  CreateLessonSeriesSchema,
  CreateTutorHolidaySchema,
  parseLessonOrThrow,
  UpdateLessonSchema,
} from '../validators/lesson-validators';
import { requireStudentActor, requireTutorActor } from './actor-context';

const MAX_SERIES_OCCURRENCES = 200;

export async function verifyLessonCrossModuleRefs(params: {
  tutorId: string;
  classId: string;
  lessonPlanId?: string | null;
  attachedMaterialIds?: string[];
  linkedAssignmentIds?: string[];
}): Promise<{
  lessonPlanTitle: string | null;
  attachedMaterials: LessonAttachedMaterialRefDTO[];
  linkedAssignments: LessonLinkedAssignmentRefDTO[];
}> {
  let lessonPlanTitle: string | null = null;
  let attachedMaterials: LessonAttachedMaterialRefDTO[] = [];
  let linkedAssignments: LessonLinkedAssignmentRefDTO[] = [];

  try {
    if (params.lessonPlanId) {
      const plan = await verifyTutorOwnedLessonPlan(params.tutorId, params.lessonPlanId);
      lessonPlanTitle = plan.title;
    }

    if (params.attachedMaterialIds && params.attachedMaterialIds.length > 0) {
      const mats = await verifyTutorOwnedMaterials(
        params.tutorId,
        params.attachedMaterialIds,
      );
      attachedMaterials = mats.map((m) => ({
        materialId: m.id,
        title: m.title,
        materialType: m.materialType,
        downloadUrl:
          m.attachmentId || m.fileName ? `/api/v1/materials/${m.id}/download` : null,
      }));
    }

    if (params.linkedAssignmentIds && params.linkedAssignmentIds.length > 0) {
      linkedAssignments = await verifyTutorOwnedClassAssignments(
        params.tutorId,
        params.classId,
        params.linkedAssignmentIds,
      );
    }
  } catch (error) {
    throw toSafeLessonDomainError(error);
  }

  return {
    lessonPlanTitle,
    attachedMaterials,
    linkedAssignments,
  };
}

export async function hydrateLessonExternalRefs(lesson: any): Promise<{
  lessonPlanTitle: string | null;
  attachedMaterials: LessonAttachedMaterialRefDTO[];
  linkedAssignments: LessonLinkedAssignmentRefDTO[];
}> {
  let lessonPlanTitle: string | null = null;
  let attachedMaterials: LessonAttachedMaterialRefDTO[] = [];
  let linkedAssignments: LessonLinkedAssignmentRefDTO[] = [];

  if (lesson.lessonPlanId) {
    try {
      const plan = await verifyTutorOwnedLessonPlan(
        lesson.ownerTutorId,
        lesson.lessonPlanId,
      );
      lessonPlanTitle = plan.title;
    } catch {
      lessonPlanTitle = null;
    }
  }

  if (Array.isArray(lesson.attachedMaterialIds) && lesson.attachedMaterialIds.length > 0) {
    try {
      const mats = await verifyTutorOwnedMaterials(
        lesson.ownerTutorId,
        lesson.attachedMaterialIds,
      );
      attachedMaterials = mats.map((m) => ({
        materialId: m.id,
        title: m.title,
        materialType: m.materialType,
        downloadUrl:
          m.attachmentId || m.fileName ? `/api/v1/materials/${m.id}/download` : null,
      }));
    } catch {
      attachedMaterials = [];
    }
  }

  if (Array.isArray(lesson.linkedAssignmentIds) && lesson.linkedAssignmentIds.length > 0) {
    try {
      linkedAssignments = await verifyTutorOwnedClassAssignments(
        lesson.ownerTutorId,
        lesson.classId,
        lesson.linkedAssignmentIds,
      );
    } catch {
      linkedAssignments = [];
    }
  }

  return {
    lessonPlanTitle,
    attachedMaterials,
    linkedAssignments,
  };
}

export async function ensureMaterialClassShares(
  params: {
    ownerTutorId: string;
    classId: string;
    materialIds: string[];
  },
  tx: repo.TxClient,
) {
  if (params.materialIds.length === 0) return;
  const anyTx = tx as any;
  if (!anyTx.materialShare?.findFirst || !anyTx.materialShare?.create) {
    return;
  }

  for (const materialId of Array.from(new Set(params.materialIds))) {
    const existing = await anyTx.materialShare.findFirst({
      where: {
        materialId,
        targetType: 'CLASS',
        targetClassId: params.classId,
        revokedAt: null,
      },
    });
    if (!existing) {
      await anyTx.materialShare.create({
        data: {
          materialId,
          ownerTutorId: params.ownerTutorId,
          targetType: 'CLASS',
          targetClassId: params.classId,
          targetStudentProfileId: null,
          createdById: params.ownerTutorId,
        },
      });
    }
  }
}

// ============================================================================
// CONFLICT DETECTION ENGINE (05-006)
// ============================================================================

export async function detectScheduleConflicts(params: {
  ownerTutorId: string;
  targetStudents: Array<{ id: string; fullName: string }>;
  candidateWindows: Array<{ start: Date; end: Date }>;
  excludeLessonId?: string;
}): Promise<ScheduleConflictDTO[]> {
  if (params.candidateWindows.length === 0) return [];

  let minStart = params.candidateWindows[0]!.start;
  let maxEnd = params.candidateWindows[0]!.end;
  for (const w of params.candidateWindows) {
    if (w.start < minStart) minStart = w.start;
    if (w.end > maxEnd) maxEnd = w.end;
  }

  const targetStudentIds = params.targetStudents.map((s) => s.id);
  const targetStudentSet = new Set(targetStudentIds);

  const existingLessons = await repo.findLessonsForConflictCheck({
    ownerTutorId: params.ownerTutorId,
    studentProfileIds: targetStudentIds,
    windowStart: minStart,
    windowEnd: maxEnd,
    excludeLessonId: params.excludeLessonId,
  });

  const conflicts: ScheduleConflictDTO[] = [];
  const seenLessonIds = new Set<string>();

  for (const existing of existingLessons) {
    if (seenLessonIds.has(existing.id)) continue;

    const existingStartMs = new Date(existing.scheduledStartAt).getTime();
    const existingEndMs = new Date(existing.scheduledEndAt).getTime();

    const overlapsCandidate = params.candidateWindows.some(
      (w) => existingStartMs < w.end.getTime() && existingEndMs > w.start.getTime(),
    );
    if (!overlapsCandidate) continue;

    const overlappingStudents = (existing.class?.enrollments ?? [])
      .filter((enr: any) => targetStudentSet.has(enr.studentProfileId))
      .map((enr: any) => enr.studentProfile?.fullName ?? 'Student')
      .filter(Boolean);

    const isTutorOverlap = existing.ownerTutorId === params.ownerTutorId;
    if (!isTutorOverlap && overlappingStudents.length === 0) {
      continue;
    }

    seenLessonIds.add(existing.id);
    conflicts.push({
      conflictType: isTutorOverlap ? 'TUTOR_OVERLAP' : 'STUDENT_OVERLAP',
      conflictingLessonId: existing.id,
      classId: existing.classId,
      className: existing.class?.name ?? '',
      lessonTitle: existing.title,
      scheduledStartAt: toIsoString(existing.scheduledStartAt),
      scheduledEndAt: toIsoString(existing.scheduledEndAt),
      overlappingStudentNames: Array.from(new Set(overlappingStudents)),
    });
  }

  return conflicts;
}

// ============================================================================
// HOLIDAY SERVICES (05-008)
// ============================================================================

export async function listTutorHolidays(
  actorOverride?: UserDTO,
): Promise<TutorHolidayDTO[]> {
  const actor = actorOverride ?? (await requireTutorActor());
  if (!canLesson(actor, 'holiday:list')) {
    throw new LessonDomainError('FORBIDDEN');
  }

  const rows = await repo.findHolidaysByTutor(actor.id);
  return rows.map(toTutorHolidayDTO);
}

export async function createTutorHoliday(
  input: CreateTutorHolidayInput,
  actorOverride?: UserDTO,
): Promise<TutorHolidayDTO> {
  const actor = actorOverride ?? (await requireTutorActor());
  if (!canLesson(actor, 'holiday:create')) {
    throw new LessonDomainError('FORBIDDEN');
  }

  const validated = parseLessonOrThrow(CreateTutorHolidaySchema, input);
  const created = await repo.createTutorHolidayRecord({
    ownerTutorId: actor.id,
    title: validated.title,
    startDate: validated.startDate,
    endDate: validated.endDate,
    isRecurringYearly: validated.isRecurringYearly,
    notes: validated.notes ?? null,
  });

  return toTutorHolidayDTO(created);
}

export async function deleteTutorHoliday(
  holidayId: string,
  actorOverride?: UserDTO,
): Promise<{ id: string }> {
  const actor = actorOverride ?? (await requireTutorActor());
  const existing = await repo.findHolidayById(holidayId, actor.id);
  if (!existing) {
    throw new LessonDomainError('HOLIDAY_NOT_FOUND');
  }

  if (!canLesson(actor, 'holiday:delete', { ownerTutorId: existing.ownerTutorId })) {
    throw new LessonDomainError('FORBIDDEN');
  }

  await repo.deleteTutorHolidayRecord(holidayId, actor.id);
  return { id: holidayId };
}

// ============================================================================
// RECURRING LESSON SERIES SERVICES (05-002, 05-008)
// ============================================================================

export async function listTutorLessonSeries(
  classId?: string,
  actorOverride?: UserDTO,
): Promise<LessonSeriesDTO[]> {
  const actor = actorOverride ?? (await requireTutorActor());
  if (!canLesson(actor, 'series:list')) {
    throw new LessonDomainError('FORBIDDEN');
  }

  const rows = await repo.findLessonSeriesByTutor(actor.id, classId);
  return rows.map(toLessonSeriesDTO);
}

export async function createLessonSeries(
  input: CreateLessonSeriesInput,
  actorOverride?: UserDTO,
): Promise<{ series: LessonSeriesDTO; lessonsCreated: number }> {
  const actor = actorOverride ?? (await requireTutorActor());
  if (!canLesson(actor, 'series:create')) {
    throw new LessonDomainError('FORBIDDEN');
  }

  assertSafeMeetingUrlOrNull(input?.meetingUrl);
  const validated = parseLessonOrThrow(CreateLessonSeriesSchema, input);
  const safeMeetingUrl = assertSafeMeetingUrlOrNull(validated.meetingUrl) ?? null;

  const ownedClass = await repo.findTutorClassWithEnrollments(validated.classId, actor.id);
  if (!ownedClass) {
    throw new LessonDomainError('CLASS_NOT_FOUND');
  }
  if (ownedClass.status === 'ARCHIVED') {
    throw new LessonDomainError('CLASS_ARCHIVED');
  }

  const holidays = await repo.findHolidaysByTutor(actor.id);
  const daySet = new Set(validated.daysOfWeek);
  const allDates = enumerateCalendarDates(
    validated.seriesStartDate,
    validated.seriesEndDate,
  );

  const windowsToCreate: Array<{ dateStr: string; start: Date; end: Date }> = [];
  let skippedHolidayCount = 0;

  for (const { dateStr, dayOfWeek } of allDates) {
    if (!daySet.has(dayOfWeek)) continue;

    if (isDateInHoliday(dateStr, holidays)) {
      skippedHolidayCount += 1;
      continue;
    }

    const start = localDateTimeToUtcDate(
      dateStr,
      validated.startTimeLocal,
      validated.timezone,
    );
    const end = new Date(start.getTime() + validated.durationMinutes * 60_000);
    windowsToCreate.push({ dateStr, start, end });
  }

  if (windowsToCreate.length > MAX_SERIES_OCCURRENCES) {
    throw new LessonDomainError('VALIDATION_ERROR', {
      seriesEndDate: 'MAX_200_OCCURRENCES_EXCEEDED',
    });
  }

  const targetStudents = ownedClass.enrollments.map((e) => ({
    id: e.studentProfileId,
    fullName: e.studentProfile?.fullName ?? 'Student',
  }));

  if (!validated.allowConflictOverride && windowsToCreate.length > 0) {
    const conflicts = await detectScheduleConflicts({
      ownerTutorId: actor.id,
      targetStudents,
      candidateWindows: windowsToCreate.map((w) => ({ start: w.start, end: w.end })),
    });
    if (conflicts.length > 0) {
      throw new LessonDomainError('SCHEDULE_CONFLICT', undefined, conflicts);
    }
  }

  const createdSeries = await prisma.$transaction(async (tx) => {
    const series = await repo.createLessonSeriesRecord(
      {
        ownerTutorId: actor.id,
        classId: ownedClass.id,
        title: validated.title,
        daysOfWeek: Array.from(daySet).sort((a, b) => a - b),
        startTimeLocal: validated.startTimeLocal,
        durationMinutes: validated.durationMinutes,
        timezone: validated.timezone,
        seriesStartDate: validated.seriesStartDate,
        seriesEndDate: validated.seriesEndDate,
        deliveryMode: validated.deliveryMode,
        locationText: validated.locationText ?? null,
        meetingUrl: safeMeetingUrl,
        objectives: validated.objectives,
        generatedCount: windowsToCreate.length,
        skippedHolidayCount,
      },
      tx,
    );

    for (const w of windowsToCreate) {
      await repo.createLessonRecord(
        {
          ownerTutorId: actor.id,
          classId: ownedClass.id,
          seriesId: series.id,
          occurrenceType: 'RECURRING',
          title: validated.title,
          scheduledStartAt: w.start,
          scheduledEndAt: w.end,
          timezone: validated.timezone,
          deliveryMode: validated.deliveryMode,
          locationText: validated.locationText ?? null,
          meetingUrl: safeMeetingUrl,
          objectives: validated.objectives,
        },
        tx,
      );
    }

    await repo.createLessonAuditEvent(
      {
        actorUserId: actor.id,
        action: 'CREATE_LESSON_SERIES',
        targetType: 'LESSON_SERIES',
        targetId: series.id,
        metadata: {
          classId: ownedClass.id,
          generatedCount: windowsToCreate.length,
          skippedHolidayCount,
        },
      },
      tx,
    );

    return series;
  });

  return {
    series: toLessonSeriesDTO(createdSeries),
    lessonsCreated: windowsToCreate.length,
  };
}

export async function deactivateLessonSeries(
  seriesId: string,
  actorOverride?: UserDTO,
): Promise<{ id: string }> {
  const actor = actorOverride ?? (await requireTutorActor());
  const existing = await repo.findLessonSeriesById(seriesId, actor.id);
  if (!existing) {
    throw new LessonDomainError('SERIES_NOT_FOUND');
  }

  if (!canLesson(actor, 'series:deactivate', { ownerTutorId: existing.ownerTutorId })) {
    throw new LessonDomainError('FORBIDDEN');
  }

  await repo.deactivateLessonSeriesAndCancelFutureLessons(seriesId, actor.id);
  return { id: seriesId };
}

// ============================================================================
// SINGLE / MAKEUP LESSON SERVICES & CALENDAR BUNDLE (05-001, 05-003, 05-004, 05-007, 05-030)
// ============================================================================

export async function getTutorCalendarBundle(
  filters?: CalendarLessonsFilter,
  actorOverride?: UserDTO,
): Promise<TutorCalendarBundleDTO> {
  const actor = actorOverride ?? (await requireTutorActor());
  if (!canLesson(actor, 'lesson:list:tutor')) {
    throw new LessonDomainError('FORBIDDEN');
  }

  const [lessons, holidays] = await Promise.all([
    repo.findLessonsByTutor(actor.id, filters),
    repo.findHolidaysByTutor(actor.id),
  ]);

  return {
    lessons: lessons.map(toTutorLessonSummaryDTO),
    holidays: holidays.map(toTutorHolidayDTO),
    stats: computeTutorTeachingStats(lessons, filters?.rangeStart, filters?.rangeEnd),
  };
}

export async function getTutorLessonDetail(
  lessonId: string,
  actorOverride?: UserDTO,
): Promise<TutorLessonDetailDTO | null> {
  const actor = actorOverride ?? (await requireTutorActor());
  const lesson = await repo.findLessonByIdFull(lessonId, actor.id);
  if (!lesson) {
    return null;
  }

  if (!canLesson(actor, 'lesson:read:tutor', { ownerTutorId: lesson.ownerTutorId })) {
    throw new LessonDomainError('FORBIDDEN');
  }

  const refs = await hydrateLessonExternalRefs(lesson);
  return toTutorLessonDetailDTO({
    lesson,
    ...refs,
  });
}

export async function createTutorLesson(
  input: CreateLessonInput,
  actorOverride?: UserDTO,
): Promise<TutorLessonDetailDTO> {
  const actor = actorOverride ?? (await requireTutorActor());
  if (!canLesson(actor, 'lesson:create')) {
    throw new LessonDomainError('FORBIDDEN');
  }

  assertSafeMeetingUrlOrNull(input?.meetingUrl);
  const validated = parseLessonOrThrow(CreateLessonSchema, input);
  const safeMeetingUrl = assertSafeMeetingUrlOrNull(validated.meetingUrl) ?? null;

  const ownedClass = await repo.findTutorClassWithEnrollments(validated.classId, actor.id);
  if (!ownedClass) {
    throw new LessonDomainError('CLASS_NOT_FOUND');
  }
  if (ownedClass.status === 'ARCHIVED') {
    throw new LessonDomainError('CLASS_ARCHIVED');
  }

  if (validated.makeupForLessonId) {
    const originalLesson = await repo.findLessonByIdFull(
      validated.makeupForLessonId,
      actor.id,
    );
    if (!originalLesson) {
      throw new LessonDomainError('LESSON_NOT_FOUND', {
        makeupForLessonId: 'MAKEUP_ORIGIN_LESSON_NOT_FOUND',
      });
    }
    if (originalLesson.classId !== ownedClass.id) {
      throw new LessonDomainError('VALIDATION_ERROR', {
        makeupForLessonId: 'MAKEUP_CLASS_MISMATCH',
      });
    }
  }

  const refs = await verifyLessonCrossModuleRefs({
    tutorId: actor.id,
    classId: ownedClass.id,
    lessonPlanId: validated.lessonPlanId ?? null,
    attachedMaterialIds: validated.attachedMaterialIds,
    linkedAssignmentIds: validated.linkedAssignmentIds,
  });

  const start = new Date(validated.scheduledStartAt);
  const end = new Date(validated.scheduledEndAt);

  if (!validated.allowConflictOverride) {
    const targetStudents = ownedClass.enrollments.map((e) => ({
      id: e.studentProfileId,
      fullName: e.studentProfile?.fullName ?? 'Student',
    }));
    const conflicts = await detectScheduleConflicts({
      ownerTutorId: actor.id,
      targetStudents,
      candidateWindows: [{ start, end }],
    });
    if (conflicts.length > 0) {
      throw new LessonDomainError('SCHEDULE_CONFLICT', undefined, conflicts);
    }
  }

  const created = await prisma.$transaction(async (tx) => {
    const lesson = await repo.createLessonRecord(
      {
        ownerTutorId: actor.id,
        classId: ownedClass.id,
        occurrenceType: validated.makeupForLessonId ? 'MAKEUP' : validated.occurrenceType,
        makeupForLessonId: validated.makeupForLessonId ?? null,
        title: validated.title,
        scheduledStartAt: start,
        scheduledEndAt: end,
        timezone: validated.timezone,
        deliveryMode: validated.deliveryMode,
        locationText: validated.locationText ?? null,
        meetingUrl: safeMeetingUrl,
        objectives: validated.objectives,
        plannedContent: validated.plannedContent ?? null,
        lessonPlanId: validated.lessonPlanId ?? null,
        attachedMaterialIds: refs.attachedMaterials.map((m) => m.materialId),
        linkedAssignmentIds: refs.linkedAssignments.map((a) => a.assignmentId),
        privateNoteContent: validated.privateNote ?? null,
      },
      tx,
    );

    await ensureMaterialClassShares(
      {
        ownerTutorId: actor.id,
        classId: ownedClass.id,
        materialIds: refs.attachedMaterials.map((m) => m.materialId),
      },
      tx,
    );

    return lesson;
  });

  return toTutorLessonDetailDTO({
    lesson: created,
    ...refs,
  });
}

export async function updateTutorLesson(
  lessonId: string,
  input: UpdateLessonInput,
  actorOverride?: UserDTO,
): Promise<TutorLessonDetailDTO> {
  const actor = actorOverride ?? (await requireTutorActor());
  const existing = await repo.findLessonByIdFull(lessonId, actor.id);
  if (!existing) {
    throw new LessonDomainError('LESSON_NOT_FOUND');
  }

  if (!canLesson(actor, 'lesson:update', { ownerTutorId: existing.ownerTutorId })) {
    throw new LessonDomainError('FORBIDDEN');
  }

  assertSafeMeetingUrlOrNull(input?.meetingUrl);
  const validated = parseLessonOrThrow(UpdateLessonSchema, input);
  const safeMeetingUrl = assertSafeMeetingUrlOrNull(validated.meetingUrl);

  const nextStart = validated.scheduledStartAt
    ? new Date(validated.scheduledStartAt)
    : existing.scheduledStartAt;
  const nextEnd = validated.scheduledEndAt
    ? new Date(validated.scheduledEndAt)
    : existing.scheduledEndAt;

  if (nextEnd <= nextStart) {
    throw new LessonDomainError('VALIDATION_ERROR', {
      scheduledEndAt: 'SCHEDULED_END_MUST_FOLLOW_START',
    });
  }

  const nextActualStart =
    validated.actualStartedAt !== undefined
      ? validated.actualStartedAt
        ? new Date(validated.actualStartedAt)
        : null
      : existing.actualStartedAt;
  const nextActualEnd =
    validated.actualEndedAt !== undefined
      ? validated.actualEndedAt
        ? new Date(validated.actualEndedAt)
        : null
      : existing.actualEndedAt;

  if (nextActualEnd && (!nextActualStart || nextActualEnd < nextActualStart)) {
    throw new LessonDomainError('VALIDATION_ERROR', {
      actualEndedAt: 'ACTUAL_END_MUST_FOLLOW_ACTUAL_START',
    });
  }

  const nextStatus = validated.status ?? existing.status;
  const windowChanged =
    nextStart.getTime() !== existing.scheduledStartAt.getTime() ||
    nextEnd.getTime() !== existing.scheduledEndAt.getTime() ||
    (nextStatus === 'SCHEDULED' && existing.status !== 'SCHEDULED');

  if (
    windowChanged &&
    (nextStatus === 'SCHEDULED' || nextStatus === 'COMPLETED') &&
    !validated.allowConflictOverride
  ) {
    const targetStudents = (existing.class?.enrollments ?? []).map((e: any) => ({
      id: e.studentProfileId,
      fullName: e.studentProfile?.fullName ?? 'Student',
    }));
    const conflicts = await detectScheduleConflicts({
      ownerTutorId: actor.id,
      targetStudents,
      candidateWindows: [{ start: nextStart, end: nextEnd }],
      excludeLessonId: existing.id,
    });
    if (conflicts.length > 0) {
      throw new LessonDomainError('SCHEDULE_CONFLICT', undefined, conflicts);
    }
  }

  await verifyLessonCrossModuleRefs({
    tutorId: actor.id,
    classId: existing.classId,
    lessonPlanId: validated.lessonPlanId ?? undefined,
    attachedMaterialIds: validated.attachedMaterialIds,
    linkedAssignmentIds: validated.linkedAssignmentIds,
  });

  const updated = await repo.updateLessonAndPrivateNote(existing.id, actor.id, {
    ...(validated.title !== undefined ? { title: validated.title } : {}),
    ...(validated.scheduledStartAt !== undefined ? { scheduledStartAt: nextStart } : {}),
    ...(validated.scheduledEndAt !== undefined ? { scheduledEndAt: nextEnd } : {}),
    ...(validated.actualStartedAt !== undefined ? { actualStartedAt: nextActualStart } : {}),
    ...(validated.actualEndedAt !== undefined ? { actualEndedAt: nextActualEnd } : {}),
    ...(validated.status !== undefined ? { status: validated.status } : {}),
    ...(validated.statusReason !== undefined ? { statusReason: validated.statusReason } : {}),
    ...(validated.deliveryMode !== undefined ? { deliveryMode: validated.deliveryMode } : {}),
    ...(validated.locationText !== undefined ? { locationText: validated.locationText } : {}),
    ...(safeMeetingUrl !== undefined ? { meetingUrl: safeMeetingUrl } : {}),
    ...(validated.objectives !== undefined ? { objectives: validated.objectives } : {}),
    ...(validated.plannedContent !== undefined ? { plannedContent: validated.plannedContent } : {}),
    ...(validated.taughtSummary !== undefined ? { taughtSummary: validated.taughtSummary } : {}),
    ...(validated.topicsToReview !== undefined ? { topicsToReview: validated.topicsToReview } : {}),
    ...(validated.lessonPlanId !== undefined ? { lessonPlanId: validated.lessonPlanId } : {}),
    ...(validated.attachedMaterialIds !== undefined
      ? { attachedMaterialIds: Array.from(new Set(validated.attachedMaterialIds)) }
      : {}),
    ...(validated.linkedAssignmentIds !== undefined
      ? { linkedAssignmentIds: Array.from(new Set(validated.linkedAssignmentIds)) }
      : {}),
    ...(validated.privateNote !== undefined ? { privateNote: validated.privateNote } : {}),
    ...(validated.privateFollowUp !== undefined
      ? { privateFollowUp: validated.privateFollowUp }
      : {}),
  });

  if (!updated) {
    throw new LessonDomainError('INTERNAL_ERROR');
  }

  const cancelledOrPostponed =
    (nextStatus === 'CANCELLED' || nextStatus === 'POSTPONED') &&
    nextStatus !== existing.status;
  const scheduleMoved =
    nextStart.getTime() !== existing.scheduledStartAt.getTime() ||
    nextEnd.getTime() !== existing.scheduledEndAt.getTime();

  if (
    (cancelledOrPostponed || scheduleMoved) &&
    typeof (prisma as any).outboxEvent?.create === 'function'
  ) {
    await repo.createOutboxEvent({
      topic: 'LESSON_RESCHEDULED_OR_CANCELLED',
      aggregateType: 'LESSON',
      aggregateId: updated.id,
      payload: {
        lessonId: updated.id,
        lessonTitle: updated.title,
        classId: updated.classId,
        className: existing.class?.name ?? '',
        ownerTutorId: actor.id,
        status: updated.status,
        scheduledStartAt: updated.scheduledStartAt.toISOString(),
        reason: updated.statusReason ?? null,
      },
    });
  }

  if (validated.attachedMaterialIds && validated.attachedMaterialIds.length > 0) {
    await ensureMaterialClassShares(
      {
        ownerTutorId: actor.id,
        classId: existing.classId,
        materialIds: validated.attachedMaterialIds,
      },
      prisma,
    );
  }

  const refs = await hydrateLessonExternalRefs(updated);
  return toTutorLessonDetailDTO({
    lesson: updated,
    ...refs,
  });
}

// ============================================================================
// STUDENT LESSON QUERIES (REDACTED, 05-017 & 05-029 PARENT BLOCKED)
// ============================================================================

export async function listStudentLessons(
  filters?: CalendarLessonsFilter,
  actorOverride?: UserDTO,
): Promise<StudentLessonItemDTO[]> {
  const actor = actorOverride ?? (await requireStudentActor());
  if (!canLesson(actor, 'lesson:list:student')) {
    throw new LessonDomainError('FORBIDDEN');
  }

  const enrollments = await repo.findActiveStudentEnrollmentsByUser(actor.id);
  if (enrollments.length === 0) {
    return [];
  }

  const enrollmentByClassId = new Map(enrollments.map((e) => [e.classId, e]));
  const scopedClassIds = filters?.classId
    ? enrollmentByClassId.has(filters.classId)
      ? [filters.classId]
      : []
    : Array.from(enrollmentByClassId.keys());

  if (scopedClassIds.length === 0) {
    return [];
  }

  const lessons = await repo.findLessonsForStudentClasses(scopedClassIds, filters);
  const items: StudentLessonItemDTO[] = [];

  for (const lesson of lessons) {
    const enrollment = enrollmentByClassId.get(lesson.classId);
    if (!enrollment) continue;

    const refs = await hydrateLessonExternalRefs(lesson);
    items.push(
      toStudentLessonItemDTO({
        lesson,
        studentUserId: actor.id,
        enrollmentId: enrollment.id,
        attachedMaterials: refs.attachedMaterials,
        linkedAssignments: refs.linkedAssignments,
      }),
    );
  }

  return items;
}

export async function getStudentLessonDetail(
  lessonId: string,
  actorOverride?: UserDTO,
): Promise<StudentLessonItemDTO | null> {
  const actor = actorOverride ?? (await requireStudentActor());
  if (!canLesson(actor, 'lesson:list:student')) {
    throw new LessonDomainError('FORBIDDEN');
  }

  const lesson = await repo.findLessonByIdFull(lessonId);
  if (!lesson || lesson.class?.status === 'ARCHIVED') {
    throw new LessonDomainError('FORBIDDEN');
  }

  const enrollments = await repo.findActiveStudentEnrollmentsByUser(actor.id);
  const classEnrollment = enrollments.find((e) => e.classId === lesson.classId);

  if (
    !classEnrollment ||
    !canLesson(actor, 'lesson:read:student', {
      ownerTutorId: lesson.ownerTutorId,
      hasActiveEnrollment: true,
    })
  ) {
    throw new LessonDomainError('FORBIDDEN');
  }

  const refs = await hydrateLessonExternalRefs(lesson);
  return toStudentLessonItemDTO({
    lesson,
    studentUserId: actor.id,
    enrollmentId: classEnrollment.id,
    attachedMaterials: refs.attachedMaterials,
    linkedAssignments: refs.linkedAssignments,
  });
}
