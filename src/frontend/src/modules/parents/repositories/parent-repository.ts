import 'server-only';

import { prisma } from '@/lib/db/prisma';
import {
  grantVerifiedInvitationRole,
  verifyInvitationRecipientEmail,
  type VerifiedRecipientCheckResult,
} from '@/modules/accounts/public-api';
import { applyApprovedParentLeaveBridge } from '@/modules/lessons/public-api';
import type {
  ParentInvitationMode,
  ParentLeaveRequestStatus,
  ParentLinkRequestStatus,
} from '../contracts/parent-contract';
import { ParentDomainError } from '../lib/errors';

const INVITATION_INCLUDE = {
  class: { select: { id: true, name: true, status: true, ownerTutorId: true } },
  enrollment: { select: { id: true, status: true } },
  studentProfile: {
    select: { id: true, fullName: true, gradeLevel: true, userId: true },
  },
} as const;

const ACTIVE_LINK_INCLUDE = {
  parentUser: { select: { id: true, name: true, email: true, username: true } },
  ownerTutor: {
    select: {
      id: true,
      name: true,
      username: true,
      tutorProfile: { select: { headline: true } },
    },
  },
  class: { select: { id: true, name: true, subject: true, status: true } },
  enrollment: { select: { id: true, status: true } },
  studentProfile: {
    select: { id: true, fullName: true, gradeLevel: true, userId: true },
  },
} as const;

const LINK_REQUEST_INCLUDE = {
  class: { select: { id: true, name: true, status: true, ownerTutorId: true } },
  enrollment: { select: { id: true, status: true } },
  studentProfile: { select: { id: true, fullName: true } },
  parentUser: { select: { id: true, name: true, email: true, username: true } },
  invitation: {
    select: { id: true, expiresAt: true, revokedAt: true, redeemedAt: true },
  },
} as const;

const LEAVE_REQUEST_INCLUDE = {
  lesson: { select: { id: true, title: true, scheduledStartAt: true, classId: true } },
  class: { select: { id: true, name: true, status: true, ownerTutorId: true } },
  parentLink: { select: { id: true, status: true } },
  parentUser: { select: { id: true, name: true, username: true } },
  enrollment: {
    select: {
      id: true,
      status: true,
      studentProfile: { select: { id: true, fullName: true } },
    },
  },
} as const;

const PEDAGOGICAL_NOTE_INCLUDE = {
  class: { select: { id: true, name: true, status: true } },
  authorUser: { select: { id: true, name: true, username: true } },
  enrollment: {
    select: {
      id: true,
      studentProfile: { select: { id: true, fullName: true } },
    },
  },
} as const;

export async function findEnrollmentForTutorScope(enrollmentId: string) {
  return prisma.enrollment.findUnique({
    where: { id: enrollmentId },
    select: {
      id: true,
      classId: true,
      ownerTutorId: true,
      studentProfileId: true,
      status: true,
      class: { select: { id: true, name: true, status: true, ownerTutorId: true } },
      studentProfile: { select: { id: true, fullName: true, userId: true } },
    },
  });
}

export async function createParentInvitationRecord(data: {
  ownerTutorId: string;
  classId: string;
  enrollmentId: string;
  studentProfileId: string;
  mode: ParentInvitationMode;
  tokenHash: string;
  codeHint: string | null;
  recipientEmail: string | null;
  relationshipLabel: string | null;
  expiresAt: Date;
  createdById: string;
}) {
  return prisma.parentInvitation.create({
    data,
    include: INVITATION_INCLUDE,
  });
}

export async function findTutorParentInvitations(
  ownerTutorId: string,
  classId?: string,
) {
  return prisma.parentInvitation.findMany({
    where: {
      ownerTutorId,
      ...(classId ? { classId } : {}),
    },
    include: INVITATION_INCLUDE,
    orderBy: { createdAt: 'desc' },
  });
}

export async function findParentInvitationById(invitationId: string) {
  return prisma.parentInvitation.findUnique({
    where: { id: invitationId },
    include: INVITATION_INCLUDE,
  });
}

export async function revokeParentInvitationRecord(
  invitationId: string,
  actorUserId: string,
) {
  const now = new Date();
  return prisma.$transaction(async (tx) => {
    await tx.parentInvitation.update({
      where: { id: invitationId },
      data: { revokedAt: now },
    });

    await tx.auditEvent.create({
      data: {
        actorUserId,
        module: 'parents',
        action: 'PARENT_INVITATION_REVOKED',
        targetType: 'ParentInvitation',
        targetId: invitationId,
        metadata: { revokedAt: now.toISOString() },
      },
    });
  });
}

