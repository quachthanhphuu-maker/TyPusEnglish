import 'server-only';

import type { Prisma } from '@prisma/client';
import type { ClassInvitationMode, JoinRequestStatus } from '../contracts/class-contract';
import type { DbClient } from './class-repository';

export async function revokeConflictingDirectInvites(
  tx: Prisma.TransactionClient,
  classId: string,
  recipientEmail: string,
  targetProfileId: string | null,
  now: Date,
) {
  const orConditions: Prisma.ClassInvitationWhereInput[] = [{ recipientEmail }];
  if (targetProfileId) {
    orConditions.push({ targetProfileId });
  }

  return tx.classInvitation.updateMany({
    where: {
      classId,
      mode: 'DIRECT_INVITE',
      revokedAt: null,
      redeemedAt: null,
      OR: orConditions,
    },
    data: { revokedAt: now },
  });
}

export async function revokeActiveClassCodes(
  tx: Prisma.TransactionClient,
  classId: string,
  now: Date,
) {
  return tx.classInvitation.updateMany({
    where: {
      classId,
      mode: 'CLASS_CODE',
      revokedAt: null,
    },
    data: { revokedAt: now },
  });
}

export async function revokeAllOpenInvitationsForClass(
  tx: Prisma.TransactionClient,
  classId: string,
  now: Date,
) {
  return tx.classInvitation.updateMany({
    where: {
      classId,
      revokedAt: null,
      redeemedAt: null,
    },
    data: { revokedAt: now },
  });
}

export async function revokeOpenProfileInvitesInClass(
  tx: Prisma.TransactionClient,
  classId: string,
  targetProfileId: string,
  now: Date,
) {
  return tx.classInvitation.updateMany({
    where: {
      classId,
      targetProfileId,
      revokedAt: null,
      redeemedAt: null,
    },
    data: { revokedAt: now },
  });
}

export async function createClassInvitationRecord(
  tx: Prisma.TransactionClient,
  data: {
    classId: string;
    ownerTutorId: string;
    mode: ClassInvitationMode;
    tokenHash: string;
    codeHint?: string | null;
    targetProfileId?: string | null;
    recipientEmail?: string | null;
    maxUses: number;
    expiresAt: Date;
    createdById: string;
  },
) {
  return tx.classInvitation.create({
    data: {
      classId: data.classId,
      ownerTutorId: data.ownerTutorId,
      mode: data.mode,
      tokenHash: data.tokenHash,
      codeHint: data.codeHint ?? null,
      targetProfileId: data.targetProfileId ?? null,
      recipientEmail: data.recipientEmail ?? null,
      maxUses: data.maxUses,
      expiresAt: data.expiresAt,
      createdById: data.createdById,
    },
  });
}

export async function findClassInvitationByTokenHash(
  db: DbClient,
  tokenHash: string,
) {
  return db.classInvitation.findUnique({
    where: { tokenHash },
    include: {
      class: {
        select: {
          id: true,
          ownerTutorId: true,
          name: true,
          status: true,
          classType: true,
          maxStudents: true,
        },
      },
      targetProfile: {
        select: {
          id: true,
          ownerTutorId: true,
          userId: true,
          status: true,
        },
      },
    },
  });
}

export async function findActiveClassCodeForClass(
  db: DbClient,
  classId: string,
  ownerTutorId: string,
  now: Date,
) {
  return db.classInvitation.findFirst({
    where: {
      classId,
      ownerTutorId,
      mode: 'CLASS_CODE',
      revokedAt: null,
      expiresAt: { gt: now },
    },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      tokenHash: true,
      codeHint: true,
      usedCount: true,
      maxUses: true,
      expiresAt: true,
    },
  });
}

export async function findClassCodePreviewByTokenHash(
  db: DbClient,
  tokenHash: string,
) {
  return db.classInvitation.findUnique({
    where: { tokenHash },
    select: {
      id: true,
      mode: true,
      maxUses: true,
      usedCount: true,
      expiresAt: true,
      revokedAt: true,
      class: {
        select: {
          id: true,
          name: true,
          subject: true,
          customSubjectLabel: true,
          gradeLevel: true,
          classType: true,
          maxStudents: true,
          status: true,
          ownerTutor: {
            select: {
              name: true,
              username: true,
            },
          },
          _count: {
            select: {
              enrollments: {
                where: { status: 'ACTIVE' },
              },
            },
          },
        },
      },
    },
  });
}

export async function findDirectInvitationPreviewByTokenHash(
  db: DbClient,
  tokenHash: string,
) {
  return db.classInvitation.findUnique({
    where: { tokenHash },
    select: {
      id: true,
      mode: true,
      recipientEmail: true,
      maxUses: true,
      usedCount: true,
      expiresAt: true,
      revokedAt: true,
      redeemedAt: true,
      class: {
        select: {
          id: true,
          name: true,
          subject: true,
          customSubjectLabel: true,
          gradeLevel: true,
          status: true,
          ownerTutor: {
            select: {
              name: true,
              username: true,
            },
          },
        },
      },
      targetProfile: {
        select: {
          id: true,
          userId: true,
          status: true,
        },
      },
    },
  });
}

export async function listActiveDirectInvitationsForClass(
  db: DbClient,
  classId: string,
  ownerTutorId: string,
  now: Date,
) {
  return db.classInvitation.findMany({
    where: {
      classId,
      ownerTutorId,
      mode: 'DIRECT_INVITE',
      revokedAt: null,
      redeemedAt: null,
      usedCount: 0,
      expiresAt: { gt: now },
    },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      recipientEmail: true,
      targetProfileId: true,
      expiresAt: true,
      createdAt: true,
      targetProfile: {
        select: {
          fullName: true,
        },
      },
    },
  });
}

