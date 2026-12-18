import 'server-only';

import { prisma } from '@/lib/db/prisma';
import type { UserDTO } from '@/modules/accounts/contracts/auth-contract';
import type {
  CreateRescheduleRequestInput,
  LessonRescheduleRequestDTO,
  RescheduleRequestStatus,
  ResolveRescheduleRequestInput,
} from '../contracts/lesson-contract';
import { canLesson } from '../lib/authorization';
import { LessonDomainError } from '../lib/errors';
import { toLessonRescheduleRequestDTO } from '../mappers/lesson-dto-mapper';
import * as repo from '../repositories/lesson-repository';
import {
  CreateRescheduleRequestSchema,
  parseLessonOrThrow,
  ResolveRescheduleRequestSchema,
} from '../validators/lesson-validators';
import { requireStudentActor, requireTutorActor } from './actor-context';
import { detectScheduleConflicts } from './lesson-service';

export async function listTutorRescheduleRequests(
  status?: RescheduleRequestStatus | 'ALL',
  actorOverride?: UserDTO,
): Promise<LessonRescheduleRequestDTO[]> {
  const actor = actorOverride ?? (await requireTutorActor());
  if (!canLesson(actor, 'reschedule:list:tutor')) {
    throw new LessonDomainError('FORBIDDEN');
  }

  const rows = await repo.findRescheduleRequestsByTutor(actor.id, status);
  return rows.map(toLessonRescheduleRequestDTO);
}

export async function listLessonRescheduleRequests(
  lessonId: string,
  actorOverride?: UserDTO,
): Promise<LessonRescheduleRequestDTO[]> {
  const actor = actorOverride ?? (await requireTutorActor());
  const lesson = await repo.findLessonByIdFull(lessonId, actor.id);
  if (!lesson) {
    throw new LessonDomainError('LESSON_NOT_FOUND');
  }
  if (!canLesson(actor, 'lesson:read:tutor', { ownerTutorId: lesson.ownerTutorId })) {
    throw new LessonDomainError('FORBIDDEN');
  }

  const rows = await repo.findRescheduleRequestsByLesson(lessonId);
  return rows.map(toLessonRescheduleRequestDTO);
}

export async function createStudentRescheduleRequest(
  lessonId: string,
  input: CreateRescheduleRequestInput,
  actorOverride?: UserDTO,
): Promise<LessonRescheduleRequestDTO> {
  const actor = actorOverride ?? (await requireStudentActor());
  if (!canLesson(actor, 'lesson:list:student')) {
    throw new LessonDomainError('FORBIDDEN');
  }

  const validated = parseLessonOrThrow(CreateRescheduleRequestSchema, input);

  const lesson = await repo.findLessonByIdFull(lessonId);
  if (!lesson || lesson.class?.status === 'ARCHIVED') {
    throw new LessonDomainError('FORBIDDEN');
  }

  const enrollments = await repo.findActiveStudentEnrollmentsByUser(actor.id);
  const classEnrollment = enrollments.find((e) => e.classId === lesson.classId);

  if (
    !classEnrollment ||
    !canLesson(actor, 'reschedule:create:student', {
      ownerTutorId: lesson.ownerTutorId,
      hasActiveEnrollment: true,
      lessonStatus: lesson.status,
    })
  ) {
    throw new LessonDomainError('FORBIDDEN');
  }

  const created = await repo.createRescheduleRequestRecord({
    lessonId: lesson.id,
    classId: lesson.classId,
    ownerTutorId: lesson.ownerTutorId,
    requestedByUserId: actor.id,
    studentProfileId: classEnrollment.studentProfileId,
    proposedStartAt: new Date(validated.proposedStartAt),
    proposedEndAt: new Date(validated.proposedEndAt),
    reason: validated.reason,
  });

  return toLessonRescheduleRequestDTO(created);
}