export async function findParentInvitationByTokenHash(tokenHash: string) {
  return prisma.parentInvitation.findUnique({
    where: { tokenHash },
    include: INVITATION_INCLUDE,
  });
}

export async function findActiveParentLinkByPair(
  parentUserId: string,
  enrollmentId: string,
) {
  return prisma.parentLink.findUnique({
    where: {
      parentUserId_enrollmentId: {
        parentUserId,
        enrollmentId,
      },
    },
    include: ACTIVE_LINK_INCLUDE,
  });
}

export async function redeemParentInvitationTx(params: {
  invitationId: string;
  parentUserId: string;
  relationshipLabel: string | null;
}) {
  const now = new Date();
  return prisma.$transaction(async (tx) => {
    const inv = await tx.parentInvitation.findUnique({
      where: { id: params.invitationId },
      include: INVITATION_INCLUDE,
    });
    if (!inv) {
      throw new ParentDomainError('INVITATION_NOT_FOUND');
    }
    if (inv.revokedAt) {
      throw new ParentDomainError('INVITATION_REVOKED');
    }
    if (inv.redeemedAt) {
      throw new ParentDomainError('INVITATION_ALREADY_REDEEMED');
    }
    if (inv.expiresAt.getTime() <= now.getTime()) {
      throw new ParentDomainError('INVITATION_EXPIRED');
    }
    if (inv.class.status !== 'ACTIVE') {
      throw new ParentDomainError('CLASS_ARCHIVED');
    }
    if (inv.enrollment.status !== 'ACTIVE') {
      throw new ParentDomainError('ENROLLMENT_INACTIVE');
    }

    if (inv.mode === 'DIRECT_INVITE') {
      if (!inv.recipientEmail) {
        throw new ParentDomainError('EMAIL_MISMATCH');
      }
      const emailCheck: VerifiedRecipientCheckResult =
        await verifyInvitationRecipientEmail(
          tx,
          params.parentUserId,
          inv.recipientEmail,
        );
      if (emailCheck === 'EMAIL_MISSING_OR_UNVERIFIED') {
        throw new ParentDomainError('EMAIL_MISSING_OR_UNVERIFIED');
      }
      if (emailCheck === 'EMAIL_MISMATCH') {
        throw new ParentDomainError('EMAIL_MISMATCH');
      }
    }

    const existingLink = await tx.parentLink.findUnique({
      where: {
        parentUserId_enrollmentId: {
          parentUserId: params.parentUserId,
          enrollmentId: inv.enrollmentId,
        },
      },
      select: { id: true, status: true },
    });
    if (existingLink && existingLink.status === 'ACTIVE') {
      throw new ParentDomainError('LINK_ALREADY_ACTIVE');
    }

    // Atomic single-use claim preventing concurrent replay races
    const claimed = await tx.parentInvitation.updateMany({
      where: {
        id: inv.id,
        redeemedAt: null,
        revokedAt: null,
      },
      data: {
        redeemedAt: now,
        redeemedByUserId: params.parentUserId,
      },
    });
    if (claimed.count !== 1) {
      throw new ParentDomainError('INVITATION_ALREADY_REDEEMED');
    }

    const effectiveRelationship =
      params.relationshipLabel ?? inv.relationshipLabel ?? null;

    const link = await tx.parentLink.upsert({
      where: {
        parentUserId_enrollmentId: {
          parentUserId: params.parentUserId,
          enrollmentId: inv.enrollmentId,
        },
      },
      create: {
        parentUserId: params.parentUserId,
        ownerTutorId: inv.ownerTutorId,
        classId: inv.classId,
        enrollmentId: inv.enrollmentId,
        studentProfileId: inv.studentProfileId,
        relationshipLabel: effectiveRelationship,
        status: 'ACTIVE',
        linkedAt: now,
        revokedAt: null,
        revokedById: null,
      },
      update: {
        relationshipLabel: effectiveRelationship,
        status: 'ACTIVE',
        linkedAt: now,
        revokedAt: null,
        revokedById: null,
      },
      include: ACTIVE_LINK_INCLUDE,
    });

    await grantVerifiedInvitationRole(tx, params.parentUserId, 'PARENT');

    await tx.auditEvent.create({
      data: {
        actorUserId: params.parentUserId,
        module: 'parents',
        action: 'PARENT_LINK_ACTIVATED',
        targetType: 'ParentLink',
        targetId: link.id,
        metadata: {
          invitationId: inv.id,
          enrollmentId: inv.enrollmentId,
          mode: inv.mode,
        },
      },
    });

    await tx.outboxEvent.create({
      data: {
        topic: 'PARENT_LINK_ACTIVATED',
        aggregateType: 'ParentLink',
        aggregateId: link.id,
        payload: {
          parentLinkId: link.id,
          parentUserId: params.parentUserId,
          ownerTutorId: inv.ownerTutorId,
          enrollmentId: inv.enrollmentId,
          studentProfileId: inv.studentProfileId,
          classId: inv.classId,
          activatedAt: now.toISOString(),
        },
      },
    });

    return link;
  });
}

