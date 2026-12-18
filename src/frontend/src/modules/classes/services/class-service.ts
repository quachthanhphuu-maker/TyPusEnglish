import 'server-only';

import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db/prisma';
import type { UserDTO } from '@/modules/accounts/contracts/auth-contract';
import type {
  PaginatedDTO,
  StudentClassDetailDTO,
  StudentClassSummaryDTO,
  TutorClassDetailDTO,
  TutorClassSummaryDTO,
} from '../contracts/class-contract';
import { canClass } from '../lib/authorization';
import { ClassDomainError } from '../lib/errors';
import {
  toStudentClassDetailDTO,
  toStudentClassSummaryDTO,
  toTutorClassDetailDTO,
  toTutorClassSummaryDTO,
} from '../mappers/class-dto-mapper';
import {
  createClassRecord,
  findClassDetailByOwner,
  findClassHeaderById,
  findStudentActiveEnrollmentForClass,
  listStudentActiveEnrollmentViews,
  listTutorClassesRecords,
  lockClassForUpdate,
  updateClassRecord,
} from '../repositories/class-repository';
import { countActiveClassEnrollments } from '../repositories/enrollment-repository';
import {
  appendClassAuditEvent,
  rejectPendingJoinRequestsForArchivedClass,
  revokeActiveClassCodes,
  revokeAllOpenInvitationsForClass,
} from '../repositories/invitation-repository';
import {
  CreateClassSchema,
  ListStudentClassesFilterSchema,
  ListTutorClassesFilterSchema,
  ResourceIdSchema,
  UpdateClassSchema,
  parseClassInput,
} from '../validators/class-validators';

export async function createTutorClass(
  actor: UserDTO,
  rawInput: unknown,
): Promise<TutorClassDetailDTO> {
  if (!canClass(actor, 'class:create')) {
    throw new ClassDomainError('FORBIDDEN');
  }
  const input = parseClassInput(CreateClassSchema, rawInput);

  const detailSource = await prisma.$transaction(async (tx) => {
    const created = await createClassRecord(tx, {
      ownerTutorId: actor.id,
      name: input.name,
      nameEn: input.nameEn,
      subject: input.subjectCode,
      customSubjectLabel: input.customSubjectLabel,
      gradeLevel: input.gradeLevel,
      proficiencyLevel: input.proficiencyLevel,
      proficiencyTag: input.proficiencyTag,
      classType: input.classType,
      maxStudents: input.maxStudents,
      timezone: input.timezone,
      description: input.description,
      zaloPhone: input.zaloPhone,
      zaloGroupUrl: input.zaloGroupUrl,
    });

    await appendClassAuditEvent(tx, {
      actorUserId: actor.id,
      action: 'CLASS_CREATED',
      targetType: 'CLASS',
      targetId: created.id,
      metadata: {
        classType: created.classType,
        maxStudents: created.maxStudents,
      },
    });

    const detail = await findClassDetailByOwner(tx, created.id, actor.id);
    if (!detail) {
      throw new ClassDomainError('CLASS_NOT_FOUND');
    }
    return detail;
  });

  return toTutorClassDetailDTO(detailSource);
}

export async function listTutorClasses(
  actor: UserDTO,
  rawFilter: unknown = {},
): Promise<PaginatedDTO<TutorClassSummaryDTO>> {
  if (!canClass(actor, 'class:list:tutor')) {
    throw new ClassDomainError('FORBIDDEN');
  }
  const filter = parseClassInput(ListTutorClassesFilterSchema, rawFilter ?? {});

  const result = await listTutorClassesRecords(prisma, actor.id, filter);
  return {
    items: result.items.map(toTutorClassSummaryDTO),
    nextCursor: result.nextCursor,
    totalCount: result.totalCount,
  };
}

export async function getTutorClassDetail(
  actor: UserDTO,
  rawClassId: unknown,
): Promise<TutorClassDetailDTO> {
  const classId = parseClassInput(ResourceIdSchema, rawClassId);
  if (!actor.roles.includes('tutor')) {
    throw new ClassDomainError('FORBIDDEN');
  }

  const detail = await findClassDetailByOwner(prisma, classId, actor.id);
  if (!detail) {
    throw new ClassDomainError('CLASS_NOT_FOUND');
  }
  if (!canClass(actor, 'class:read:tutor', { ownerTutorId: actor.id })) {
    throw new ClassDomainError('FORBIDDEN');
  }

  return toTutorClassDetailDTO(detail);
}