export async function resolveTutorRescheduleRequest(
  requestId: string,
  input: ResolveRescheduleRequestInput,
  actorOverride?: UserDTO,
): Promise<LessonRescheduleRequestDTO> {
  const actor = actorOverride ?? (await requireTutorActor());
  const req = await repo.findRescheduleRequestById(requestId);
  if (!req || req.ownerTutorId !== actor.id) {
    throw new LessonDomainError('RESCHEDULE_REQUEST_NOT_FOUND');
  }

  if (
    !canLesson(actor, 'reschedule:resolve', {
      ownerTutorId: req.ownerTutorId,
    })
  ) {
    throw new LessonDomainError('FORBIDDEN');
  }

  if (req.status !== 'PENDING') {
    throw new LessonDomainError('RESCHEDULE_ALREADY_RESOLVED');
  }

  const validated = parseLessonOrThrow(ResolveRescheduleRequestSchema, input);
  const now = new Date();

  if (validated.action === 'REJECT') {
    const rejected = await prisma.$transaction(async (tx) => {
      const updated = await tx.lessonRescheduleRequest.update({
        where: { id: req.id },
        data: {
          status: 'REJECTED',
          tutorResponseNote: validated.tutorResponseNote ?? null,
          resolvedById: actor.id,
          resolvedAt: now,
        },
        include: {
          lesson: {
            select: { id: true, title: true, scheduledStartAt: true, scheduledEndAt: true },
          },
          class: { select: { id: true, name: true } },
          requestedBy: { select: { id: true, name: true, username: true } },
        },
      });

      await repo.createLessonAuditEvent(
        {
          actorUserId: actor.id,
          action: 'REJECT_RESCHEDULE_REQUEST',
          targetType: 'LESSON_RESCHEDULE_REQUEST',
          targetId: req.id,
          metadata: { lessonId: req.lessonId },
        },
        tx,
      );

      if (typeof (tx as any).outboxEvent?.create === 'function') {
        await repo.createOutboxEvent(
          {
            topic: 'LEAVE_OR_RESCHEDULE_RESOLVED',
            aggregateType: 'LESSON_RESCHEDULE_REQUEST',
            aggregateId: req.id,
            payload: {
              rescheduleRequestId: req.id,
              requestedByUserId: req.requestedByUserId,
              studentProfileId: req.studentProfileId ?? null,
              classId: req.classId,
              lessonId: req.lessonId,
              lessonTitle: req.lesson?.title ?? '',
              status: 'REJECTED',
              action: 'REJECT',
            },
          },
          tx,
        );
      }

      return updated;
    });

    return toLessonRescheduleRequestDTO(rejected);
  }

  const nextStart = validated.overrideStartAt
    ? new Date(validated.overrideStartAt)
    : req.proposedStartAt;
  const nextEnd = validated.overrideEndAt
    ? new Date(validated.overrideEndAt)
    : req.proposedEndAt;

  if (!validated.allowConflictOverride) {
    const targetStudents = (req.lesson?.class?.enrollments ?? []).map((e: any) => ({
      id: e.studentProfileId,
      fullName: e.studentProfile?.fullName ?? 'Student',
    }));
    const conflicts = await detectScheduleConflicts({
      ownerTutorId: actor.id,
      targetStudents,
      candidateWindows: [{ start: nextStart, end: nextEnd }],
      excludeLessonId:
        validated.action === 'APPROVE_RESCHEDULE' ? req.lessonId : undefined,
    });
    if (conflicts.length > 0) {
      throw new LessonDomainError('SCHEDULE_CONFLICT', undefined, conflicts);
    }
  }

  const resolved = await prisma.$transaction(async (tx) => {
    let createdMakeupLessonId: string | null = null;

    if (validated.action === 'APPROVE_RESCHEDULE') {
      await tx.lesson.update({
        where: {
          id: req.lessonId,
          ownerTutorId: actor.id,
        },
        data: {
          scheduledStartAt: nextStart,
          scheduledEndAt: nextEnd,
          status: 'SCHEDULED',
          statusReason: validated.tutorResponseNote ?? 'RESCHEDULE_APPROVED',
        },
      });
    } else if (validated.action === 'APPROVE_AS_MAKEUP' && req.lesson) {
      const makeup = await repo.createLessonRecord(
        {
          ownerTutorId: actor.id,
          classId: req.lesson.classId,
          occurrenceType: 'MAKEUP',
          makeupForLessonId: req.lessonId,
          title: `[Makeup] ${req.lesson.title}`,
          scheduledStartAt: nextStart,
          scheduledEndAt: nextEnd,
          timezone: req.lesson.timezone,
          deliveryMode: req.lesson.deliveryMode,
          locationText: req.lesson.locationText,
          meetingUrl: req.lesson.meetingUrl,
          objectives: req.lesson.objectives ?? [],
          plannedContent: req.lesson.plannedContent,
          lessonPlanId: req.lesson.lessonPlanId,
          attachedMaterialIds: req.lesson.attachedMaterialIds ?? [],
          linkedAssignmentIds: req.lesson.linkedAssignmentIds ?? [],
        },
        tx,
      );
      createdMakeupLessonId = makeup.id;
    }

    const updated = await tx.lessonRescheduleRequest.update({
      where: { id: req.id },
      data: {
        status: 'APPROVED',
        tutorResponseNote: validated.tutorResponseNote ?? null,
        resolvedById: actor.id,
        resolvedAt: now,
      },
      include: {
        lesson: {
          select: { id: true, title: true, scheduledStartAt: true, scheduledEndAt: true },
        },
        class: { select: { id: true, name: true } },
        requestedBy: { select: { id: true, name: true, username: true } },
      },
    });

    await repo.createLessonAuditEvent(
      {
        actorUserId: actor.id,
        action:
          validated.action === 'APPROVE_AS_MAKEUP'
            ? 'APPROVE_RESCHEDULE_AS_MAKEUP'
            : 'APPROVE_RESCHEDULE',
        targetType: 'LESSON_RESCHEDULE_REQUEST',
        targetId: req.id,
        metadata: {
          lessonId: req.lessonId,
          createdMakeupLessonId,
          newStartAt: nextStart.toISOString(),
          newEndAt: nextEnd.toISOString(),
        },
      },
      tx,
    );

    if (typeof (tx as any).outboxEvent?.create === 'function') {
      await repo.createOutboxEvent(
        {
          topic: 'LEAVE_OR_RESCHEDULE_RESOLVED',
          aggregateType: 'LESSON_RESCHEDULE_REQUEST',
          aggregateId: req.id,
          payload: {
            rescheduleRequestId: req.id,
            requestedByUserId: req.requestedByUserId,
            studentProfileId: req.studentProfileId ?? null,
            classId: req.classId,
            lessonId: req.lessonId,
            lessonTitle: req.lesson?.title ?? '',
            status: 'APPROVED',
            action: validated.action,
          },
        },
        tx,
      );

      await repo.createOutboxEvent(
        {
          topic: 'LESSON_RESCHEDULED_OR_CANCELLED',
          aggregateType: 'LESSON',
          aggregateId: createdMakeupLessonId ?? req.lessonId,
          payload: {
            lessonId: createdMakeupLessonId ?? req.lessonId,
            lessonTitle: req.lesson?.title ?? '',
            classId: req.classId,
            ownerTutorId: actor.id,
            status: 'SCHEDULED',
            scheduledStartAt: nextStart.toISOString(),
            reason: validated.tutorResponseNote ?? validated.action,
          },
        },
        tx,
      );
    }

    return updated;
  });

  return toLessonRescheduleRequestDTO(resolved);
}