export async function findParentLinkRequestByInvitationAndUser(
  invitationId: string,
  parentUserId: string,
) {
  return prisma.parentLinkRequest.findUnique({
    where: {
      invitationId_parentUserId: {
        invitationId,
        parentUserId,
      },
    },
    include: LINK_REQUEST_INCLUDE,
  });
}

export async function createOrUpdatePendingLinkRequest(data: {
  invitationId: string;
  ownerTutorId: string;
  classId: string;
  enrollmentId: string;
  studentProfileId: string;
  parentUserId: string;
  relationshipLabel: string | null;
  message: string | null;
}) {
  return prisma.parentLinkRequest.upsert({
    where: {
      invitationId_parentUserId: {
        invitationId: data.invitationId,
        parentUserId: data.parentUserId,
      },
    },
    create: {
      ...data,
      status: 'PENDING',
    },
    update: {
      relationshipLabel: data.relationshipLabel,
      message: data.message,
      status: 'PENDING',
      responseNote: null,
      resolvedById: null,
      resolvedAt: null,
    },
    include: LINK_REQUEST_INCLUDE,
  });
}

export async function findTutorParentLinkRequests(
  ownerTutorId: string,
  status?: ParentLinkRequestStatus | 'ALL',
) {
  return prisma.parentLinkRequest.findMany({
    where: {
      ownerTutorId,
      ...(status && status !== 'ALL' ? { status } : {}),
    },
    include: LINK_REQUEST_INCLUDE,
    orderBy: { createdAt: 'desc' },
  });
}

export async function findParentLinkRequestById(requestId: string) {
  return prisma.parentLinkRequest.findUnique({
    where: { id: requestId },
    include: LINK_REQUEST_INCLUDE,
  });
}