export async function updateTutorClass(
  actor: UserDTO,
  rawClassId: unknown,
  rawInput: unknown,
): Promise<TutorClassDetailDTO> {
  const classId = parseClassInput(ResourceIdSchema, rawClassId);
  const input = parseClassInput(UpdateClassSchema, rawInput);
  if (!actor.roles.includes('tutor')) {
    throw new ClassDomainError('FORBIDDEN');
  }

  const detailSource = await prisma.$transaction(async (tx) => {
    const locked = await lockClassForUpdate(tx, classId);
    if (!locked || locked.owner_tutor_id !== actor.id) {
      throw new ClassDomainError('CLASS_NOT_FOUND');
    }
    if (locked.status !== 'ACTIVE') {
      throw new ClassDomainError('CLASS_ARCHIVED');
    }
    if (
      !canClass(actor, 'class:update', {
        ownerTutorId: locked.owner_tutor_id,
        classStatus: locked.status,
      })
    ) {
      throw new ClassDomainError('FORBIDDEN');
    }

    const currentHeader = await findClassHeaderById(tx, classId);
    if (!currentHeader) {
      throw new ClassDomainError('CLASS_NOT_FOUND');
    }

    const nextClassType = input.classType ?? locked.class_type;
    const nextMaxStudents =
      nextClassType === 'ONE_TO_ONE'
        ? 1
        : (input.maxStudents ?? (locked.class_type === 'ONE_TO_ONE' ? 15 : locked.max_students));

    if (nextClassType === 'ONE_TO_ONE' && input.maxStudents !== undefined && input.maxStudents !== 1) {
      throw new ClassDomainError('VALIDATION_ERROR', {
        maxStudents: 'ONE_TO_ONE_MUST_HAVE_MAX_1',
      });
    }
    if (nextClassType === 'SMALL_GROUP' && (nextMaxStudents < 2 || nextMaxStudents > 50)) {
      throw new ClassDomainError('VALIDATION_ERROR', {
        maxStudents: 'SMALL_GROUP_CAPACITY_RANGE',
      });
    }

    const activeCount = await countActiveClassEnrollments(tx, classId);
    if (activeCount > nextMaxStudents) {
      throw new ClassDomainError('CLASS_CAPACITY_CONFLICT');
    }

    const nextSubject = input.subjectCode ?? currentHeader.subject;
    const updateData: Prisma.ClassUpdateInput = {
      classType: nextClassType,
      maxStudents: nextMaxStudents,
    };

    if (input.name !== undefined) updateData.name = input.name;
    if (input.nameEn !== undefined) updateData.nameEn = input.nameEn;
    if (input.subjectCode !== undefined) updateData.subject = input.subjectCode;
    if (nextSubject !== 'OTHER') {
      updateData.customSubjectLabel = null;
    } else if (input.customSubjectLabel !== undefined) {
      if (!input.customSubjectLabel) {
        throw new ClassDomainError('VALIDATION_ERROR', {
          customSubjectLabel: 'CUSTOM_SUBJECT_REQUIRED',
        });
      }
      updateData.customSubjectLabel = input.customSubjectLabel;
    } else if (input.subjectCode === 'OTHER') {
      throw new ClassDomainError('VALIDATION_ERROR', {
        customSubjectLabel: 'CUSTOM_SUBJECT_REQUIRED',
      });
    }

    if (input.gradeLevel !== undefined) updateData.gradeLevel = input.gradeLevel;
    if (input.proficiencyLevel !== undefined) updateData.proficiencyLevel = input.proficiencyLevel;
    if (input.proficiencyTag !== undefined) updateData.proficiencyTag = input.proficiencyTag;
    if (input.timezone !== undefined) updateData.timezone = input.timezone;
    if (input.description !== undefined) updateData.description = input.description;
    if (input.zaloPhone !== undefined) updateData.zaloPhone = input.zaloPhone;
    if (input.zaloGroupUrl !== undefined) updateData.zaloGroupUrl = input.zaloGroupUrl;

    await updateClassRecord(tx, classId, updateData);
    if (nextClassType === 'ONE_TO_ONE' && locked.class_type !== 'ONE_TO_ONE') {
      await revokeActiveClassCodes(tx, classId, new Date());
    }

    const detail = await findClassDetailByOwner(tx, classId, actor.id);
    if (!detail) {
      throw new ClassDomainError('CLASS_NOT_FOUND');
    }
    return detail;
  });

  return toTutorClassDetailDTO(detailSource);
}

