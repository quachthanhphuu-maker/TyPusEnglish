import 'server-only';

import type { Prisma, PrismaClient } from '@prisma/client';
import { prisma } from '@/lib/db/prisma';
import type {
  ClassStatus,
  ClassType,
  ListTutorClassesFilter,
  ProficiencyLevel,
  SubjectCode,
} from '../contracts/class-contract';
import type {
  ClassDetailSource,
  ClassSummarySource,
  StudentEnrollmentViewSource,
} from '../mappers/class-dto-mapper';

export type DbClient = PrismaClient | Prisma.TransactionClient;

export interface LockedClassRow {
  id: string;
  owner_tutor_id: string;
  class_type: ClassType;
  max_students: number;
  status: ClassStatus;
}

export async function lockClassForUpdate(
  tx: Prisma.TransactionClient,
  classId: string,
): Promise<LockedClassRow | null> {
  const rows = await tx.$queryRaw<LockedClassRow[]>`
    SELECT "id", "owner_tutor_id", "class_type", "max_students", "status"
    FROM "classes"
    WHERE "id" = ${classId}
    FOR UPDATE
  `;
  return rows[0] ?? null;
}

export async function findClassHeaderById(
  db: DbClient,
  classId: string,
): Promise<{
  id: string;
  ownerTutorId: string;
  classType: ClassType;
  maxStudents: number;
  status: ClassStatus;
  subject: SubjectCode;
} | null> {
  return db.class.findUnique({
    where: { id: classId },
    select: {
      id: true,
      ownerTutorId: true,
      classType: true,
      maxStudents: true,
      status: true,
      subject: true,
    },
  });
}

export async function createClassRecord(
  db: DbClient,
  data: {
    ownerTutorId: string;
    name: string;
    nameEn: string | null;
    subject: SubjectCode;
    customSubjectLabel: string | null;
    gradeLevel: string;
    proficiencyLevel: ProficiencyLevel;
    proficiencyTag: string | null;
    classType: ClassType;
    maxStudents: number;
    timezone: string;
    description: string | null;
    zaloPhone: string | null;
    zaloGroupUrl: string | null;
  },
) {
  return db.class.create({ data });
}

export async function updateClassRecord(
  db: DbClient,
  classId: string,
  data: Prisma.ClassUpdateInput,
) {
  return db.class.update({
    where: { id: classId },
    data,
  });
}

export async function findClassDetailByOwner(
  db: DbClient,
  classId: string,
  ownerTutorId: string,
  now: Date = new Date(),
): Promise<ClassDetailSource | null> {
  const record = await db.class.findFirst({
    where: { id: classId, ownerTutorId },
    include: {
      enrollments: {
        orderBy: [{ status: 'asc' }, { joinedAt: 'asc' }],
        include: {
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
        },
      },
      invitations: {
        where: {
          mode: 'CLASS_CODE',
          revokedAt: null,
          expiresAt: { gt: now },
        },
        orderBy: { createdAt: 'desc' },
        take: 1,
        select: {
          id: true,
          codeHint: true,
          usedCount: true,
          maxUses: true,
          expiresAt: true,
        },
      },
      _count: {
        select: {
          enrollments: { where: { status: 'ACTIVE' } },
          joinRequests: { where: { status: 'PENDING' } },
        },
      },
    },
  });

  if (!record) return null;

  return {
    id: record.id,
    name: record.name,
    nameEn: record.nameEn,
    subject: record.subject,
    customSubjectLabel: record.customSubjectLabel,
    gradeLevel: record.gradeLevel,
    proficiencyLevel: record.proficiencyLevel,
    proficiencyTag: record.proficiencyTag,
    classType: record.classType,
    maxStudents: record.maxStudents,
    status: record.status,
    timezone: record.timezone,
    archivedAt: record.archivedAt,
    description: record.description,
    zaloPhone: record.zaloPhone,
    zaloGroupUrl: record.zaloGroupUrl,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    activeStudentCount: record._count.enrollments,
    pendingJoinRequestsCount: record._count.joinRequests,
    activeClassCode: record.invitations[0] ?? null,
    enrollments: record.enrollments,
  };
}