export async function findClassInvitationByIdInClass(
  db: DbClient,
  invitationId: string,
  classId: string,
  ownerTutorId: string,
) {
  return db.classInvitation.findFirst({
    where: {
      id: invitationId,
      classId,
      ownerTutorId,
    },
  });
}

export async function revokeInvitationByIdRecord(
  db: DbClient,
  invitationId: string,
  now: Date,
) {
  return db.classInvitation.update({
    where: { id: invitationId },
    data: { revokedAt: now },
    select: { id: true, revokedAt: true },
  });
}

export async function claimDirectInvitationAtomic(
  tx: Prisma.TransactionClient,
  invitationId: string,
  userId: string,
  now: Date,
): Promise<boolean> {
  const updated = await tx.classInvitation.updateMany({
    where: {
      id: invitationId,
      mode: 'DIRECT_INVITE',
      revokedAt: null,
      redeemedAt: null,
      expiresAt: { gt: now },
      usedCount: 0,
    },
    data: {
      usedCount: { increment: 1 },
      redeemedAt: now,
      redeemedByUserId: userId,
    },
  });
  return updated.count === 1;
}

export async function consumeClassCodeSlotAtomic(
  tx: Prisma.TransactionClient,
  invitationId: string,
  maxUses: number,
  now: Date,
): Promise<boolean> {
  const updated = await tx.classInvitation.updateMany({
    where: {
      id: invitationId,
      mode: 'CLASS_CODE',
      revokedAt: null,
      expiresAt: { gt: now },
      usedCount: { lt: maxUses },
    },
    data: {
      usedCount: { increment: 1 },
    },
  });
  return updated.count === 1;
}

export async function findPendingJoinRequestForStudent(
  db: DbClient,
  classId: string,
  studentUserId: string,
) {
  return db.classJoinRequest.findFirst({
    where: {
      classId,
      studentUserId,
      status: 'PENDING',
    },
  });
}

export async function createClassJoinRequestRecord(
  tx: Prisma.TransactionClient,
  data: {
    classId: string;
    ownerTutorId: string;
    invitationId: string;
    studentUserId: string;
    studentNote: string | null;
  },
) {
  return tx.classJoinRequest.create({
    data: {
      classId: data.classId,
      ownerTutorId: data.ownerTutorId,
      invitationId: data.invitationId,
      studentUserId: data.studentUserId,
      studentNote: data.studentNote,
      status: 'PENDING',
    },
  });
}

export async function listJoinRequestsForClass(
  db: DbClient,
  classId: string,
  ownerTutorId: string,
  status?: JoinRequestStatus,
) {
  return db.classJoinRequest.findMany({
    where: {
      classId,
      ownerTutorId,
      ...(status ? { status } : {}),
    },
    orderBy: { createdAt: 'asc' },
    include: {
      studentUser: {
        select: {
          id: true,
          name: true,
          username: true,
          email: true,
        },
      },
    },
  });
}

export async function findJoinRequestByIdInClass(
  db: DbClient,
  requestId: string,
  classId: string,
  ownerTutorId: string,
) {
  return db.classJoinRequest.findFirst({
    where: {
      id: requestId,
      classId,
      ownerTutorId,
    },
    include: {
      studentUser: {
        select: {
          id: true,
          name: true,
          username: true,
          email: true,
        },
      },
    },
  });
}

export async function markJoinRequestResolvedAtomic(
  tx: Prisma.TransactionClient,
  requestId: string,
  decisionStatus: 'APPROVED' | 'REJECTED',
  resolvedProfileId: string | null,
  resolvedById: string,
  now: Date,
): Promise<boolean> {
  const updated = await tx.classJoinRequest.updateMany({
    where: {
      id: requestId,
      status: 'PENDING',
    },
    data: {
      status: decisionStatus,
      resolvedProfileId,
      resolvedById,
      resolvedAt: now,
    },
  });
  return updated.count === 1;
}

export async function rejectPendingJoinRequestsForArchivedClass(
  tx: Prisma.TransactionClient,
  classId: string,
  resolvedById: string,
  now: Date,
) {
  return tx.classJoinRequest.updateMany({
    where: {
      classId,
      status: 'PENDING',
    },
    data: {
      status: 'REJECTED',
      resolvedById,
      resolvedAt: now,
    },
  });
}

export async function appendClassAuditEvent(
  db: DbClient,
  event: {
    actorUserId: string;
    action:
      | 'CLASS_CREATED'
      | 'CLASS_ARCHIVED'
      | 'CLASS_RESTORED'
      | 'ENROLLMENT_CREATED'
      | 'ENROLLMENT_REACTIVATED'
      | 'STUDENT_REMOVED_FROM_CLASS'
      | 'DIRECT_INVITE_ISSUED'
      | 'DIRECT_INVITE_REDEEMED'
      | 'CLASS_CODE_ROTATED'
      | 'INVITATION_REVOKED'
      | 'JOIN_REQUEST_APPROVED'
      | 'JOIN_REQUEST_REJECTED';
    targetType: 'CLASS' | 'ENROLLMENT' | 'INVITATION' | 'JOIN_REQUEST' | 'STUDENT_PROFILE';
    targetId: string;
    metadata?: Prisma.InputJsonObject;
  },
) {
  return db.auditEvent.create({
    data: {
      actorUserId: event.actorUserId,
      module: 'CLASSES',
      action: event.action,
      targetType: event.targetType,
      targetId: event.targetId,
      metadata: event.metadata,
    },
  });
}
