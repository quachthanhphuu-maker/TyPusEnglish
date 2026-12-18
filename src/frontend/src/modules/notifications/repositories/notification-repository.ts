import 'server-only';

import { prisma } from '@/lib/db/prisma';
import type {
  AnnouncementScope,
  ChatMessageType,
  ChatThreadType,
  NotificationCategory,
} from '../contracts/notification-contract';
import { bindStagedChatAttachmentTx } from '../services/attachment-service';

export const THREAD_SUMMARY_INCLUDE = {
  class: { select: { id: true, name: true, status: true } },
  participants: {
    include: {
      user: { select: { id: true, name: true, username: true } },
    },
  },
  messages: {
    select: {
      id: true,
      senderUserId: true,
      isPinned: true,
      isRevoked: true,
      createdAt: true,
    },
  },
} as const;

export const MESSAGE_FULL_INCLUDE = {
  sender: { select: { id: true, name: true, username: true } },
  attachment: true,
  replyToMessage: {
    include: {
      sender: { select: { id: true, name: true, username: true } },
    },
  },
} as const;

export const THREAD_DETAIL_INCLUDE = {
  class: { select: { id: true, name: true, status: true } },
  participants: {
    include: {
      user: { select: { id: true, name: true, username: true } },
    },
  },
  messages: {
    orderBy: { createdAt: 'asc' as const },
    include: MESSAGE_FULL_INCLUDE,
  },
} as const;

export const ANNOUNCEMENT_FULL_INCLUDE = {
  class: { select: { id: true, name: true, status: true } },
  ownerTutor: { select: { id: true, name: true, username: true } },
  recipients: {
    orderBy: { createdAt: 'asc' as const },
    include: {
      recipientUser: { select: { id: true, name: true, username: true } },
    },
  },
} as const;

export async function findClassWithEnrollments(classId: string) {
  return prisma.class.findUnique({
    where: { id: classId },
    select: {
      id: true,
      ownerTutorId: true,
      name: true,
      status: true,
      enrollments: {
        where: { status: 'ACTIVE' },
        select: {
          id: true,
          studentProfileId: true,
          studentProfile: {
            select: {
              id: true,
              fullName: true,
              userId: true,
            },
          },
        },
      },
    },
  });
}

