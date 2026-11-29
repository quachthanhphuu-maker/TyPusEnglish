import 'server-only';

import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db/prisma';
import type { UserDTO } from '@/modules/accounts/contracts/auth-contract';
import type { EnrollmentMemberDTO } from '../contracts/class-contract';
import { canClass } from '../lib/authorization';
import { ClassDomainError } from '../lib/errors';
import { toEnrollmentMemberDTO, type EnrollmentMemberSource } from '../mappers/class-dto-mapper';
import {
  findClassHeaderById,
  lockClassForUpdate,
  type LockedClassRow,
} from '../repositories/class-repository';
import {
  countActiveClassEnrollments,
  createEnrollmentRecord,
  findEnrollmentByClassAndProfile,
  findEnrollmentByIdInClass,
  findEnrollmentMemberById,
  markEnrollmentRemovedRecord,
  reactivateEnrollmentRecord,
} from '../repositories/enrollment-repository';
import {
  appendClassAuditEvent,
  revokeOpenProfileInvitesInClass,
} from '../repositories/invitation-repository';
import {
  createStudentProfileRecord,
  findStudentProfileHeader,
} from '../repositories/student-profile-repository';
import {
  EnrollStudentSchema,
  RemoveEnrollmentSchema,
  ResourceIdSchema,
  parseClassInput,
} from '../validators/class-validators';

export function addTwelveMonthsUtc(from: Date): Date {
  const result = new Date(from.getTime());
  result.setUTCMonth(result.getUTCMonth() + 12);
  return result;
}

export async function enrollProfileInLockedClassTx(
  tx: Prisma.TransactionClient,
  options: {
    actorUserId: string;
    lockedClass: LockedClassRow;
    studentProfileId: string;
    allowIdempotentExisting?: boolean;
    now?: Date;
  },
): Promise<EnrollmentMemberSource> {
  const now = options.now ?? new Date();
  const { lockedClass, studentProfileId } = options;

  if (lockedClass.status !== 'ACTIVE') {
    throw new ClassDomainError('CLASS_ARCHIVED');
  }

  const profile = await findStudentProfileHeader(
    tx,
    studentProfileId,
    lockedClass.owner_tutor_id,
  );
  if (!profile) {
    throw new ClassDomainError('STUDENT_PROFILE_NOT_FOUND');
  }
  if (profile.status !== 'ACTIVE') {
    throw new ClassDomainError('STUDENT_PROFILE_ARCHIVED');
  }

  const existing = await findEnrollmentByClassAndProfile(
    tx,
    lockedClass.id,
    studentProfileId,
  );

  if (existing?.status === 'ACTIVE') {
    if (options.allowIdempotentExisting) {
      const member = await findEnrollmentMemberById(tx, existing.id);
      if (!member) {
        throw new ClassDomainError('ENROLLMENT_NOT_FOUND');
      }
      return member;
    }
    throw new ClassDomainError('ALREADY_ENROLLED');
  }

  const activeCount = await countActiveClassEnrollments(tx, lockedClass.id);
  if (activeCount >= lockedClass.max_students) {
    throw new ClassDomainError('CLASS_CAPACITY_REACHED');
  }

  if (existing && existing.status === 'REMOVED') {
    const reactivated = await reactivateEnrollmentRecord(tx, existing.id, now);
    await appendClassAuditEvent(tx, {
      actorUserId: options.actorUserId,
      action: 'ENROLLMENT_REACTIVATED',
      targetType: 'ENROLLMENT',
      targetId: reactivated.id,
      metadata: {
        classId: lockedClass.id,
        studentProfileId,
      },
    });
    return reactivated;
  }

  const created = await createEnrollmentRecord(tx, {
    classId: lockedClass.id,
    studentProfileId,
    ownerTutorId: lockedClass.owner_tutor_id,
    joinedAt: now,
  });

  await appendClassAuditEvent(tx, {
    actorUserId: options.actorUserId,
    action: 'ENROLLMENT_CREATED',
    targetType: 'ENROLLMENT',
    targetId: created.id,
    metadata: {
      classId: lockedClass.id,
      studentProfileId,
    },
  });

  return created;
}