export async function listTutorClassesRecords(
  db: DbClient,
  ownerTutorId: string,
  filter: Required<Pick<ListTutorClassesFilter, 'status' | 'limit'>> &
    Omit<ListTutorClassesFilter, 'status' | 'limit'>,
): Promise<{ items: ClassSummarySource[]; nextCursor: string | null; totalCount: number }> {
  const where: Prisma.ClassWhereInput = {
    ownerTutorId,
    ...(filter.status !== 'ALL' ? { status: filter.status } : {}),
    ...(filter.classType ? { classType: filter.classType } : {}),
    ...(filter.subjectCode ? { subject: filter.subjectCode } : {}),
    ...(filter.proficiencyLevel ? { proficiencyLevel: filter.proficiencyLevel } : {}),
    ...(filter.gradeLevel
      ? { gradeLevel: { contains: filter.gradeLevel, mode: 'insensitive' } }
      : {}),
    ...(filter.search
      ? {
          OR: [
            { name: { contains: filter.search, mode: 'insensitive' } },
            { nameEn: { contains: filter.search, mode: 'insensitive' } },
            { proficiencyTag: { contains: filter.search, mode: 'insensitive' } },
          ],
        }
      : {}),
  };

  const [rows, totalCount] = await Promise.all([
    db.class.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: filter.limit + 1,
      ...(filter.cursor ? { cursor: { id: filter.cursor }, skip: 1 } : {}),
      include: {
        _count: {
          select: {
            enrollments: { where: { status: 'ACTIVE' } },
            joinRequests: { where: { status: 'PENDING' } },
          },
        },
      },
    }),
    db.class.count({ where }),
  ]);

  const hasMore = rows.length > filter.limit;
  const sliced = hasMore ? rows.slice(0, filter.limit) : rows;
  const nextCursor = hasMore ? sliced[sliced.length - 1]?.id ?? null : null;

  return {
    items: sliced.map((row) => ({
      id: row.id,
      name: row.name,
      nameEn: row.nameEn,
      subject: row.subject,
      customSubjectLabel: row.customSubjectLabel,
      gradeLevel: row.gradeLevel,
      proficiencyLevel: row.proficiencyLevel,
      proficiencyTag: row.proficiencyTag,
      classType: row.classType,
      maxStudents: row.maxStudents,
      status: row.status,
      timezone: row.timezone,
      archivedAt: row.archivedAt,
      zaloPhone: row.zaloPhone,
      zaloGroupUrl: row.zaloGroupUrl,
      activeStudentCount: row._count.enrollments,
      pendingJoinRequestsCount: row._count.joinRequests,
    })),
    nextCursor,
    totalCount,
  };
}

export async function listStudentActiveEnrollmentViews(
  db: DbClient = prisma,
  studentUserId: string,
  includeArchived: boolean,
): Promise<StudentEnrollmentViewSource[]> {
  return db.enrollment.findMany({
    where: {
      status: 'ACTIVE',
      studentProfile: {
        userId: studentUserId,
        status: 'ACTIVE',
      },
      class: includeArchived ? undefined : { status: 'ACTIVE' },
    },
    orderBy: { joinedAt: 'desc' },
    select: {
      joinedAt: true,
      class: {
        select: {
          id: true,
          name: true,
          nameEn: true,
          subject: true,
          customSubjectLabel: true,
          gradeLevel: true,
          proficiencyLevel: true,
          proficiencyTag: true,
          classType: true,
          status: true,
          description: true,
          timezone: true,
          zaloPhone: true,
          zaloGroupUrl: true,
          ownerTutor: {
            select: {
              name: true,
              username: true,
            },
          },
        },
      },
      studentProfile: {
        select: {
          fullName: true,
          displayName: true,
          gradeLevel: true,
          proficiencyLevel: true,
          proficiencyTag: true,
          learningGoals: true,
        },
      },
    },
  });
}

export async function findStudentActiveEnrollmentForClass(
  db: DbClient = prisma,
  studentUserId: string,
  classId: string,
): Promise<
  | (StudentEnrollmentViewSource & {
      enrollmentStatus: 'ACTIVE';
      studentUserId: string;
    })
  | null
> {
  const row = await db.enrollment.findFirst({
    where: {
      classId,
      status: 'ACTIVE',
      studentProfile: {
        userId: studentUserId,
        status: 'ACTIVE',
      },
    },
    select: {
      status: true,
      joinedAt: true,
      class: {
        select: {
          id: true,
          name: true,
          nameEn: true,
          subject: true,
          customSubjectLabel: true,
          gradeLevel: true,
          proficiencyLevel: true,
          proficiencyTag: true,
          classType: true,
          status: true,
          description: true,
          timezone: true,
          zaloPhone: true,
          zaloGroupUrl: true,
          ownerTutor: {
            select: {
              name: true,
              username: true,
            },
          },
        },
      },
      studentProfile: {
        select: {
          userId: true,
          fullName: true,
          displayName: true,
          gradeLevel: true,
          proficiencyLevel: true,
          proficiencyTag: true,
          learningGoals: true,
        },
      },
    },
  });

  if (!row || row.studentProfile.userId !== studentUserId) {
    return null;
  }

  return {
    enrollmentStatus: 'ACTIVE',
    studentUserId,
    joinedAt: row.joinedAt,
    class: row.class,
    studentProfile: {
      fullName: row.studentProfile.fullName,
      displayName: row.studentProfile.displayName,
      gradeLevel: row.studentProfile.gradeLevel,
      proficiencyLevel: row.studentProfile.proficiencyLevel,
      proficiencyTag: row.studentProfile.proficiencyTag,
      learningGoals: row.studentProfile.learningGoals,
    },
  };
}
