import 'server-only';

import { prisma } from '@/lib/db/prisma';
import type { UserDTO } from '@/modules/accounts/contracts/auth-contract';
import {
  getActiveParentLinksForEnrollment,
  getActiveParentLinksForParentUser,
} from '@/modules/parents/public-api';
import type {
  ChatMessageDTO,
  ChatParticipantDTO,
  ChatReplyPreviewDTO,
  ChatThreadDetailDTO,
  ChatThreadSummaryDTO,
  CreateOrGetChatThreadInput,
  EditChatMessageInput,
  SendChatMessageInput,
  UpdateThreadStateInput,
} from '../contracts/notification-contract';
import {
  assertSafeHttpsCallUrl,
  canNotification,
} from '../lib/authorization';
import { NotificationDomainError } from '../lib/errors';
import * as repo from '../repositories/notification-repository';
import {
  assertNotificationZod,
  CreateOrGetChatThreadSchema,
  EditChatMessageSchema,
  SendChatMessageSchema,
  UpdateThreadStateSchema,
} from '../validators/notification-validators';
import { toChatAttachmentDTO } from './attachment-service';

const ONLINE_WINDOW_MS = 90_000;

export async function verifyLiveThreadAccess(
  actor: UserDTO,
  thread: {
    id: string;
    ownerTutorId: string;
    classId: string | null;
    enrollmentId: string | null;
    parentLinkId: string | null;
    class?: { status: string } | null;
    participants: Array<{ userId: string; role: string }>;
  },
): Promise<'TUTOR' | 'STUDENT' | 'PARENT'> {
  if (thread.class && thread.class.status !== 'ACTIVE') {
    throw new NotificationDomainError('FORBIDDEN');
  }

  if (actor.roles.includes('tutor') && thread.ownerTutorId === actor.id) {
    if (thread.enrollmentId) {
      const enr = await repo.findEnrollmentForChat(thread.enrollmentId);
      if (!enr || enr.status !== 'ACTIVE') {
        throw new NotificationDomainError('FORBIDDEN');
      }
    }
    return 'TUTOR';
  }

  const participant = thread.participants.find((p) => p.userId === actor.id);
  if (!participant) {
    throw new NotificationDomainError('FORBIDDEN');
  }

  if (participant.role === 'PARENT') {
    if (!actor.roles.includes('parent')) {
      throw new NotificationDomainError('PARENT_LINK_INACTIVE');
    }
    const activeLinks = await getActiveParentLinksForParentUser(actor.id);
    const hasMatch = activeLinks.some((link) => {
      if (thread.parentLinkId) return link.parentLinkId === thread.parentLinkId;
      if (thread.enrollmentId) return link.enrollmentId === thread.enrollmentId;
      if (thread.classId) return link.classId === thread.classId;
      return false;
    });
    if (
      !hasMatch ||
      !canNotification(actor, 'THREAD_ACCESS', {
        ownerTutorId: thread.ownerTutorId,
        isParticipant: true,
        hasLiveRelationship: true,
      })
    ) {
      throw new NotificationDomainError('PARENT_LINK_INACTIVE');
    }
    return 'PARENT';
  }

  if (participant.role === 'STUDENT') {
    if (!actor.roles.includes('student')) {
      throw new NotificationDomainError('FORBIDDEN');
    }
    const activeEnrollment = await prisma.enrollment.findFirst({
      where: {
        status: 'ACTIVE',
        class: { status: 'ACTIVE' },
        studentProfile: { userId: actor.id },
        ...(thread.enrollmentId ? { id: thread.enrollmentId } : {}),
        ...(thread.classId ? { classId: thread.classId } : {}),
      },
      select: { id: true },
    });
    if (
      !activeEnrollment ||
      !canNotification(actor, 'THREAD_ACCESS', {
        ownerTutorId: thread.ownerTutorId,
        isParticipant: true,
        hasLiveRelationship: true,
      })
    ) {
      throw new NotificationDomainError('FORBIDDEN');
    }
    return 'STUDENT';
  }

  throw new NotificationDomainError('FORBIDDEN');
}

