import 'server-only';

import { prisma } from '@/lib/db/prisma';
import type { ActiveParentLinkBridgeDTO } from './contracts/parent-contract';

const BRIDGE_SELECT = {
  id: true,
  parentUserId: true,
  enrollmentId: true,
  classId: true,
  ownerTutorId: true,
  studentProfileId: true,
  relationshipLabel: true,
  parentUser: {
    select: {
      name: true,
      email: true,
      username: true,
    },
  },
  studentProfile: {
    select: {
      fullName: true,
    },
  },
} as const;

function toBridgeDTO(row: {
  id: string;
  parentUserId: string;
  enrollmentId: string;
  classId: string;
  ownerTutorId: string;
  studentProfileId: string;
  relationshipLabel: string | null;
  parentUser: { name: string | null; email: string | null; username: string | null };
  studentProfile: { fullName: string };
}): ActiveParentLinkBridgeDTO {
  return {
    parentLinkId: row.id,
    parentUserId: row.parentUserId,
    parentName:
      row.parentUser.name ??
      row.parentUser.username ??
      row.parentUser.email ??
      'Parent',
    enrollmentId: row.enrollmentId,
    classId: row.classId,
    ownerTutorId: row.ownerTutorId,
    studentProfileId: row.studentProfileId,
    studentName: row.studentProfile.fullName,
    relationshipLabel: row.relationshipLabel ?? null,
  };
}

/**
 * Server-only cross-module bridge for Modules 03, 04, 05, 06, 08, 09.
 * Strictly requires ParentLink ACTIVE AND Enrollment ACTIVE AND Class ACTIVE
 * (`SECURITY.md` line 96 — immediate termination upon revocation or removal).
 */
export async function getActiveParentLinksForParentUser(
  parentUserId: string,
): Promise<ActiveParentLinkBridgeDTO[]> {
  const normalizedUserId =
    typeof parentUserId === 'string' ? parentUserId.trim() : '';
  if (!normalizedUserId) {
    return [];
  }

  const rows = await prisma.parentLink.findMany({
    where: {
      parentUserId: normalizedUserId,
      status: 'ACTIVE',
      enrollment: {
        status: 'ACTIVE',
      },
      class: {
        status: 'ACTIVE',
      },
    },
    select: BRIDGE_SELECT,
    orderBy: { linkedAt: 'desc' },
  });

  return rows.map(toBridgeDTO);
}

export async function getActiveParentLinksForEnrollment(
  enrollmentId: string,
): Promise<ActiveParentLinkBridgeDTO[]> {
  const normalizedEnrollmentId =
    typeof enrollmentId === 'string' ? enrollmentId.trim() : '';
  if (!normalizedEnrollmentId) {
    return [];
  }

  const rows = await prisma.parentLink.findMany({
    where: {
      enrollmentId: normalizedEnrollmentId,
      status: 'ACTIVE',
      enrollment: {
        status: 'ACTIVE',
      },
      class: {
        status: 'ACTIVE',
      },
    },
    select: BRIDGE_SELECT,
    orderBy: { linkedAt: 'asc' },
  });

  return rows.map(toBridgeDTO);
}

export async function verifyActiveParentAccessToEnrollment(
  parentUserId: string,
  enrollmentId: string,
): Promise<ActiveParentLinkBridgeDTO | null> {
  const normalizedUserId =
    typeof parentUserId === 'string' ? parentUserId.trim() : '';
  const normalizedEnrollmentId =
    typeof enrollmentId === 'string' ? enrollmentId.trim() : '';
  if (!normalizedUserId || !normalizedEnrollmentId) {
    return null;
  }

  const row = await prisma.parentLink.findFirst({
    where: {
      parentUserId: normalizedUserId,
      enrollmentId: normalizedEnrollmentId,
      status: 'ACTIVE',
      enrollment: {
        status: 'ACTIVE',
      },
      class: {
        status: 'ACTIVE',
      },
    },
    select: BRIDGE_SELECT,
  });

  return row ? toBridgeDTO(row) : null;
}