export async function resolveParentLinkRequestTx(params: {
  requestId: string;
  actorUserId: string;
  action: 'APPROVE' | 'REJECT';
  responseNote: string | null;
}) {
  const now = new Date();
  return prisma.$transaction(async (tx) => {
    const req = await tx.parentLinkRequest.findUnique({
      where: { id: params.requestId },
      include: LINK_REQUEST_INCLUDE,
    });
    if (!req) {
      throw new ParentDomainError('REQUEST_NOT_FOUND');
    }
    if (req.ownerTutorId !== params.actorUserId) {
      throw new ParentDomainError('FORBIDDEN');
    }
    if (req.status !== 'PENDING') {
      throw new ParentDomainError('REQUEST_ALREADY_RESOLVED');
    }

    const targetStatus: ParentLinkRequestStatus =
      params.action === 'APPROVE' ? 'APPROVED' : 'REJECTED';

    const claimedReq = await tx.parentLinkRequest.updateMany({
      where: { id: req.id, status: 'PENDING' },
      data: {
        status: targetStatus,
        responseNote: params.responseNote,
        resolvedById: params.actorUserId,
        resolvedAt: now,
      },
    });
    if (claimedReq.count !== 1) {
      throw new ParentDomainError('REQUEST_ALREADY_RESOLVED');
    }

    if (params.action === 'APPROVE') {
      if (req.class.status !== 'ACTIVE') {
        throw new ParentDomainError('CLASS_ARCHIVED');
      }
      if (req.enrollment.status !== 'ACTIVE') {
        throw new ParentDomainError('ENROLLMENT_INACTIVE');
      }
      if (req.invitation.revokedAt) {
        throw new ParentDomainError('INVITATION_REVOKED');
      }
      if (req.invitation.expiresAt.getTime() <= now.getTime()) {
        throw new ParentDomainError('INVITATION_EXPIRED');
      }

      const claimedInv = await tx.parentInvitation.updateMany({
        where: {
          id: req.invitationId,
          redeemedAt: null,
          revokedAt: null,
        },
        data: {
          redeemedAt: now,
          redeemedByUserId: req.parentUserId,
        },
      });
      if (claimedInv.count !== 1) {
        throw new ParentDomainError('INVITATION_ALREADY_REDEEMED');
      }

      const link = await tx.parentLink.upsert({
        where: {
          parentUserId_enrollmentId: {
            parentUserId: req.parentUserId,
            enrollmentId: req.enrollmentId,
          },
        },
        create: {
          parentUserId: req.parentUserId,
          ownerTutorId: req.ownerTutorId,
          classId: req.classId,
          enrollmentId: req.enrollmentId,
          studentProfileId: req.studentProfileId,
          relationshipLabel: req.relationshipLabel ?? null,
          status: 'ACTIVE',
          linkedAt: now,
          revokedAt: null,
          revokedById: null,
        },
        update: {
          relationshipLabel: req.relationshipLabel ?? null,
          status: 'ACTIVE',
          linkedAt: now,
          revokedAt: null,
          revokedById: null,
        },
        include: ACTIVE_LINK_INCLUDE,
      });

      await grantVerifiedInvitationRole(tx, req.parentUserId, 'PARENT');

      await tx.auditEvent.create({
        data: {
          actorUserId: params.actorUserId,
          module: 'parents',
          action: 'PARENT_LINK_ACTIVATED',
          targetType: 'ParentLink',
          targetId: link.id,
          metadata: {
            linkRequestId: req.id,
            parentUserId: req.parentUserId,
            enrollmentId: req.enrollmentId,
          },
        },
      });

      await tx.outboxEvent.create({
        data: {
          topic: 'PARENT_LINK_ACTIVATED',
          aggregateType: 'ParentLink',
          aggregateId: link.id,
          payload: {
            parentLinkId: link.id,
            parentUserId: req.parentUserId,
            ownerTutorId: req.ownerTutorId,
            enrollmentId: req.enrollmentId,
            studentProfileId: req.studentProfileId,
            classId: req.classId,
            activatedAt: now.toISOString(),
          },
        },
      });
    } else {
      await tx.auditEvent.create({
        data: {
          actorUserId: params.actorUserId,
          module: 'parents',
          action: 'PARENT_LINK_REQUEST_REJECTED',
          targetType: 'ParentLinkRequest',
          targetId: req.id,
          metadata: { responseNote: params.responseNote },
        },
      });
    }

    const updated = await tx.parentLinkRequest.findUnique({
      where: { id: req.id },
      include: LINK_REQUEST_INCLUDE,
    });
    return updated!;
  });
}

export async function findTutorActiveParentLinks(
  ownerTutorId: string,
  classId?: string,
) {
  return prisma.parentLink.findMany({
    where: {
      ownerTutorId,
      status: 'ACTIVE',
      enrollment: { status: 'ACTIVE' },
      class: {
        status: 'ACTIVE',
        ...(classId ? { id: classId } : {}),
      },
    },
    include: ACTIVE_LINK_INCLUDE,
    orderBy: [{ linkedAt: 'desc' }],
  });
}

export async function findParentLinkByIdFull(parentLinkId: string) {
  return prisma.parentLink.findUnique({
    where: { id: parentLinkId },
    include: ACTIVE_LINK_INCLUDE,
  });
}

export async function findParentActiveLinksFull(parentUserId: string) {
  return prisma.parentLink.findMany({
    where: {
      parentUserId,
      status: 'ACTIVE',
      enrollment: { status: 'ACTIVE' },
      class: { status: 'ACTIVE' },
    },
    include: ACTIVE_LINK_INCLUDE,
    orderBy: { linkedAt: 'desc' },
  });
}

export async function countActiveCoParentsForEnrollment(
  enrollmentId: string,
  excludeParentUserId: string,
): Promise<number> {
  return prisma.parentLink.count({
    where: {
      enrollmentId,
      status: 'ACTIVE',
      parentUserId: { not: excludeParentUserId },
    },
  });
}