export async function findEnrollmentForChat(enrollmentId: string) {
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

export async function findParentLinkForChat(parentLinkId: string) {
  return prisma.parentLink.findUnique({
    where: { id: parentLinkId },
    select: {
      id: true,
      parentUserId: true,
      ownerTutorId: true,
      classId: true,
      enrollmentId: true,
      studentProfileId: true,
      status: true,
      class: { select: { id: true, name: true, status: true } },
      enrollment: { select: { id: true, status: true } },
      studentProfile: { select: { id: true, fullName: true, userId: true } },
    },
  });
}

export async function findExistingThread(params: {
  threadType: ChatThreadType;
  ownerTutorId: string;
  classId: string | null;
  enrollmentId: string | null;
  parentLinkId: string | null;
}) {
  return prisma.chatThread.findFirst({
    where: {
      threadType: params.threadType,
      ownerTutorId: params.ownerTutorId,
      classId: params.classId,
      enrollmentId: params.enrollmentId,
      parentLinkId: params.parentLinkId,
    },
    include: THREAD_DETAIL_INCLUDE,
  });
}

export async function createOrSyncChatThreadTx(params: {
  existingThreadId?: string;
  threadType: ChatThreadType;
  ownerTutorId: string;
  classId: string | null;
  enrollmentId: string | null;
  parentLinkId: string | null;
  title: string;
  participants: Array<{ userId: string; role: 'TUTOR' | 'STUDENT' | 'PARENT' }>;
}) {
  return prisma.$transaction(async (tx) => {
    let threadId = params.existingThreadId;
    if (!threadId) {
      const created = await tx.chatThread.create({
        data: {
          threadType: params.threadType,
          ownerTutorId: params.ownerTutorId,
          classId: params.classId,
          enrollmentId: params.enrollmentId,
          parentLinkId: params.parentLinkId,
          title: params.title,
        },
      });
      threadId = created.id;
    }

    for (const part of params.participants) {
      await tx.chatParticipant.upsert({
        where: {
          threadId_userId: {
            threadId,
            userId: part.userId,
          },
        },
        create: {
          threadId,
          userId: part.userId,
          role: part.role,
        },
        update: {
          role: part.role,
        },
      });
    }

    const detail = await tx.chatThread.findUnique({
      where: { id: threadId },
      include: THREAD_DETAIL_INCLUDE,
    });
    return detail!;
  });
}

export async function findThreadsForUser(userId: string) {
  return prisma.chatThread.findMany({
    where: {
      OR: [
        { ownerTutorId: userId },
        { participants: { some: { userId } } },
      ],
    },
    include: THREAD_SUMMARY_INCLUDE,
    orderBy: [{ lastMessageAt: 'desc' }, { updatedAt: 'desc' }],
  });
}

export async function findThreadDetailById(threadId: string) {
  return prisma.chatThread.findUnique({
    where: { id: threadId },
    include: THREAD_DETAIL_INCLUDE,
  });
}

export async function createChatMessageTx(params: {
  threadId: string;
  senderUserId: string;
  senderRole: 'TUTOR' | 'STUDENT' | 'PARENT';
  messageType: ChatMessageType;
  body: string | null;
  attachmentId: string | null;
  durationSeconds: number | null;
  callRoomUrl: string | null;
  replyToMessageId: string | null;
  previewText: string;
}) {
  const now = new Date();
  return prisma.$transaction(async (tx) => {
    const created = await tx.chatMessage.create({
      data: {
        threadId: params.threadId,
        senderUserId: params.senderUserId,
        senderRole: params.senderRole,
        messageType: params.messageType,
        body: params.body,
        durationSeconds: params.durationSeconds,
        callRoomUrl: params.callRoomUrl,
        replyToMessageId: params.replyToMessageId,
      },
    });

    if (params.attachmentId) {
      await bindStagedChatAttachmentTx(tx, {
        stagingId: params.attachmentId,
        uploadedById: params.senderUserId,
        chatMessageId: created.id,
      });
    }

    await tx.chatThread.update({
      where: { id: params.threadId },
      data: {
        lastMessageAt: now,
        lastMessagePreview: params.previewText.slice(0, 140),
      },
    });

    await tx.chatParticipant.updateMany({
      where: {
        threadId: params.threadId,
        userId: params.senderUserId,
      },
      data: {
        lastReadAt: now,
        lastSeenAt: now,
        typingUntil: null,
      },
    });

    const full = await tx.chatMessage.findUnique({
      where: { id: created.id },
      include: MESSAGE_FULL_INCLUDE,
    });
    return full!;
  });
}

export async function findMessageWithThread(messageId: string) {
  return prisma.chatMessage.findUnique({
    where: { id: messageId },
    include: {
      ...MESSAGE_FULL_INCLUDE,
      thread: {
        include: {
          class: { select: { id: true, name: true, status: true } },
          participants: {
            include: {
              user: { select: { id: true, name: true, username: true } },
            },
          },
        },
      },
    },
  });
}

export async function updateMessageBodyRecord(messageId: string, body: string) {
  return prisma.chatMessage.update({
    where: { id: messageId },
    data: {
      body,
      editedAt: new Date(),
    },
    include: MESSAGE_FULL_INCLUDE,
  });
}

export async function revokeMessageRecord(messageId: string, actorUserId: string) {
  return prisma.$transaction(async (tx) => {
    const updated = await tx.chatMessage.update({
      where: { id: messageId },
      data: {
        isRevoked: true,
        isPinned: false,
      },
      include: MESSAGE_FULL_INCLUDE,
    });

    await tx.auditEvent.create({
      data: {
        actorUserId,
        module: 'notifications',
        action: 'CHAT_MESSAGE_REVOKED',
        targetType: 'ChatMessage',
        targetId: messageId,
      },
    });

    return updated;
  });
}

export async function togglePinMessageRecord(messageId: string, nextPinned: boolean) {
  return prisma.chatMessage.update({
    where: { id: messageId },
    data: { isPinned: nextPinned },
    include: MESSAGE_FULL_INCLUDE,
  });
}

export async function updateParticipantThreadState(params: {
  threadId: string;
  userId: string;
  role: 'TUTOR' | 'STUDENT' | 'PARENT';
  markRead?: boolean;
  isTyping?: boolean;
  isMuted?: boolean;
}) {
  const now = new Date();
  const typingUntil =
    params.isTyping === undefined
      ? undefined
      : params.isTyping
        ? new Date(now.getTime() + 10_000)
        : null;

  return prisma.chatParticipant.upsert({
    where: {
      threadId_userId: {
        threadId: params.threadId,
        userId: params.userId,
      },
    },
    create: {
      threadId: params.threadId,
      userId: params.userId,
      role: params.role,
      lastSeenAt: now,
      lastReadAt: params.markRead ? now : null,
      typingUntil: typingUntil ?? null,
      isMuted: params.isMuted ?? false,
    },
    update: {
      lastSeenAt: now,
      ...(params.markRead ? { lastReadAt: now } : {}),
      ...(typingUntil !== undefined ? { typingUntil } : {}),
      ...(params.isMuted !== undefined ? { isMuted: params.isMuted } : {}),
    },
  });
}

export async function searchMessagesInThreads(
  threadIds: string[],
  query: string,
) {
  if (threadIds.length === 0) return [];
  return prisma.chatMessage.findMany({
    where: {
      threadId: { in: threadIds },
      isRevoked: false,
      body: {
        contains: query,
        mode: 'insensitive',
      },
    },
    include: {
      ...MESSAGE_FULL_INCLUDE,
      thread: {
        select: {
          participants: {
            select: {
              userId: true,
              lastReadAt: true,
            },
          },
        },
      },
    },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
}

export async function createAnnouncementTx(params: {
  ownerTutorId: string;
  classId: string;
  scope: AnnouncementScope;
  title: string;
  content: string;
  isPinned: boolean;
  recipients: Array<{ userId: string; role: 'STUDENT' | 'PARENT' }>;
}) {
  return prisma.$transaction(async (tx) => {
    const created = await tx.announcement.create({
      data: {
        ownerTutorId: params.ownerTutorId,
        classId: params.classId,
        scope: params.scope,
        title: params.title,
        content: params.content,
        isPinned: params.isPinned,
      },
    });

    for (const rec of params.recipients) {
      await tx.announcementRecipient.upsert({
        where: {
          announcementId_recipientUserId: {
            announcementId: created.id,
            recipientUserId: rec.userId,
          },
        },
        create: {
          announcementId: created.id,
          recipientUserId: rec.userId,
          recipientRole: rec.role,
        },
        update: {},
      });
    }

    await tx.auditEvent.create({
      data: {
        actorUserId: params.ownerTutorId,
        module: 'notifications',
        action: 'ANNOUNCEMENT_CREATED',
        targetType: 'Announcement',
        targetId: created.id,
        metadata: {
          classId: params.classId,
          scope: params.scope,
          recipientCount: params.recipients.length,
        },
      },
    });

    const full = await tx.announcement.findUnique({
      where: { id: created.id },
      include: ANNOUNCEMENT_FULL_INCLUDE,
    });
    return full!;
  });
}

export async function findTutorAnnouncements(
  ownerTutorId: string,
  classId?: string,
) {
  return prisma.announcement.findMany({
    where: {
      ownerTutorId,
      ...(classId ? { classId } : {}),
    },
    include: ANNOUNCEMENT_FULL_INCLUDE,
    orderBy: [{ isPinned: 'desc' }, { createdAt: 'desc' }],
  });
}

export async function findRecipientAnnouncements(
  recipientUserId: string,
  allowedClassIds: string[],
  classId?: string,
) {
  if (allowedClassIds.length === 0) return [];
  const targetClasses = classId
    ? allowedClassIds.includes(classId)
      ? [classId]
      : []
    : allowedClassIds;
  if (targetClasses.length === 0) return [];

  return prisma.announcement.findMany({
    where: {
      classId: { in: targetClasses },
      recipients: {
        some: {
          recipientUserId,
        },
      },
    },
    include: ANNOUNCEMENT_FULL_INCLUDE,
    orderBy: [{ isPinned: 'desc' }, { createdAt: 'desc' }],
  });
}

export async function findAnnouncementById(announcementId: string) {
  return prisma.announcement.findUnique({
    where: { id: announcementId },
    include: ANNOUNCEMENT_FULL_INCLUDE,
  });
}

export async function togglePinAnnouncementRecord(
  announcementId: string,
  nextPinned: boolean,
) {
  return prisma.announcement.update({
    where: { id: announcementId },
    data: { isPinned: nextPinned },
    include: ANNOUNCEMENT_FULL_INCLUDE,
  });
}

export async function markAnnouncementReadRecord(
  announcementId: string,
  recipientUserId: string,
) {
  const now = new Date();
  await prisma.announcementRecipient.updateMany({
    where: {
      announcementId,
      recipientUserId,
      readAt: null,
    },
    data: {
      readAt: now,
    },
  });
}

export async function findOrCreateNotificationPreference(userId: string) {
  const existing = await prisma.notificationPreference.findUnique({
    where: { userId },
  });
  if (existing) return existing;
  return prisma.notificationPreference.create({
    data: {
      userId,
      inAppEnabled: true,
      emailDigestEnabled: false,
      mutedCategories: [],
    },
  });
}

export async function updateNotificationPreferenceRecord(
  userId: string,
  data: {
    inAppEnabled?: boolean;
    emailDigestEnabled?: boolean;
    mutedCategories?: string[];
    quietHoursStart?: string | null;
    quietHoursEnd?: string | null;
  },
) {
  return prisma.notificationPreference.upsert({
    where: { userId },
    create: {
      userId,
      inAppEnabled: data.inAppEnabled ?? true,
      emailDigestEnabled: data.emailDigestEnabled ?? false,
      mutedCategories: data.mutedCategories ?? [],
      quietHoursStart: data.quietHoursStart ?? null,
      quietHoursEnd: data.quietHoursEnd ?? null,
    },
    update: {
      ...(data.inAppEnabled !== undefined
        ? { inAppEnabled: data.inAppEnabled }
        : {}),
      ...(data.emailDigestEnabled !== undefined
        ? { emailDigestEnabled: data.emailDigestEnabled }
        : {}),
      ...(data.mutedCategories !== undefined
        ? { mutedCategories: data.mutedCategories }
        : {}),
      ...(data.quietHoursStart !== undefined
        ? { quietHoursStart: data.quietHoursStart }
        : {}),
      ...(data.quietHoursEnd !== undefined
        ? { quietHoursEnd: data.quietHoursEnd }
        : {}),
    },
  });
}

export async function upsertDedupedNotification(params: {
  recipientUserId: string;
  category: NotificationCategory;
  dedupeKey: string;
  title: string;
  body: string;
  actionHref?: string | null;
  classId?: string | null;
  studentProfileId?: string | null;
}): Promise<boolean> {
  const existing = await prisma.notification.findUnique({
    where: {
      recipientUserId_dedupeKey: {
        recipientUserId: params.recipientUserId,
        dedupeKey: params.dedupeKey,
      },
    },
    select: { id: true },
  });
  if (existing) {
    return false;
  }

  await prisma.notification.create({
    data: {
      recipientUserId: params.recipientUserId,
      category: params.category,
      dedupeKey: params.dedupeKey,
      title: params.title,
      body: params.body,
      actionHref: params.actionHref ?? null,
      classId: params.classId ?? null,
      studentProfileId: params.studentProfileId ?? null,
      isRead: false,
    },
  });
  return true;
}

export async function findNotificationsForUser(userId: string) {
  return prisma.notification.findMany({
    where: { recipientUserId: userId },
    orderBy: { createdAt: 'desc' },
    take: 100,
  });
}

export async function countUnreadNotificationsForUser(
  userId: string,
): Promise<number> {
  return prisma.notification.count({
    where: {
      recipientUserId: userId,
      isRead: false,
    },
  });
}

export async function findNotificationById(notificationId: string) {
  return prisma.notification.findUnique({
    where: { id: notificationId },
  });
}

export async function markNotificationReadRecord(notificationId: string) {
  return prisma.notification.update({
    where: { id: notificationId },
    data: {
      isRead: true,
      readAt: new Date(),
    },
  });
}

export async function markAllNotificationsReadForUser(
  userId: string,
): Promise<number> {
  const res = await prisma.notification.updateMany({
    where: {
      recipientUserId: userId,
      isRead: false,
    },
    data: {
      isRead: true,
      readAt: new Date(),
    },
  });
  return res.count;
}

export async function findPendingOutboxBatch(limit = 50) {
  return prisma.outboxEvent.findMany({
    where: { status: 'PENDING' },
    orderBy: { createdAt: 'asc' },
    take: limit,
  });
}

export async function markOutboxProcessed(eventId: string) {
  try {
    return await prisma.outboxEvent.update({
      where: { id: eventId },
      data: {
        status: 'PROCESSED',
        processedAt: new Date(),
        attempts: { increment: 1 },
        lastError: null,
      },
    });
  } catch (err: unknown) {
    if (err && typeof err === 'object' && (err as { code?: string }).code === 'P2025') {
      return null;
    }
    throw err;
  }
}

export async function markOutboxFailed(eventId: string, errorMessage: string) {
  try {
    return await prisma.outboxEvent.update({
      where: { id: eventId },
      data: {
        attempts: { increment: 1 },
        lastError: errorMessage.slice(0, 1000),
      },
    });
  } catch (err: unknown) {
    if (err && typeof err === 'object' && (err as { code?: string }).code === 'P2025') {
      return null;
    }
    throw err;
  }
}
