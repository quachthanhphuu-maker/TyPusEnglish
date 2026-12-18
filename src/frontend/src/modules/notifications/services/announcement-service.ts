import 'server-only';

import { prisma } from '@/lib/db/prisma';
import type { UserDTO } from '@/modules/accounts/contracts/auth-contract';
import {
  getActiveParentLinksForEnrollment,
  getActiveParentLinksForParentUser,
} from '@/modules/parents/public-api';
import type {
  AnnouncementDTO,
  CreateAnnouncementInput,
} from '../contracts/notification-contract';
import { canNotification } from '../lib/authorization';
import { NotificationDomainError } from '../lib/errors';
import * as repo from '../repositories/notification-repository';
import {
  assertNotificationZod,
  CreateAnnouncementSchema,
} from '../validators/notification-validators';
import { deliverNotificationToUser } from './dispatcher-service';

function mapAnnouncementDTO(
  row: Awaited<ReturnType<typeof repo.findTutorAnnouncements>>[number],
  viewerUserId: string,
  includeReceipts: boolean,
): AnnouncementDTO {
  const readCount = row.recipients.filter((r) => Boolean(r.readAt)).length;
  const myReceipt = row.recipients.find(
    (r) => r.recipientUserId === viewerUserId,
  );
  const isOwner = row.ownerTutorId === viewerUserId;

  return {
    id: row.id,
    classId: row.classId,
    className: row.class.name,
    authorTutorId: row.ownerTutorId,
    authorTutorName:
      row.ownerTutor.name ?? row.ownerTutor.username ?? 'Tutor',
    scope: row.scope,
    title: row.title,
    content: row.content,
    isPinned: row.isPinned,
    recipientCount: row.recipients.length,
    readCount,
    isReadByMe: isOwner ? true : Boolean(myReceipt?.readAt),
    ...(includeReceipts
      ? {
          receipts: row.recipients.map((r) => ({
            recipientUserId: r.recipientUserId,
            recipientName:
              r.recipientUser.name ?? r.recipientUser.username ?? 'Recipient',
            recipientRole: r.recipientRole === 'PARENT' ? 'PARENT' : 'STUDENT',
            readAt: r.readAt ? r.readAt.toISOString() : null,
          })),
        }
      : {}),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function createAnnouncement(
  actor: UserDTO,
  rawInput: CreateAnnouncementInput,
): Promise<AnnouncementDTO> {
  const input = assertNotificationZod(CreateAnnouncementSchema, rawInput);
  const cls = await repo.findClassWithEnrollments(input.classId);
  if (!cls) {
    throw new NotificationDomainError('CLASS_NOT_FOUND');
  }
  if (
    cls.status !== 'ACTIVE' ||
    !canNotification(actor, 'ANNOUNCEMENT_CREATE', {
      ownerTutorId: cls.ownerTutorId,
    })
  ) {
    throw new NotificationDomainError('FORBIDDEN');
  }

  const targetFilter =
    input.targetUserIds && input.targetUserIds.length > 0
      ? new Set(input.targetUserIds)
      : null;

  const recipientMap = new Map<string, 'STUDENT' | 'PARENT'>();

  if (input.scope === 'CLASS' || input.scope === 'INDIVIDUAL_STUDENTS') {
    for (const enr of cls.enrollments) {
      const uid = enr.studentProfile.userId;
      if (!uid) continue;
      if (input.scope === 'INDIVIDUAL_STUDENTS' && !targetFilter?.has(uid)) {
        continue;
      }
      recipientMap.set(uid, 'STUDENT');
    }
  } else {
    const parentLists = await Promise.all(
      cls.enrollments.map((enr) => getActiveParentLinksForEnrollment(enr.id)),
    );
    for (const list of parentLists) {
      for (const link of list) {
        if (
          input.scope === 'INDIVIDUAL_PARENTS' &&
          !targetFilter?.has(link.parentUserId)
        ) {
          continue;
        }
        recipientMap.set(link.parentUserId, 'PARENT');
      }
    }
  }

  const recipients = Array.from(recipientMap.entries()).map(
    ([userId, role]) => ({ userId, role }),
  );

  const created = await repo.createAnnouncementTx({
    ownerTutorId: actor.id,
    classId: cls.id,
    scope: input.scope,
    title: input.title,
    content: input.content,
    isPinned: input.isPinned ?? false,
    recipients,
  });

  // Fan out ANNOUNCEMENT notifications honoring recipient preferences
  await Promise.all(
    recipients.map((rec) =>
      deliverNotificationToUser({
        recipientUserId: rec.userId,
        category: 'ANNOUNCEMENT',
        dedupeKey: `ANNOUNCEMENT:${created.id}`,
        title: `[${cls.name}] ${created.title}`,
        body: created.content.slice(0, 240),
        classId: cls.id,
      }),
    ),
  );

  return mapAnnouncementDTO(created, actor.id, true);
}

export async function listAnnouncements(
  actor: UserDTO,
  classId?: string,
): Promise<AnnouncementDTO[]> {
  if (actor.roles.includes('tutor')) {
    if (classId) {
      const cls = await repo.findClassWithEnrollments(classId);
      if (!cls) throw new NotificationDomainError('CLASS_NOT_FOUND');
      if (cls.ownerTutorId !== actor.id) {
        throw new NotificationDomainError('FORBIDDEN');
      }
    }
    const rows = await repo.findTutorAnnouncements(actor.id, classId);
    return rows.map((r) => mapAnnouncementDTO(r, actor.id, true));
  }

  const allowedClassIds = new Set<string>();
  if (actor.roles.includes('student')) {
    const enrollments = await prisma.enrollment.findMany({
      where: {
        status: 'ACTIVE',
        class: { status: 'ACTIVE' },
        studentProfile: { userId: actor.id },
      },
      select: { classId: true },
    });
    for (const e of enrollments) allowedClassIds.add(e.classId);
  }

  if (actor.roles.includes('parent')) {
    const links = await getActiveParentLinksForParentUser(actor.id);
    for (const l of links) allowedClassIds.add(l.classId);
  }

  const rows = await repo.findRecipientAnnouncements(
    actor.id,
    Array.from(allowedClassIds),
    classId,
  );
  return rows.map((r) => mapAnnouncementDTO(r, actor.id, false));
}

export async function togglePinAnnouncement(
  actor: UserDTO,
  announcementId: string,
): Promise<AnnouncementDTO> {
  const existing = await repo.findAnnouncementById(announcementId);
  if (!existing) {
    throw new NotificationDomainError('ANNOUNCEMENT_NOT_FOUND');
  }
  if (
    !canNotification(actor, 'ANNOUNCEMENT_PIN', {
      ownerTutorId: existing.ownerTutorId,
    })
  ) {
    throw new NotificationDomainError('FORBIDDEN');
  }

  const updated = await repo.togglePinAnnouncementRecord(
    existing.id,
    !existing.isPinned,
  );
  return mapAnnouncementDTO(updated, actor.id, true);
}

export async function markAnnouncementRead(
  actor: UserDTO,
  announcementId: string,
): Promise<{ announcementId: string }> {
  const existing = await repo.findAnnouncementById(announcementId);
  if (!existing) {
    throw new NotificationDomainError('ANNOUNCEMENT_NOT_FOUND');
  }

  const receipt = existing.recipients.find(
    (r) => r.recipientUserId === actor.id,
  );
  if (
    !canNotification(actor, 'ANNOUNCEMENT_READ', {
      ownerTutorId: existing.ownerTutorId,
      isRecipient: Boolean(receipt),
    })
  ) {
    throw new NotificationDomainError('FORBIDDEN');
  }

  if (receipt && receipt.recipientRole === 'PARENT') {
    const activeLinks = await getActiveParentLinksForParentUser(actor.id);
    if (!activeLinks.some((l) => l.classId === existing.classId)) {
      throw new NotificationDomainError('PARENT_LINK_INACTIVE');
    }
  }

  if (receipt) {
    await repo.markAnnouncementReadRecord(existing.id, actor.id);
  }

  return { announcementId: existing.id };
}
