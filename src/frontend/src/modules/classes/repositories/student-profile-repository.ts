import 'server-only';

import type { Prisma } from '@prisma/client';
import type {
  ListTutorStudentsFilter,
  ProficiencyLevel,
  StudentProfileStatus,
} from '../contracts/class-contract';
import type {
  StudentProfileDetailSource,
  StudentProfileSummarySource,
} from '../mappers/class-dto-mapper';
import type { DbClient } from './class-repository';

export async function createStudentProfileRecord(
  db: DbClient,
  data: {
    ownerTutorId: string;
    userId?: string | null;
    fullName: string;
    displayName: string | null;
    contactEmail: string | null;
    contactPhone: string | null;
    gradeLevel: string | null;
    proficiencyLevel: ProficiencyLevel;
    proficiencyTag: string | null;
    learningGoals: string | null;
    tutorNotes: string | null;
    linkedAt?: Date | null;
  },
) {
  return db.studentProfile.create({
    data: {
      ownerTutorId: data.ownerTutorId,
      userId: data.userId ?? null,
      fullName: data.fullName,
      displayName: data.displayName,
      contactEmail: data.contactEmail,
      contactPhone: data.contactPhone,
      gradeLevel: data.gradeLevel,
      proficiencyLevel: data.proficiencyLevel,
      proficiencyTag: data.proficiencyTag,
      learningGoals: data.learningGoals,
      tutorNotes: data.tutorNotes,
      linkedAt: data.linkedAt ?? null,
    },
  });
}

export async function findStudentProfileSummaryByIdAndTutor(
  db: DbClient,
  profileId: string,
  ownerTutorId: string,
): Promise<StudentProfileSummarySource | null> {
  const row = await db.studentProfile.findFirst({
    where: { id: profileId, ownerTutorId },
    include: {
      _count: {
        select: {
          enrollments: { where: { status: 'ACTIVE' } },
        },
      },
    },
  });

  if (!row) return null;

  return {
    id: row.id,
    userId: row.userId,
    fullName: row.fullName,
    displayName: row.displayName,
    linkedAt: row.linkedAt,
    contactEmail: row.contactEmail,
    contactPhone: row.contactPhone,
    gradeLevel: row.gradeLevel,
    proficiencyLevel: row.proficiencyLevel,
    proficiencyTag: row.proficiencyTag,
    learningGoals: row.learningGoals,
    status: row.status,
    activeClassCount: row._count.enrollments,
  };
}

export async function findStudentProfileDetailByIdAndTutor(
  db: DbClient,
  profileId: string,
  ownerTutorId: string,
): Promise<StudentProfileDetailSource | null> {
  const row = await db.studentProfile.findFirst({
    where: { id: profileId, ownerTutorId },
    include: {
      enrollments: {
        orderBy: [{ status: 'asc' }, { joinedAt: 'desc' }],
        select: {
          id: true,
          status: true,
          joinedAt: true,
          class: {
            select: {
              id: true,
              name: true,
              subject: true,
              classType: true,
              status: true,
            },
          },
        },
      },
      _count: {
        select: {
          enrollments: { where: { status: 'ACTIVE' } },
        },
      },
    },
  });

  if (!row) return null;

  return {
    id: row.id,
    userId: row.userId,
    fullName: row.fullName,
    displayName: row.displayName,
    linkedAt: row.linkedAt,
    contactEmail: row.contactEmail,
    contactPhone: row.contactPhone,
    gradeLevel: row.gradeLevel,
    proficiencyLevel: row.proficiencyLevel,
    proficiencyTag: row.proficiencyTag,
    learningGoals: row.learningGoals,
    tutorNotes: row.tutorNotes,
    status: row.status,
    activeClassCount: row._count.enrollments,
    enrollments: row.enrollments,
  };
}

export async function findStudentProfileByTutorAndUser(
  db: DbClient,
  ownerTutorId: string,
  userId: string,
) {
  return db.studentProfile.findUnique({
    where: {
      ownerTutorId_userId: {
        ownerTutorId,
        userId,
      },
    },
  });
}

export async function findStudentProfileHeader(
  db: DbClient,
  profileId: string,
  ownerTutorId: string,
): Promise<{
  id: string;
  ownerTutorId: string;
  userId: string | null;
  status: StudentProfileStatus;
  fullName: string;
  contactEmail: string | null;
} | null> {
  return db.studentProfile.findFirst({
    where: { id: profileId, ownerTutorId },
    select: {
      id: true,
      ownerTutorId: true,
      userId: true,
      status: true,
      fullName: true,
      contactEmail: true,
    },
  });
}

