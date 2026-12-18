import 'server-only';

import { prisma } from '@/lib/db/prisma';
import type { UserDTO } from '@/modules/accounts/contracts/auth-contract';
import type {
  RecordLessonAttendanceInput,
  TutorLessonDetailDTO,
} from '../contracts/lesson-contract';
import { canLesson } from '../lib/authorization';
import { LessonDomainError } from '../lib/errors';
import { toTutorLessonDetailDTO } from '../mappers/lesson-dto-mapper';
import * as repo from '../repositories/lesson-repository';
import {
  parseLessonOrThrow,
  RecordLessonAttendanceSchema,
} from '../validators/lesson-validators';
import { requireTutorActor } from './actor-context';
import { hydrateLessonExternalRefs } from './lesson-service';

export async function recordLessonAttendance(
  lessonId: string,
  input: RecordLessonAttendanceInput,
  actorOverride?: UserDTO,
): Promise<TutorLessonDetailDTO> {
  const actor = actorOverride ?? (await requireTutorActor());
  const existing = await repo.findLessonByIdFull(lessonId, actor.id);
  if (!existing) {
    throw new LessonDomainError('LESSON_NOT_FOUND');
  }

  if (
    !canLesson(actor, 'lesson:record_attendance', {
      ownerTutorId: existing.ownerTutorId,
    })
  ) {
    throw new LessonDomainError('FORBIDDEN');
  }

  const validated = parseLessonOrThrow(RecordLessonAttendanceSchema, input);

  const activeEnrollmentById = new Map<string, any>();
  for (const enr of existing.class?.enrollments ?? []) {
    activeEnrollmentById.set(enr.id, enr);
  }

  // Deduplicate by enrollmentId (last entry wins if submitted repeatedly) and verify class membership
  const itemsByEnrollmentId = new Map<string, (typeof validated.items)[number]>();
  for (const item of validated.items) {
    if (!activeEnrollmentById.has(item.enrollmentId)) {
      throw new LessonDomainError('ENROLLMENT_INACTIVE', {
        items: `ENROLLMENT_NOT_ACTIVE_${item.enrollmentId}`,
      });
    }
    itemsByEnrollmentId.set(item.enrollmentId, item);
  }

  const existingAttByEnrollment = new Map<string, any>();
  for (const att of existing.attendances ?? []) {
    existingAttByEnrollment.set(att.enrollmentId, att);
  }

  const existingFbByEnrollment = new Map<string, any>();
  for (const fb of existing.parentFeedbacks ?? []) {
    existingFbByEnrollment.set(fb.enrollmentId, fb);
  }

  const now = new Date();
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

  await prisma.$transaction(async (tx) => {
    const shouldUpdateLesson =
      validated.taughtSummary !== undefined ||
      validated.topicsToReview !== undefined ||
      validated.actualStartedAt !== undefined ||
      validated.actualEndedAt !== undefined ||
      validated.markLessonCompleted;

    if (shouldUpdateLesson) {
      await tx.lesson.update({
        where: {
          id: existing.id,
          ownerTutorId: actor.id,
        },
        data: {
          ...(validated.taughtSummary !== undefined
            ? { taughtSummary: validated.taughtSummary }
            : {}),
          ...(validated.topicsToReview !== undefined
            ? { topicsToReview: validated.topicsToReview }
            : {}),
          ...(validated.actualStartedAt !== undefined
            ? { actualStartedAt: nextActualStart }
            : {}),
          ...(validated.actualEndedAt !== undefined
            ? { actualEndedAt: nextActualEnd }
            : {}),
          ...(validated.markLessonCompleted ? { status: 'COMPLETED' } : {}),
        },
      });
    }

    for (const [enrollmentId, item] of Array.from(itemsByEnrollmentId.entries())) {
      const enrollment = activeEnrollmentById.get(enrollmentId)!;
      const studentProfileId: string = enrollment.studentProfileId;
      const studentName: string = enrollment.studentProfile?.fullName ?? 'Student';
      const prevAtt = existingAttByEnrollment.get(enrollmentId) ?? null;

      const normalizedReason = item.reason?.trim() ? item.reason.trim() : null;
      const normalizedLateMinutes =
        item.status === 'LATE' ? item.lateMinutes ?? null : null;

      const transitioningToAbsent =
        item.status === 'ABSENT' && (!prevAtt || prevAtt.status !== 'ABSENT');
      const needsAbsenceAlert =
        transitioningToAbsent && !prevAtt?.absenceAlertQueuedAt;

      const nextAbsenceAlertQueuedAt =
        item.status !== 'ABSENT'
          ? null
          : needsAbsenceAlert
            ? now
            : prevAtt?.absenceAlertQueuedAt ?? null;

      const upsertedAtt = await tx.attendance.upsert({
        where: {
          lessonId_enrollmentId: {
            lessonId: existing.id,
            enrollmentId,
          },
        },
        create: {
          lessonId: existing.id,
          enrollmentId,
          studentProfileId,
          status: item.status,
          lateMinutes: normalizedLateMinutes,
          reason: normalizedReason,
          absenceAlertQueuedAt: nextAbsenceAlertQueuedAt,
          recordedByUserId: actor.id,
        },
        update: {
          status: item.status,
          lateMinutes: normalizedLateMinutes,
          reason: normalizedReason,
          absenceAlertQueuedAt: nextAbsenceAlertQueuedAt,
          recordedByUserId: actor.id,
        },
      });

      const statusOrReasonChanged =
        !prevAtt ||
        prevAtt.status !== item.status ||
        (prevAtt.reason ?? null) !== normalizedReason;

      if (statusOrReasonChanged) {
        await tx.attendanceHistory.create({
          data: {
            attendanceId: upsertedAtt.id,
            lessonId: existing.id,
            enrollmentId,
            previousStatus: prevAtt?.status ?? null,
            newStatus: item.status,
            previousReason: prevAtt?.reason ?? null,
            newReason: normalizedReason,
            changedByUserId: actor.id,
          },
        });
      }

      if (needsAbsenceAlert) {
        await repo.createOutboxEvent(
          {
            topic: 'LESSON_STUDENT_ABSENT',
            aggregateType: 'ATTENDANCE',
            aggregateId: upsertedAtt.id,
            payload: {
              lessonId: existing.id,
              lessonTitle: existing.title,
              classId: existing.classId,
              className: existing.class?.name ?? '',
              ownerTutorId: actor.id,
              enrollmentId,
              studentProfileId,
              studentName,
              reason: normalizedReason,
              scheduledStartAt: existing.scheduledStartAt.toISOString(),
            },
          },
          tx,
        );

        await repo.createLessonAuditEvent(
          {
            actorUserId: actor.id,
            action: 'STUDENT_MARKED_ABSENT',
            targetType: 'ATTENDANCE',
            targetId: upsertedAtt.id,
            metadata: {
              lessonId: existing.id,
              enrollmentId,
              studentProfileId,
              reason: normalizedReason,
            },
          },
          tx,
        );
      }

      const prevFb = existingFbByEnrollment.get(enrollmentId) ?? null;
      const hasAnyFeedbackInput =
        item.comprehensionRating !== undefined ||
        item.comprehensionNotes !== undefined ||
        item.participationRating !== undefined ||
        item.attitudeNotes !== undefined ||
        item.individualTopicsToReview !== undefined ||
        item.parentSummaryNote !== undefined ||
        item.publishFeedback !== undefined;

      if (hasAnyFeedbackInput) {
        const nextIsPublished =
          item.publishFeedback !== undefined
            ? item.publishFeedback
            : prevFb?.isPublished ?? false;

        await tx.parentLessonFeedback.upsert({
          where: {
            lessonId_enrollmentId: {
              lessonId: existing.id,
              enrollmentId,
            },
          },
          create: {
            lessonId: existing.id,
            enrollmentId,
            studentProfileId,
            comprehensionRating: item.comprehensionRating ?? null,
            comprehensionNotes: item.comprehensionNotes ?? null,
            participationRating: item.participationRating ?? null,
            attitudeNotes: item.attitudeNotes ?? null,
            individualTopicsToReview: item.individualTopicsToReview ?? [],
            parentSummaryNote: item.parentSummaryNote ?? null,
            isPublished: nextIsPublished,
            publishedAt: nextIsPublished ? now : null,
          },
          update: {
            ...(item.comprehensionRating !== undefined
              ? { comprehensionRating: item.comprehensionRating }
              : {}),
            ...(item.comprehensionNotes !== undefined
              ? { comprehensionNotes: item.comprehensionNotes }
              : {}),
            ...(item.participationRating !== undefined
              ? { participationRating: item.participationRating }
              : {}),
            ...(item.attitudeNotes !== undefined
              ? { attitudeNotes: item.attitudeNotes }
              : {}),
            ...(item.individualTopicsToReview !== undefined
              ? { individualTopicsToReview: item.individualTopicsToReview }
              : {}),
            ...(item.parentSummaryNote !== undefined
              ? { parentSummaryNote: item.parentSummaryNote }
              : {}),
            ...(item.publishFeedback !== undefined
              ? {
                  isPublished: item.publishFeedback,
                  publishedAt: item.publishFeedback
                    ? prevFb?.publishedAt ?? now
                    : null,
                }
              : {}),
          },
        });
      }
    }
  });

  const hydrated = await repo.findLessonByIdFull(existing.id, actor.id);
  if (!hydrated) {
    throw new LessonDomainError('INTERNAL_ERROR');
  }
  const refs = await hydrateLessonExternalRefs(hydrated);
  return toTutorLessonDetailDTO({
    lesson: hydrated,
    ...refs,
  });
}
