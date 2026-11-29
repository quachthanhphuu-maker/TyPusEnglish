import 'server-only';

import type { EnrollmentMemberSource } from '../mappers/class-dto-mapper';
import type { DbClient } from './class-repository';

const ENROLLMENT_MEMBER_SELECT = {
  id: true,
  status: true,
  joinedAt: true,
  rejoinedAt: true,
  removedAt: true,
  studentProfile: {
    select: {
      id: true,
      userId: true,
      fullName: true,
      displayName: true,
      contactEmail: true,
      contactPhone: true,
      gradeLevel: true,
      proficiencyLevel: true,
      proficiencyTag: true,
    },
  },
} as const;

export async function countActiveClassEnrollments(
  db: DbClient,
  classId: string,
): Promise<number> {
  return db.enrollment.count({
    where: { classId, status: 'ACTIVE' },
  });
}

export async function findEnrollmentByClassAndProfile(
  db: DbClient,
  classId: string,
  studentProfileId: string,
) {
  return db.enrollment.findUnique({
    where: {
      classId_studentProfileId: {
        classId,
        studentProfileId,
      },
    },
  });
}

export async function findEnrollmentByIdInClass(
  db: DbClient,
  enrollmentId: string,
  classId: string,
  ownerTutorId: string,
) {
  return db.enrollment.findFirst({
    where: {
      id: enrollmentId,
      classId,
      ownerTutorId,
    },
  });
}

export async function createEnrollmentRecord(
  db: DbClient,
  data: {
    classId: string;
    studentProfileId: string;
    ownerTutorId: string;
    joinedAt: Date;
  },
): Promise<EnrollmentMemberSource> {
  return db.enrollment.create({
    data: {
      classId: data.classId,
      studentProfileId: data.studentProfileId,
      ownerTutorId: data.ownerTutorId,
      status: 'ACTIVE',
      joinedAt: data.joinedAt,
    },
    select: ENROLLMENT_MEMBER_SELECT,
  });
}

export async function reactivateEnrollmentRecord(
  db: DbClient,
  enrollmentId: string,
  now: Date,
): Promise<EnrollmentMemberSource> {
  return db.enrollment.update({
    where: { id: enrollmentId },
    data: {
      status: 'ACTIVE',
      rejoinedAt: now,
      removedAt: null,
      removedById: null,
      removalReason: null,
      retentionExpiresAt: null,
    },
    select: ENROLLMENT_MEMBER_SELECT,
  });
}

export async function findEnrollmentMemberById(
  db: DbClient,
  enrollmentId: string,
): Promise<EnrollmentMemberSource | null> {
  return db.enrollment.findUnique({
    where: { id: enrollmentId },
    select: ENROLLMENT_MEMBER_SELECT,
  });
}

export async function markEnrollmentRemovedRecord(
  db: DbClient,
  enrollmentId: string,
  removedById: string,
  removalReason: string | null,
  removedAt: Date,
  retentionExpiresAt: Date,
) {
  return db.enrollment.update({
    where: { id: enrollmentId },
    data: {
      status: 'REMOVED',
      removedAt,
      removedById,
      removalReason,
      retentionExpiresAt,
    },
    select: {
      id: true,
      status: true,
      removedAt: true,
      studentProfileId: true,
    },
  });
}