function mapParticipantsDTO(
  participants: Array<{
    userId: string;
    role: string;
    lastReadAt: Date | null;
    lastSeenAt: Date | null;
    typingUntil: Date | null;
    user: { name: string | null; username: string | null };
  }>,
  nowMs = Date.now(),
): ChatParticipantDTO[] {
  return participants.map((p) => ({
    userId: p.userId,
    displayName: p.user.name ?? p.user.username ?? 'User',
    role:
      p.role === 'TUTOR' ? 'TUTOR' : p.role === 'PARENT' ? 'PARENT' : 'STUDENT',
    isOnline: Boolean(
      p.lastSeenAt && nowMs - p.lastSeenAt.getTime() <= ONLINE_WINDOW_MS,
    ),
    isTyping: Boolean(p.typingUntil && p.typingUntil.getTime() >= nowMs),
    lastReadAt: p.lastReadAt ? p.lastReadAt.toISOString() : null,
  }));
}

function mapMessageDTO(
  msg: NonNullable<
    Awaited<ReturnType<typeof repo.findThreadDetailById>>
  >['messages'][number],
  participants: Array<{ userId: string; lastReadAt: Date | null }>,
): ChatMessageDTO {
  const readByUserIds = participants
    .filter(
      (p) =>
        p.userId === msg.senderUserId ||
        Boolean(p.lastReadAt && p.lastReadAt.getTime() >= msg.createdAt.getTime()),
    )
    .map((p) => p.userId);

  let replyTo: ChatReplyPreviewDTO | null = null;
  if (msg.replyToMessage) {
    replyTo = {
      id: msg.replyToMessage.id,
      senderName:
        msg.replyToMessage.sender.name ??
        msg.replyToMessage.sender.username ??
        'User',
      messageType: msg.replyToMessage.messageType,
      bodyPreview: msg.replyToMessage.isRevoked
        ? ''
        : (msg.replyToMessage.body ?? '').slice(0, 100),
      isRevoked: msg.replyToMessage.isRevoked,
    };
  }

  const redacted = msg.isRevoked === true;

  return {
    id: msg.id,
    threadId: msg.threadId,
    senderUserId: msg.senderUserId,
    senderName: msg.sender.name ?? msg.sender.username ?? 'User',
    senderRole:
      msg.senderRole === 'TUTOR'
        ? 'TUTOR'
        : msg.senderRole === 'PARENT'
          ? 'PARENT'
          : 'STUDENT',
    messageType: msg.messageType,
    body: redacted ? null : msg.body ?? null,
    attachment:
      redacted || !msg.attachment ? null : toChatAttachmentDTO(msg.attachment),
    durationSeconds: redacted ? null : msg.durationSeconds ?? null,
    callRoomUrl: redacted ? null : msg.callRoomUrl ?? null,
    replyTo,
    isPinned: redacted ? false : msg.isPinned,
    isRevoked: redacted,
    editedAt: msg.editedAt ? msg.editedAt.toISOString() : null,
    readByUserIds,
    createdAt: msg.createdAt.toISOString(),
  };
}