export async function revokeParentLinkRecord(
  parentLinkId: string,
  actorUserId: string,
) {
  const now = new Date();
  return prisma.$transaction(async (tx) => {
    await tx.parentLink.update({
      where: { id: parentLinkId },
      data: {
        status: 'REVOKED',
        revokedAt: now,
        revokedById: actorUserId,
      },
    });

    await tx.auditEvent.create({
      data: {
        actorUserId,
        module: 'parents',
        action: 'PARENT_LINK_REVOKED',
        targetType: 'ParentLink',
        targetId: parentLinkId,
        metadata: { revokedAt: now.toISOString() },
      },
    });

    await tx.outboxEvent.create({
      data: {
        topic: 'PARENT_LINK_REVOKED',
        aggregateType: 'ParentLink',
        aggregateId: parentLinkId,
        payload: {
          parentLinkId,
          revokedById: actorUserId,
          revokedAt: now.toISOString(),
        },
      },
    });
  });
}

export async function findLessonForLeaveScope(lessonId: string, classId: string) {
  return prisma.lesson.findUnique({
    where: { id: lessonId },
    select: {
      id: true,
      classId: true,
      ownerTutorId: true,
      title: true,
      scheduledStartAt: true,
      status: true,
    },
  });
}

export async function createParentLeaveRequestRecord(data: {
  parentLinkId: string;
  parentUserId: string;
  ownerTutorId: string;
  classId: string;
  enrollmentId: string;
  lessonId: string;
  reason: string;
  requestMakeup: boolean;
  preferredMakeupTimeNote: string | null;
}) {
  return prisma.$transaction(async (tx) => {
    const created = await tx.parentLeaveRequest.create({
      data: {
        ...data,
        status: 'PENDING',
      },
      include: LEAVE_REQUEST_INCLUDE,
    });

    await tx.auditEvent.create({
      data: {
        actorUserId: data.parentUserId,
        module: 'parents',
        action: 'PARENT_LEAVE_REQUEST_CREATED',
        targetType: 'ParentLeaveRequest',
        targetId: created.id,
        metadata: {
          lessonId: data.lessonId,
          enrollmentId: data.enrollmentId,
          requestMakeup: data.requestMakeup,
        },
      },
    });

    return created;
  });
}

export async function findTutorParentLeaveRequests(
  ownerTutorId: string,
  status?: ParentLeaveRequestStatus | 'ALL',
) {
  return prisma.parentLeaveRequest.findMany({
    where: {
      ownerTutorId,
      ...(status && status !== 'ALL' ? { status } : {}),
    },
    include: LEAVE_REQUEST_INCLUDE,
    orderBy: { createdAt: 'desc' },
  });
}

export async function findParentLeaveRequestsForLink(parentLinkId: string) {
  return prisma.parentLeaveRequest.findMany({
    where: { parentLinkId },
    include: LEAVE_REQUEST_INCLUDE,
    orderBy: { createdAt: 'desc' },
  });
}

export async function resolveParentLeaveRequestTx(params: {
  leaveRequestId: string;
  actorUserId: string;
  action: 'APPROVE_EXCUSED' | 'REJECT';
  tutorResponseNote: string | null;
}) {
  const now = new Date();
  return prisma.$transaction(async (tx) => {
    const existing = await tx.parentLeaveRequest.findUnique({
      where: { id: params.leaveRequestId },
      include: LEAVE_REQUEST_INCLUDE,
    });
    if (!existing) {
      throw new ParentDomainError('REQUEST_NOT_FOUND');
    }
    if (existing.ownerTutorId !== params.actorUserId) {
      throw new ParentDomainError('FORBIDDEN');
    }
    if (existing.status !== 'PENDING') {
      throw new ParentDomainError('REQUEST_ALREADY_RESOLVED');
    }

    const nextStatus: ParentLeaveRequestStatus =
      params.action === 'APPROVE_EXCUSED' ? 'APPROVED' : 'REJECTED';

    const claimed = await tx.parentLeaveRequest.updateMany({
      where: { id: existing.id, status: 'PENDING' },
      data: {
        status: nextStatus,
        tutorResponseNote: params.tutorResponseNote,
        resolvedById: params.actorUserId,
        resolvedAt: now,
      },
    });
    if (claimed.count !== 1) {
      throw new ParentDomainError('REQUEST_ALREADY_RESOLVED');
    }

    if (params.action === 'APPROVE_EXCUSED') {
      await applyApprovedParentLeaveBridge(
        {
          tutorUserId: params.actorUserId,
          lessonId: existing.lessonId,
          enrollmentId: existing.enrollmentId,
          studentProfileId: existing.enrollment.studentProfile.id,
          reason: existing.reason,
        },
        tx,
      );
    }

    await tx.auditEvent.create({
      data: {
        actorUserId: params.actorUserId,
        module: 'parents',
        action: 'LEAVE_OR_RESCHEDULE_RESOLVED',
        targetType: 'ParentLeaveRequest',
        targetId: existing.id,
        metadata: {
          action: params.action,
          lessonId: existing.lessonId,
          enrollmentId: existing.enrollmentId,
        },
      },
    });

    await tx.outboxEvent.create({
      data: {
        topic: 'LEAVE_OR_RESCHEDULE_RESOLVED',
        aggregateType: 'ParentLeaveRequest',
        aggregateId: existing.id,
        payload: {
          leaveRequestId: existing.id,
          action: params.action,
          status: nextStatus,
          parentUserId: existing.parentUserId,
          ownerTutorId: existing.ownerTutorId,
          enrollmentId: existing.enrollmentId,
          lessonId: existing.lessonId,
          resolvedAt: now.toISOString(),
        },
      },
    });

    const updated = await tx.parentLeaveRequest.findUnique({
      where: { id: existing.id },
      include: LEAVE_REQUEST_INCLUDE,
    });
    return updated!;
  });
}