export async function updateStudentProfileRecord(
  db: DbClient,
  profileId: string,
  data: Prisma.StudentProfileUpdateInput,
) {
  return db.studentProfile.update({
    where: { id: profileId },
    data,
  });
}

export async function linkAccountToManualProfileAtomic(
  tx: Prisma.TransactionClient,
  profileId: string,
  ownerTutorId: string,
  userId: string,
  now: Date,
): Promise<boolean> {
  const result = await tx.studentProfile.updateMany({
    where: {
      id: profileId,
      ownerTutorId,
      userId: null,
      status: 'ACTIVE',
    },
    data: {
      userId,
      linkedAt: now,
    },
  });
  return result.count === 1;
}

export async function listTutorStudentProfileRecords(
  db: DbClient,
  ownerTutorId: string,
  filter: Required<Pick<ListTutorStudentsFilter, 'status' | 'limit'>> &
    Omit<ListTutorStudentsFilter, 'status' | 'limit'>,
): Promise<{
  items: StudentProfileSummarySource[];
  nextCursor: string | null;
  totalCount: number;
}> {
  const where: Prisma.StudentProfileWhereInput = {
    ownerTutorId,
    ...(filter.status !== 'ALL' ? { status: filter.status } : {}),
    ...(filter.hasAccount === true ? { userId: { not: null } } : {}),
    ...(filter.hasAccount === false ? { userId: null } : {}),
    ...(filter.proficiencyLevel ? { proficiencyLevel: filter.proficiencyLevel } : {}),
    ...(filter.gradeLevel
      ? { gradeLevel: { contains: filter.gradeLevel, mode: 'insensitive' } }
      : {}),
    ...(filter.classId
      ? { enrollments: { some: { classId: filter.classId, status: 'ACTIVE' } } }
      : {}),
    ...(filter.excludeClassId
      ? { enrollments: { none: { classId: filter.excludeClassId, status: 'ACTIVE' } } }
      : {}),
    ...(filter.search
      ? {
          OR: [
            { fullName: { contains: filter.search, mode: 'insensitive' } },
            { displayName: { contains: filter.search, mode: 'insensitive' } },
            { contactEmail: { contains: filter.search, mode: 'insensitive' } },
            { contactPhone: { contains: filter.search, mode: 'insensitive' } },
          ],
        }
      : {}),
  };

  const [rows, totalCount] = await Promise.all([
    db.studentProfile.findMany({
      where,
      orderBy: [{ fullName: 'asc' }, { id: 'asc' }],
      take: filter.limit + 1,
      ...(filter.cursor ? { cursor: { id: filter.cursor }, skip: 1 } : {}),
      include: {
        _count: {
          select: {
            enrollments: { where: { status: 'ACTIVE' } },
          },
        },
      },
    }),
    db.studentProfile.count({ where }),
  ]);

  const hasMore = rows.length > filter.limit;
  const sliced = hasMore ? rows.slice(0, filter.limit) : rows;
  const nextCursor = hasMore ? sliced[sliced.length - 1]?.id ?? null : null;

  return {
    items: sliced.map((row) => ({
      id: row.id,
      userId: row.userId,
      fullName: row.fullName,
      displayName: row.displayName,
      linkedAt: row.linkedAt,
      contactEmail: row.contactEmail,
      contactPhone: row.contactPhone,
      gradeLevel: row.gradeLevel,
      proficiencyLevel: row.proficiencyLevel,
      proficiencyTag: row.proficiencyTag,
      learningGoals: row.learningGoals,
      status: row.status,
      activeClassCount: row._count.enrollments,
    })),
    nextCursor,
    totalCount,
  };
}

export async function findCandidateManualProfilesForJoinRequest(
  db: DbClient,
  ownerTutorId: string,
  studentEmail: string | null,
  studentName: string | null,
) {
  const orConditions: Prisma.StudentProfileWhereInput[] = [];
  if (studentEmail) {
    orConditions.push({
      contactEmail: { equals: studentEmail, mode: 'insensitive' },
    });
  }
  if (studentName && studentName.trim().length >= 2) {
    const trimmed = studentName.trim();
    orConditions.push(
      { fullName: { contains: trimmed, mode: 'insensitive' } },
      { displayName: { contains: trimmed, mode: 'insensitive' } },
    );
  }
  if (orConditions.length === 0) {
    return [];
  }

  return db.studentProfile.findMany({
    where: {
      ownerTutorId,
      userId: null,
      status: 'ACTIVE',
      OR: orConditions,
    },
    take: 5,
    orderBy: { updatedAt: 'desc' },
    select: {
      id: true,
      fullName: true,
      contactEmail: true,
      gradeLevel: true,
    },
  });
}