function mapThreadSummaryDTO(
  row: Awaited<ReturnType<typeof repo.findThreadsForUser>>[number],
  viewerUserId: string,
): ChatThreadSummaryDTO {
  const myPart = row.participants.find((p) => p.userId === viewerUserId) ?? null;
  const lastReadMs = myPart?.lastReadAt ? myPart.lastReadAt.getTime() : 0;

  const unreadCount = row.messages.filter(
    (m) =>
      !m.isRevoked &&
      m.senderUserId !== viewerUserId &&
      m.createdAt.getTime() > lastReadMs,
  ).length;

  const pinnedMessagesCount = row.messages.filter(
    (m) => !m.isRevoked && m.isPinned,
  ).length;

  return {
    id: row.id,
    threadType: row.threadType,
    title: row.title,
    classId: row.classId ?? null,
    className: row.class?.name ?? null,
    enrollmentId: row.enrollmentId ?? null,
    isMuted: myPart?.isMuted ?? false,
    unreadCount,
    pinnedMessagesCount,
    participants: mapParticipantsDTO(row.participants),
    lastMessagePreview: row.lastMessagePreview ?? null,
    lastMessageAt: row.lastMessageAt ? row.lastMessageAt.toISOString() : null,
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapThreadDetailDTO(
  row: NonNullable<Awaited<ReturnType<typeof repo.findThreadDetailById>>>,
  viewerUserId: string,
): ChatThreadDetailDTO {
  const summary = mapThreadSummaryDTO(
    {
      ...row,
      messages: row.messages.map((m) => ({
        id: m.id,
        senderUserId: m.senderUserId,
        isPinned: m.isPinned,
        isRevoked: m.isRevoked,
        createdAt: m.createdAt,
      })),
    },
    viewerUserId,
  );

  const mappedMessages = row.messages.map((m) =>
    mapMessageDTO(m, row.participants),
  );
  const pinnedMessages = mappedMessages.filter(
    (m) => m.isPinned && !m.isRevoked,
  );

  return {
    ...summary,
    messages: mappedMessages,
    pinnedMessages,
  };
}

export async function createOrGetChatThread(
  actor: UserDTO,
  rawInput: CreateOrGetChatThreadInput,
): Promise<ChatThreadDetailDTO> {
  const input = assertNotificationZod(CreateOrGetChatThreadSchema, rawInput);

  if (input.threadType === 'CLASS_GROUP') {
    const cls = await repo.findClassWithEnrollments(input.classId!);
    if (!cls) {
      throw new NotificationDomainError('CLASS_NOT_FOUND');
    }
    if (cls.status !== 'ACTIVE') {
      throw new NotificationDomainError('FORBIDDEN');
    }

    const isTutorOwner =
      actor.roles.includes('tutor') && cls.ownerTutorId === actor.id;
    const isEnrolledStudent =
      actor.roles.includes('student') &&
      cls.enrollments.some((e) => e.studentProfile.userId === actor.id);

    if (!isTutorOwner && !isEnrolledStudent) {
      throw new NotificationDomainError('FORBIDDEN');
    }

    const participants: Array<{
      userId: string;
      role: 'TUTOR' | 'STUDENT' | 'PARENT';
    }> = [{ userId: cls.ownerTutorId, role: 'TUTOR' }];

    for (const enr of cls.enrollments) {
      if (enr.studentProfile.userId) {
        participants.push({
          userId: enr.studentProfile.userId,
          role: 'STUDENT',
        });
      }
    }

    const existing = await repo.findExistingThread({
      threadType: 'CLASS_GROUP',
      ownerTutorId: cls.ownerTutorId,
      classId: cls.id,
      enrollmentId: null,
      parentLinkId: null,
    });

    const synced = await repo.createOrSyncChatThreadTx({
      existingThreadId: existing?.id,
      threadType: 'CLASS_GROUP',
      ownerTutorId: cls.ownerTutorId,
      classId: cls.id,
      enrollmentId: null,
      parentLinkId: null,
      title: `${cls.name} — Class Chat`,
      participants,
    });

    return mapThreadDetailDTO(synced, actor.id);
  }

  if (input.threadType === 'DIRECT_TUTOR_STUDENT') {
    const enr = await repo.findEnrollmentForChat(input.enrollmentId!);
    if (!enr) {
      throw new NotificationDomainError('ENROLLMENT_NOT_FOUND');
    }
    if (enr.status !== 'ACTIVE' || enr.class.status !== 'ACTIVE') {
      throw new NotificationDomainError('FORBIDDEN');
    }
    if (!enr.studentProfile.userId) {
      throw new NotificationDomainError('VALIDATION_ERROR', {
        enrollmentId: 'STUDENT_HAS_NO_USER_ACCOUNT',
      });
    }

    const isTutor =
      actor.roles.includes('tutor') && enr.ownerTutorId === actor.id;
    const isStudent =
      actor.roles.includes('student') &&
      enr.studentProfile.userId === actor.id;
    if (!isTutor && !isStudent) {
      throw new NotificationDomainError('FORBIDDEN');
    }

    const existing = await repo.findExistingThread({
      threadType: 'DIRECT_TUTOR_STUDENT',
      ownerTutorId: enr.ownerTutorId,
      classId: enr.classId,
      enrollmentId: enr.id,
      parentLinkId: null,
    });

    const synced = await repo.createOrSyncChatThreadTx({
      existingThreadId: existing?.id,
      threadType: 'DIRECT_TUTOR_STUDENT',
      ownerTutorId: enr.ownerTutorId,
      classId: enr.classId,
      enrollmentId: enr.id,
      parentLinkId: null,
      title: `${enr.studentProfile.fullName} — ${enr.class.name}`,
      participants: [
        { userId: enr.ownerTutorId, role: 'TUTOR' },
        { userId: enr.studentProfile.userId, role: 'STUDENT' },
      ],
    });

    return mapThreadDetailDTO(synced, actor.id);
  }

  if (input.threadType === 'DIRECT_TUTOR_PARENT') {
    let resolvedLinkId: string | null = input.parentLinkId ?? null;
    let parentUserId: string;
    let ownerTutorId: string;
    let classId: string;
    let className: string;
    let enrollmentId: string;
    let studentName: string;

    if (resolvedLinkId) {
      const link = await repo.findParentLinkForChat(resolvedLinkId);
      if (!link) {
        throw new NotificationDomainError('PARENT_LINK_INACTIVE');
      }
      if (
        link.status !== 'ACTIVE' ||
        link.enrollment.status !== 'ACTIVE' ||
        link.class.status !== 'ACTIVE'
      ) {
        throw new NotificationDomainError('PARENT_LINK_INACTIVE');
      }
      parentUserId = link.parentUserId;
      ownerTutorId = link.ownerTutorId;
      classId = link.classId;
      className = link.class.name;
      enrollmentId = link.enrollmentId;
      studentName = link.studentProfile.fullName;
    } else {
      const enr = await repo.findEnrollmentForChat(input.enrollmentId!);
      if (!enr) {
        throw new NotificationDomainError('ENROLLMENT_NOT_FOUND');
      }
      if (enr.status !== 'ACTIVE' || enr.class.status !== 'ACTIVE') {
        throw new NotificationDomainError('FORBIDDEN');
      }
      const activeLinks = await getActiveParentLinksForEnrollment(enr.id);
      const chosen = actor.roles.includes('parent')
        ? activeLinks.find((l) => l.parentUserId === actor.id)
        : activeLinks[0];
      if (!chosen) {
        throw new NotificationDomainError('PARENT_LINK_INACTIVE');
      }
      resolvedLinkId = chosen.parentLinkId;
      parentUserId = chosen.parentUserId;
      ownerTutorId = chosen.ownerTutorId;
      classId = chosen.classId;
      className = enr.class.name;
      enrollmentId = enr.id;
      studentName = chosen.studentName;
    }

    const isTutor = actor.roles.includes('tutor') && ownerTutorId === actor.id;
    const isParent =
      actor.roles.includes('parent') && parentUserId === actor.id;
    if (!isTutor && !isParent) {
      throw new NotificationDomainError('FORBIDDEN');
    }

    const existing = await repo.findExistingThread({
      threadType: 'DIRECT_TUTOR_PARENT',
      ownerTutorId,
      classId,
      enrollmentId,
      parentLinkId: resolvedLinkId,
    });

    const synced = await repo.createOrSyncChatThreadTx({
      existingThreadId: existing?.id,
      threadType: 'DIRECT_TUTOR_PARENT',
      ownerTutorId,
      classId,
      enrollmentId,
      parentLinkId: resolvedLinkId,
      title: `Parent (${studentName}) — ${className}`,
      participants: [
        { userId: ownerTutorId, role: 'TUTOR' },
        { userId: parentUserId, role: 'PARENT' },
      ],
    });

    return mapThreadDetailDTO(synced, actor.id);
  }

  // TRIAD_GROUP: Tutor + Student (if has account) + Active Linked Parent(s)
  const targetEnrollmentId = input.enrollmentId ?? null;
  let enrId = targetEnrollmentId;
  if (!enrId && input.parentLinkId) {
    const link = await repo.findParentLinkForChat(input.parentLinkId);
    if (!link) throw new NotificationDomainError('PARENT_LINK_INACTIVE');
    enrId = link.enrollmentId;
  }
  const enr = await repo.findEnrollmentForChat(enrId!);
  if (!enr) {
    throw new NotificationDomainError('ENROLLMENT_NOT_FOUND');
  }
  if (enr.status !== 'ACTIVE' || enr.class.status !== 'ACTIVE') {
    throw new NotificationDomainError('FORBIDDEN');
  }

  const activeParentLinks = await getActiveParentLinksForEnrollment(enr.id);
  if (activeParentLinks.length === 0) {
    throw new NotificationDomainError('PARENT_LINK_INACTIVE');
  }

  const isTutor =
    actor.roles.includes('tutor') && enr.ownerTutorId === actor.id;
  const isStudent =
    actor.roles.includes('student') && enr.studentProfile.userId === actor.id;
  const isParent =
    actor.roles.includes('parent') &&
    activeParentLinks.some((l) => l.parentUserId === actor.id);

  if (!isTutor && !isStudent && !isParent) {
    throw new NotificationDomainError('FORBIDDEN');
  }

  const participants: Array<{
    userId: string;
    role: 'TUTOR' | 'STUDENT' | 'PARENT';
  }> = [{ userId: enr.ownerTutorId, role: 'TUTOR' }];

  if (enr.studentProfile.userId) {
    participants.push({
      userId: enr.studentProfile.userId,
      role: 'STUDENT',
    });
  }
  for (const pl of activeParentLinks) {
    participants.push({
      userId: pl.parentUserId,
      role: 'PARENT',
    });
  }

  const existing = await repo.findExistingThread({
    threadType: 'TRIAD_GROUP',
    ownerTutorId: enr.ownerTutorId,
    classId: enr.classId,
    enrollmentId: enr.id,
    parentLinkId: null,
  });

  const synced = await repo.createOrSyncChatThreadTx({
    existingThreadId: existing?.id,
    threadType: 'TRIAD_GROUP',
    ownerTutorId: enr.ownerTutorId,
    classId: enr.classId,
    enrollmentId: enr.id,
    parentLinkId: null,
    title: `Triad (${enr.studentProfile.fullName}) — ${enr.class.name}`,
    participants,
  });

  return mapThreadDetailDTO(synced, actor.id);
}

export async function listChatThreads(
  actor: UserDTO,
): Promise<ChatThreadSummaryDTO[]> {
  const rows = await repo.findThreadsForUser(actor.id);
  const accessible: ChatThreadSummaryDTO[] = [];

  for (const row of rows) {
    try {
      await verifyLiveThreadAccess(actor, row);
      accessible.push(mapThreadSummaryDTO(row, actor.id));
    } catch {
      // Exclude threads whose Enrollment or ParentLink is no longer active
    }
  }

  return accessible;
}

export async function getChatThreadDetail(
  actor: UserDTO,
  threadId: string,
): Promise<ChatThreadDetailDTO | null> {
  const thread = await repo.findThreadDetailById(threadId);
  if (!thread) {
    return null;
  }

  const role = await verifyLiveThreadAccess(actor, thread);
  await repo.updateParticipantThreadState({
    threadId: thread.id,
    userId: actor.id,
    role,
    markRead: true,
  });

  const refreshed = await repo.findThreadDetailById(thread.id);
  return refreshed ? mapThreadDetailDTO(refreshed, actor.id) : null;
}

export async function sendChatMessage(
  actor: UserDTO,
  threadId: string,
  rawInput: SendChatMessageInput,
): Promise<ChatMessageDTO> {
  const thread = await repo.findThreadDetailById(threadId);
  if (!thread) {
    throw new NotificationDomainError('THREAD_NOT_FOUND');
  }

  const senderRole = await verifyLiveThreadAccess(actor, thread);
  const input = assertNotificationZod(SendChatMessageSchema, rawInput);
  const messageType = input.messageType ?? 'TEXT';

  let safeCallUrl: string | null = null;
  if (messageType === 'CALL_LINK' && input.callRoomUrl) {
    safeCallUrl = assertSafeHttpsCallUrl(input.callRoomUrl);
  }

  if (input.replyToMessageId) {
    const replied = thread.messages.find((m) => m.id === input.replyToMessageId);
    if (!replied) {
      throw new NotificationDomainError('MESSAGE_NOT_FOUND', {
        replyToMessageId: 'REPLY_TARGET_NOT_IN_THREAD',
      });
    }
  }

  const previewText =
    input.body?.trim() ||
    (messageType === 'VOICE_NOTE'
      ? '[Voice note]'
      : messageType === 'CALL_LINK'
        ? '[Call link]'
        : messageType === 'IMAGE'
          ? '[Image]'
          : '[Attachment]');

  const created = await repo.createChatMessageTx({
    threadId: thread.id,
    senderUserId: actor.id,
    senderRole,
    messageType,
    body: input.body?.trim() ?? null,
    attachmentId: input.attachmentId ?? null,
    durationSeconds:
      messageType === 'VOICE_NOTE' ? input.durationSeconds ?? null : null,
    callRoomUrl: safeCallUrl,
    replyToMessageId: input.replyToMessageId ?? null,
    previewText,
  });

  const refreshedThread = await repo.findThreadDetailById(thread.id);
  return mapMessageDTO(
    created,
    refreshedThread?.participants ?? thread.participants,
  );
}

export async function editChatMessage(
  actor: UserDTO,
  messageId: string,
  rawInput: EditChatMessageInput,
): Promise<ChatMessageDTO> {
  const existing = await repo.findMessageWithThread(messageId);
  if (!existing) {
    throw new NotificationDomainError('MESSAGE_NOT_FOUND');
  }
  if (existing.isRevoked) {
    throw new NotificationDomainError('MESSAGE_ALREADY_REVOKED');
  }

  await verifyLiveThreadAccess(actor, existing.thread);

  if (
    !canNotification(actor, 'MESSAGE_EDIT_OR_REVOKE', {
      ownerTutorId: existing.thread.ownerTutorId,
      senderUserId: existing.senderUserId,
      hasLiveRelationship: true,
    })
  ) {
    throw new NotificationDomainError('FORBIDDEN');
  }

  const input = assertNotificationZod(EditChatMessageSchema, rawInput);
  const updated = await repo.updateMessageBodyRecord(existing.id, input.body);
  return mapMessageDTO(updated, existing.thread.participants);
}

export async function revokeChatMessage(
  actor: UserDTO,
  messageId: string,
): Promise<ChatMessageDTO> {
  const existing = await repo.findMessageWithThread(messageId);
  if (!existing) {
    throw new NotificationDomainError('MESSAGE_NOT_FOUND');
  }
  if (existing.isRevoked) {
    throw new NotificationDomainError('MESSAGE_ALREADY_REVOKED');
  }

  await verifyLiveThreadAccess(actor, existing.thread);

  const isSender = existing.senderUserId === actor.id;
  const isOwningTutor =
    actor.roles.includes('tutor') && existing.thread.ownerTutorId === actor.id;

  if (!isSender && !isOwningTutor) {
    throw new NotificationDomainError('FORBIDDEN');
  }

  const revoked = await repo.revokeMessageRecord(existing.id, actor.id);
  return mapMessageDTO(revoked, existing.thread.participants);
}

export async function togglePinChatMessage(
  actor: UserDTO,
  messageId: string,
): Promise<ChatMessageDTO> {
  const existing = await repo.findMessageWithThread(messageId);
  if (!existing) {
    throw new NotificationDomainError('MESSAGE_NOT_FOUND');
  }
  if (existing.isRevoked) {
    throw new NotificationDomainError('MESSAGE_ALREADY_REVOKED');
  }

  await verifyLiveThreadAccess(actor, existing.thread);

  if (
    !canNotification(actor, 'MESSAGE_PIN', {
      ownerTutorId: existing.thread.ownerTutorId,
      isParticipant: true,
      hasLiveRelationship: true,
    })
  ) {
    throw new NotificationDomainError('FORBIDDEN');
  }

  const updated = await repo.togglePinMessageRecord(
    existing.id,
    !existing.isPinned,
  );
  return mapMessageDTO(updated, existing.thread.participants);
}

export async function updateChatThreadState(
  actor: UserDTO,
  threadId: string,
  rawInput: UpdateThreadStateInput,
): Promise<{ threadId: string }> {
  const thread = await repo.findThreadDetailById(threadId);
  if (!thread) {
    throw new NotificationDomainError('THREAD_NOT_FOUND');
  }

  const role = await verifyLiveThreadAccess(actor, thread);
  const input = assertNotificationZod(UpdateThreadStateSchema, rawInput);

  await repo.updateParticipantThreadState({
    threadId: thread.id,
    userId: actor.id,
    role,
    markRead: input.markRead,
    isTyping: input.isTyping,
    isMuted: input.isMuted,
  });

  return { threadId: thread.id };
}

export async function searchChatMessages(
  actor: UserDTO,
  query: string,
  threadId?: string,
): Promise<ChatMessageDTO[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  let allowedThreadIds: string[] = [];
  if (threadId) {
    const thread = await repo.findThreadDetailById(threadId);
    if (!thread) {
      throw new NotificationDomainError('THREAD_NOT_FOUND');
    }
    await verifyLiveThreadAccess(actor, thread);
    allowedThreadIds = [thread.id];
  } else {
    const summaries = await listChatThreads(actor);
    allowedThreadIds = summaries.map((t) => t.id);
  }

  const found = await repo.searchMessagesInThreads(allowedThreadIds, trimmed);
  return found.map((m) => mapMessageDTO(m, m.thread.participants));
}