export async function findRescheduleRequestsForParent(
  parentUserId: string,
  classId: string,
  studentProfileId: string,
) {
  return prisma.lessonRescheduleRequest.findMany({
    where: {
      classId,
      OR: [{ requestedByUserId: parentUserId }, { studentProfileId }],
    },
    include: {
      lesson: {
        select: {
          id: true,
          title: true,
          scheduledStartAt: true,
          scheduledEndAt: true,
        },
      },
      class: { select: { id: true, name: true } },
      requestedBy: { select: { id: true, name: true, username: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
}

export async function findTutorPedagogicalNotes(
  ownerTutorId: string,
  classId?: string,
) {
  return prisma.parentPedagogicalNote.findMany({
    where: {
      ownerTutorId,
      ...(classId ? { classId } : {}),
    },
    include: PEDAGOGICAL_NOTE_INCLUDE,
    orderBy: { createdAt: 'desc' },
  });
}

export async function findPedagogicalNotesForLink(parentLinkId: string) {
  return prisma.parentPedagogicalNote.findMany({
    where: { parentLinkId },
    include: PEDAGOGICAL_NOTE_INCLUDE,
    orderBy: { createdAt: 'desc' },
  });
}

export async function findPedagogicalNoteById(noteId: string) {
  return prisma.parentPedagogicalNote.findUnique({
    where: { id: noteId },
    include: PEDAGOGICAL_NOTE_INCLUDE,
  });
}

export async function createPedagogicalNoteRecord(data: {
  parentLinkId: string;
  enrollmentId: string;
  classId: string;
  ownerTutorId: string;
  authorUserId: string;
  authorRole: 'PARENT' | 'TUTOR';
  category: 'GOAL_DISCUSSION' | 'TEACHING_FEEDBACK';
  goalId: string | null;
  lessonId: string | null;
  content: string;
}) {
  return prisma.$transaction(async (tx) => {
    const created = await tx.parentPedagogicalNote.create({
      data,
      include: PEDAGOGICAL_NOTE_INCLUDE,
    });

    await tx.auditEvent.create({
      data: {
        actorUserId: data.authorUserId,
        module: 'parents',
        action: 'PARENT_PEDAGOGICAL_NOTE_CREATED',
        targetType: 'ParentPedagogicalNote',
        targetId: created.id,
        metadata: {
          category: data.category,
          authorRole: data.authorRole,
        },
      },
    });

    return created;
  });
}

export async function replyPedagogicalNoteRecord(
  noteId: string,
  tutorUserId: string,
  tutorReply: string,
) {
  const now = new Date();
  return prisma.$transaction(async (tx) => {
    const updated = await tx.parentPedagogicalNote.update({
      where: { id: noteId },
      data: {
        tutorReply,
        repliedAt: now,
      },
      include: PEDAGOGICAL_NOTE_INCLUDE,
    });

    await tx.auditEvent.create({
      data: {
        actorUserId: tutorUserId,
        module: 'parents',
        action: 'PARENT_PEDAGOGICAL_NOTE_REPLIED',
        targetType: 'ParentPedagogicalNote',
        targetId: noteId,
        metadata: { repliedAt: now.toISOString() },
      },
    });

    return updated;
  });
}
