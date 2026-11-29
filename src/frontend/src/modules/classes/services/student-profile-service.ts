import 'server-only';

import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db/prisma';
import type { UserDTO } from '@/modules/accounts/contracts/auth-contract';
import type {
  PaginatedDTO,
  TutorStudentProfileDTO,
  TutorStudentProfileDetailDTO,
} from '../contracts/class-contract';
import { canClass } from '../lib/authorization';
import { ClassDomainError } from '../lib/errors';
import {
  toTutorStudentProfileDTO,
  toTutorStudentProfileDetailDTO,
} from '../mappers/class-dto-mapper';
import { lockClassForUpdate } from '../repositories/class-repository';
import {
  createStudentProfileRecord,
  findStudentProfileDetailByIdAndTutor,
  findStudentProfileHeader,
  findStudentProfileSummaryByIdAndTutor,
  listTutorStudentProfileRecords,
  updateStudentProfileRecord,
} from '../repositories/student-profile-repository';
import {
  CreateStudentProfileSchema,
  ListTutorStudentsFilterSchema,
  ResourceIdSchema,
  UpdateStudentProfileSchema,
  parseClassInput,
} from '../validators/class-validators';
import { enrollProfileInLockedClassTx } from './enrollment-service';

export async function createManualStudentProfile(
  actor: UserDTO,
  rawInput: unknown,
): Promise<TutorStudentProfileDTO> {
  if (!canClass(actor, 'student_profile:create')) {
    throw new ClassDomainError('FORBIDDEN');
  }
  const input = parseClassInput(CreateStudentProfileSchema, rawInput);
  const now = new Date();

  const summarySource = await prisma.$transaction(async (tx) => {
    const created = await createStudentProfileRecord(tx, {
      ownerTutorId: actor.id,
      fullName: input.fullName,
      displayName: input.displayName,
      contactEmail: input.contactEmail,
      contactPhone: input.contactPhone,
      gradeLevel: input.gradeLevel,
      proficiencyLevel: input.proficiencyLevel,
      proficiencyTag: input.proficiencyTag,
      learningGoals: input.learningGoals,
      tutorNotes: input.tutorNotes,
    });

    if (input.initialClassId) {
      const lockedClass = await lockClassForUpdate(tx, input.initialClassId);
      if (!lockedClass || lockedClass.owner_tutor_id !== actor.id) {
        throw new ClassDomainError('CLASS_NOT_FOUND');
      }
      await enrollProfileInLockedClassTx(tx, {
        actorUserId: actor.id,
        lockedClass,
        studentProfileId: created.id,
        allowIdempotentExisting: false,
        now,
      });
    }

    const summary = await findStudentProfileSummaryByIdAndTutor(tx, created.id, actor.id);
    if (!summary) {
      throw new ClassDomainError('STUDENT_PROFILE_NOT_FOUND');
    }
    return summary;
  });

  return toTutorStudentProfileDTO(summarySource);
}

export async function listTutorStudentProfiles(
  actor: UserDTO,
  rawFilter: unknown = {},
): Promise<PaginatedDTO<TutorStudentProfileDTO>> {
  if (!canClass(actor, 'student_profile:list:tutor')) {
    throw new ClassDomainError('FORBIDDEN');
  }
  const filter = parseClassInput(ListTutorStudentsFilterSchema, rawFilter ?? {});

  const result = await listTutorStudentProfileRecords(prisma, actor.id, filter);
  return {
    items: result.items.map(toTutorStudentProfileDTO),
    nextCursor: result.nextCursor,
    totalCount: result.totalCount,
  };
}

export async function getTutorStudentProfileDetail(
  actor: UserDTO,
  rawProfileId: unknown,
): Promise<TutorStudentProfileDetailDTO> {
  const profileId = parseClassInput(ResourceIdSchema, rawProfileId);
  if (!actor.roles.includes('tutor')) {
    throw new ClassDomainError('FORBIDDEN');
  }

  const detail = await findStudentProfileDetailByIdAndTutor(prisma, profileId, actor.id);
  if (!detail) {
    throw new ClassDomainError('STUDENT_PROFILE_NOT_FOUND');
  }
  if (!canClass(actor, 'student_profile:read:tutor', { ownerTutorId: actor.id })) {
    throw new ClassDomainError('FORBIDDEN');
  }

  return toTutorStudentProfileDetailDTO(detail);
}

export async function updateTutorStudentProfile(
  actor: UserDTO,
  rawProfileId: unknown,
  rawInput: unknown,
): Promise<TutorStudentProfileDTO> {
  const profileId = parseClassInput(ResourceIdSchema, rawProfileId);
  const input = parseClassInput(UpdateStudentProfileSchema, rawInput);
  if (!actor.roles.includes('tutor')) {
    throw new ClassDomainError('FORBIDDEN');
  }

  const header = await findStudentProfileHeader(prisma, profileId, actor.id);
  if (!header) {
    throw new ClassDomainError('STUDENT_PROFILE_NOT_FOUND');
  }
  if (!canClass(actor, 'student_profile:update', { ownerTutorId: header.ownerTutorId })) {
    throw new ClassDomainError('FORBIDDEN');
  }

  const updateData: Prisma.StudentProfileUpdateInput = {};
  if (input.fullName !== undefined) updateData.fullName = input.fullName;
  if (input.displayName !== undefined) updateData.displayName = input.displayName;
  if (input.contactEmail !== undefined) updateData.contactEmail = input.contactEmail;
  if (input.contactPhone !== undefined) updateData.contactPhone = input.contactPhone;
  if (input.gradeLevel !== undefined) updateData.gradeLevel = input.gradeLevel;
  if (input.proficiencyLevel !== undefined) updateData.proficiencyLevel = input.proficiencyLevel;
  if (input.proficiencyTag !== undefined) updateData.proficiencyTag = input.proficiencyTag;
  if (input.learningGoals !== undefined) updateData.learningGoals = input.learningGoals;
  if (input.tutorNotes !== undefined) updateData.tutorNotes = input.tutorNotes;
  if (input.status !== undefined) updateData.status = input.status;

  await updateStudentProfileRecord(prisma, profileId, updateData);

  const updated = await findStudentProfileSummaryByIdAndTutor(prisma, profileId, actor.id);
  if (!updated) {
    throw new ClassDomainError('STUDENT_PROFILE_NOT_FOUND');
  }

  return toTutorStudentProfileDTO(updated);
}