export async function archiveTutorClass(
  actor: UserDTO,
  rawClassId: unknown,
): Promise<TutorClassDetailDTO> {
  const classId = parseClassInput(ResourceIdSchema, rawClassId);
  if (!actor.roles.includes('tutor')) {
    throw new ClassDomainError('FORBIDDEN');
  }

  const now = new Date();
  const detailSource = await prisma.$transaction(async (tx) => {
    const locked = await lockClassForUpdate(tx, classId);
    if (!locked || locked.owner_tutor_id !== actor.id) {
      throw new ClassDomainError('CLASS_NOT_FOUND');
    }
    if (!canClass(actor, 'class:archive', { ownerTutorId: locked.owner_tutor_id })) {
      throw new ClassDomainError('FORBIDDEN');
    }

    if (locked.status !== 'ARCHIVED') {
      await updateClassRecord(tx, classId, {
        status: 'ARCHIVED',
        archivedAt: now,
      });
      await revokeAllOpenInvitationsForClass(tx, classId, now);
      await rejectPendingJoinRequestsForArchivedClass(tx, classId, actor.id, now);
      await appendClassAuditEvent(tx, {
        actorUserId: actor.id,
        action: 'CLASS_ARCHIVED',
        targetType: 'CLASS',
        targetId: classId,
      });
    }

    const detail = await findClassDetailByOwner(tx, classId, actor.id, now);
    if (!detail) {
      throw new ClassDomainError('CLASS_NOT_FOUND');
    }
    return detail;
  });

  return toTutorClassDetailDTO(detailSource);
}

export async function restoreTutorClass(
  actor: UserDTO,
  rawClassId: unknown,
): Promise<TutorClassDetailDTO> {
  const classId = parseClassInput(ResourceIdSchema, rawClassId);
  if (!actor.roles.includes('tutor')) {
    throw new ClassDomainError('FORBIDDEN');
  }

  const detailSource = await prisma.$transaction(async (tx) => {
    const locked = await lockClassForUpdate(tx, classId);
    if (!locked || locked.owner_tutor_id !== actor.id) {
      throw new ClassDomainError('CLASS_NOT_FOUND');
    }
    if (!canClass(actor, 'class:restore', { ownerTutorId: locked.owner_tutor_id })) {
      throw new ClassDomainError('FORBIDDEN');
    }

    if (locked.status === 'ARCHIVED') {
      await updateClassRecord(tx, classId, {
        status: 'ACTIVE',
        archivedAt: null,
      });
      await appendClassAuditEvent(tx, {
        actorUserId: actor.id,
        action: 'CLASS_RESTORED',
        targetType: 'CLASS',
        targetId: classId,
      });
    }

    const detail = await findClassDetailByOwner(tx, classId, actor.id);
    if (!detail) {
      throw new ClassDomainError('CLASS_NOT_FOUND');
    }
    return detail;
  });

  return toTutorClassDetailDTO(detailSource);
}

export async function listStudentEnrolledClasses(
  actor: UserDTO,
  rawFilter: unknown = {},
): Promise<StudentClassSummaryDTO[]> {
  if (!canClass(actor, 'class:list:student')) {
    throw new ClassDomainError('FORBIDDEN');
  }
  const filter = parseClassInput(ListStudentClassesFilterSchema, rawFilter ?? {});

  const enrollments = await listStudentActiveEnrollmentViews(
    prisma,
    actor.id,
    filter.includeArchived,
  );
  return enrollments.map(toStudentClassSummaryDTO);
}

export async function getStudentEnrolledClassDetail(
  actor: UserDTO,
  rawClassId: unknown,
): Promise<StudentClassDetailDTO> {
  const classId = parseClassInput(ResourceIdSchema, rawClassId);
  if (!actor.roles.includes('student')) {
    throw new ClassDomainError('FORBIDDEN');
  }

  const enrollmentView = await findStudentActiveEnrollmentForClass(
    prisma,
    actor.id,
    classId,
  );
  if (!enrollmentView) {
    throw new ClassDomainError('CLASS_NOT_FOUND');
  }
  if (
    !canClass(actor, 'class:read:student', {
      studentUserId: enrollmentView.studentUserId,
      enrollmentStatus: enrollmentView.enrollmentStatus,
    })
  ) {
    throw new ClassDomainError('FORBIDDEN');
  }

  return toStudentClassDetailDTO(enrollmentView);
}