export async function enrollStudentInClass(
  actor: UserDTO,
  rawClassId: unknown,
  rawInput: unknown,
): Promise<EnrollmentMemberDTO> {
  const classId = parseClassInput(ResourceIdSchema, rawClassId);
  const input = parseClassInput(EnrollStudentSchema, rawInput);

  const classHeader = await findClassHeaderById(prisma, classId);
  if (!classHeader || classHeader.ownerTutorId !== actor.id) {
    throw new ClassDomainError('CLASS_NOT_FOUND');
  }
  if (classHeader.status !== 'ACTIVE') {
    throw new ClassDomainError('CLASS_ARCHIVED');
  }
  if (
    !canClass(actor, 'enrollment:manage', {
      ownerTutorId: classHeader.ownerTutorId,
      classStatus: classHeader.status,
    })
  ) {
    throw new ClassDomainError('FORBIDDEN');
  }

  const now = new Date();
  const memberSource = await prisma.$transaction(async (tx) => {
    const lockedClass = await lockClassForUpdate(tx, classId);
    if (!lockedClass || lockedClass.owner_tutor_id !== actor.id) {
      throw new ClassDomainError('CLASS_NOT_FOUND');
    }

    let profileId = input.studentProfileId;
    if (!profileId && input.newStudent) {
      const newProfile = await createStudentProfileRecord(tx, {
        ownerTutorId: actor.id,
        fullName: input.newStudent.fullName,
        displayName: input.newStudent.displayName ?? null,
        contactEmail: input.newStudent.contactEmail ?? null,
        contactPhone: input.newStudent.contactPhone ?? null,
        gradeLevel: input.newStudent.gradeLevel ?? null,
        proficiencyLevel: input.newStudent.proficiencyLevel,
        proficiencyTag: input.newStudent.proficiencyTag ?? null,
        learningGoals: input.newStudent.learningGoals ?? null,
        tutorNotes: input.newStudent.tutorNotes ?? null,
      });
      profileId = newProfile.id;
    }

    return enrollProfileInLockedClassTx(tx, {
      actorUserId: actor.id,
      lockedClass,
      studentProfileId: profileId!,
      allowIdempotentExisting: false,
      now,
    });
  });

  return toEnrollmentMemberDTO(memberSource);
}

export async function removeStudentFromClass(
  actor: UserDTO,
  rawClassId: unknown,
  rawEnrollmentId: unknown,
  rawInput: unknown = {},
): Promise<{ enrollmentId: string; status: 'REMOVED'; removedAt: string }> {
  const classId = parseClassInput(ResourceIdSchema, rawClassId);
  const enrollmentId = parseClassInput(ResourceIdSchema, rawEnrollmentId);
  const input = parseClassInput(RemoveEnrollmentSchema, rawInput ?? {});

  const classHeader = await findClassHeaderById(prisma, classId);
  if (!classHeader || classHeader.ownerTutorId !== actor.id) {
    throw new ClassDomainError('CLASS_NOT_FOUND');
  }
  if (classHeader.status !== 'ACTIVE') {
    throw new ClassDomainError('CLASS_ARCHIVED');
  }
  if (
    !canClass(actor, 'enrollment:manage', {
      ownerTutorId: classHeader.ownerTutorId,
      classStatus: classHeader.status,
    })
  ) {
    throw new ClassDomainError('FORBIDDEN');
  }

  const now = new Date();
  const retentionExpiresAt = addTwelveMonthsUtc(now);

  const result = await prisma.$transaction(async (tx) => {
    const existing = await findEnrollmentByIdInClass(tx, enrollmentId, classId, actor.id);
    if (!existing) {
      throw new ClassDomainError('ENROLLMENT_NOT_FOUND');
    }
    if (existing.status === 'REMOVED') {
      return {
        enrollmentId: existing.id,
        status: 'REMOVED' as const,
        removedAt: (existing.removedAt ?? now).toISOString(),
      };
    }

    const removed = await markEnrollmentRemovedRecord(
      tx,
      enrollmentId,
      actor.id,
      input.reason ?? null,
      now,
      retentionExpiresAt,
    );

    await revokeOpenProfileInvitesInClass(tx, classId, removed.studentProfileId, now);

    await appendClassAuditEvent(tx, {
      actorUserId: actor.id,
      action: 'STUDENT_REMOVED_FROM_CLASS',
      targetType: 'ENROLLMENT',
      targetId: removed.id,
      metadata: {
        classId,
        studentProfileId: removed.studentProfileId,
        retentionExpiresAt: retentionExpiresAt.toISOString(),
      },
    });

    return {
      enrollmentId: removed.id,
      status: 'REMOVED' as const,
      removedAt: (removed.removedAt ?? now).toISOString(),
    };
  });

  return result;
}
