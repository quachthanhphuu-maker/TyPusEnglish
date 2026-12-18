import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthStatus, UserDTO } from '@/modules/accounts/contracts/auth-contract';

vi.mock('server-only', () => ({}));

const storedChatObjects = new Map<string, Buffer>();

vi.mock('@/modules/files/server/storage-provider', async (importOriginal) => {
  const actual = await importOriginal<
    typeof import('@/modules/files/server/storage-provider')
  >();
  return {
    ...actual,
    getPrivateStorageProvider: () => ({
      driverName: 'local-private' as const,
      putObject: async ({ objectKey, body }: any) => {
        const buf = Buffer.from(body);
        storedChatObjects.set(objectKey, buf);
        return { objectKey, sizeBytes: buf.byteLength };
      },
      readObject: async (objectKey: string) => {
        const found = storedChatObjects.get(objectKey);
        if (!found) throw new Error('OBJECT_NOT_FOUND');
        return found;
      },
      deleteObject: async (objectKey: string) => {
        storedChatObjects.delete(objectKey);
      },
    }),
  };
});

function createInMemoryNotificationsDb() {
  let seq = 7000;
  const nextId = (prefix: string) => `${prefix}_${++seq}`;

  const users = new Map<string, any>();
  const classes = new Map<string, any>();
  const profiles = new Map<string, any>();
  const enrollments = new Map<string, any>();
  const parentLinks = new Map<string, any>();

  const lessons = new Map<string, any>();
  const assignments = new Map<string, any>();
  const submissions = new Map<string, any>();
  const reports = new Map<string, any>();
  const reportVersions = new Map<string, any>();
  const reportRecipients = new Map<string, any>();
  const tuitionCharges = new Map<string, any>();

  const chatUploadStagings = new Map<string, any>();
  const attachments = new Map<string, any>();
  const chatThreads = new Map<string, any>();
  const chatParticipants = new Map<string, any>();
  const chatMessages = new Map<string, any>();

  const announcements = new Map<string, any>();
  const announcementRecipients = new Map<string, any>();
  const notifications = new Map<string, any>();
  const notificationPreferences = new Map<string, any>();
  const outboxEvents = new Map<string, any>();
  const auditEvents: any[] = [];

  const hydrateMessage = (m: any): any => {
    if (!m) return null;
    const rep = m.replyToMessageId ? chatMessages.get(m.replyToMessageId) : null;
    const att =
      Array.from(attachments.values()).find((a) => a.chatMessageId === m.id) ??
      null;
    return {
      ...m,
      sender: users.get(m.senderUserId) ?? null,
      attachment: att,
      replyToMessage: rep
        ? { ...rep, sender: users.get(rep.senderUserId) ?? null }
        : null,
    };
  };

  const hydrateThread = (t: any, detail = true) => {
    if (!t) return null;
    const parts = Array.from(chatParticipants.values())
      .filter((p) => p.threadId === t.id)
      .map((p) => ({
        ...p,
        user: users.get(p.userId) ?? null,
      }));
    const msgs = Array.from(chatMessages.values())
      .filter((m) => m.threadId === t.id)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .map((m) => (detail ? hydrateMessage(m) : m));
    return {
      ...t,
      class: t.classId ? classes.get(t.classId) ?? null : null,
      participants: parts,
      messages: msgs,
    };
  };

  const hydrateAnnouncement = (a: any) => {
    if (!a) return null;
    const recs = Array.from(announcementRecipients.values())
      .filter((r) => r.announcementId === a.id)
      .map((r) => ({
        ...r,
        recipientUser: users.get(r.recipientUserId) ?? null,
      }));
    return {
      ...a,
      class: classes.get(a.classId) ?? null,
      ownerTutor: users.get(a.ownerTutorId) ?? null,
      recipients: recs,
    };
  };

  const prismaMock: any = {
    $transaction: async (fn: (tx: any) => Promise<any>) => fn(prismaMock),

    class: {
      findUnique: async ({ where }: any) => {
        const cls = classes.get(where.id);
        if (!cls) return null;
        const enrs = Array.from(enrollments.values())
          .filter((e) => e.classId === cls.id && e.status === 'ACTIVE')
          .map((e) => ({
            ...e,
            studentProfile: profiles.get(e.studentProfileId) ?? null,
          }));
        return { ...cls, enrollments: enrs };
      },
    },

    enrollment: {
      findUnique: async ({ where }: any) => {
        const e = enrollments.get(where.id);
        if (!e) return null;
        return {
          ...e,
          class: classes.get(e.classId) ?? null,
          studentProfile: profiles.get(e.studentProfileId) ?? null,
        };
      },
      findFirst: async ({ where }: any) => {
        const found = Array.from(enrollments.values()).find((e) => {
          if (where.status && e.status !== where.status) return false;
          if (where.id && e.id !== where.id) return false;
          if (where.classId && e.classId !== where.classId) return false;
          const cls = classes.get(e.classId);
          if (where.class?.status && cls?.status !== where.class.status) return false;
          const sp = profiles.get(e.studentProfileId);
          if (where.studentProfile?.userId && sp?.userId !== where.studentProfile.userId) {
            return false;
          }
          return true;
        });
        return found ?? null;
      },
      findMany: async ({ where }: any) => {
        return Array.from(enrollments.values()).filter((e) => {
          if (where?.status && e.status !== where.status) return false;
          const cls = classes.get(e.classId);
          if (where?.class?.status && cls?.status !== where.class.status) return false;
          const sp = profiles.get(e.studentProfileId);
          if (where?.studentProfile?.userId && sp?.userId !== where.studentProfile.userId) {
            return false;
          }
          return true;
        });
      },
    },

    parentLink: {
      findUnique: async ({ where }: any) => {
        const l = parentLinks.get(where.id);
        if (!l) return null;
        return {
          ...l,
          class: classes.get(l.classId) ?? null,
          enrollment: enrollments.get(l.enrollmentId) ?? null,
          studentProfile: profiles.get(l.studentProfileId) ?? null,
        };
      },
      findMany: async ({ where }: any) => {
        return Array.from(parentLinks.values())
          .filter((l) => {
            if (where?.parentUserId && l.parentUserId !== where.parentUserId) return false;
            if (where?.enrollmentId && l.enrollmentId !== where.enrollmentId) return false;
            if (where?.status && l.status !== where.status) return false;
            const enr = enrollments.get(l.enrollmentId);
            const cls = classes.get(l.classId);
            if (where?.enrollment?.status && enr?.status !== where.enrollment.status) return false;
            if (where?.class?.status && cls?.status !== where.class.status) return false;
            return true;
          })
          .map((l) => ({
            ...l,
            parentUser: users.get(l.parentUserId) ?? null,
            studentProfile: profiles.get(l.studentProfileId) ?? null,
          }));
      },
    },

    chatUploadStaging: {
      create: async ({ data }: any) => {
        const row = { id: nextId('cstage'), ...data, createdAt: new Date() };
        chatUploadStagings.set(row.id, row);
        return row;
      },
      findUnique: async ({ where }: any) => chatUploadStagings.get(where.id) ?? null,
      delete: async ({ where }: any) => {
        const row = chatUploadStagings.get(where.id);
        chatUploadStagings.delete(where.id);
        return row;
      },
    },

    attachment: {
      create: async ({ data }: any) => {
        const row = { ...data, createdAt: new Date() };
        attachments.set(row.id, row);
        return row;
      },
      findUnique: async ({ where }: any) => {
        const att = attachments.get(where.id);
        if (!att) return null;
        const msg = att.chatMessageId ? chatMessages.get(att.chatMessageId) : null;
        return {
          ...att,
          chatMessage: msg
            ? {
                ...msg,
                thread: hydrateThread(chatThreads.get(msg.threadId), false),
              }
            : null,
        };
      },
    },

    chatThread: {
      findFirst: async ({ where }: any) => {
        const found = Array.from(chatThreads.values()).find(
          (t) =>
            t.threadType === where.threadType &&
            t.ownerTutorId === where.ownerTutorId &&
            (t.classId ?? null) === (where.classId ?? null) &&
            (t.enrollmentId ?? null) === (where.enrollmentId ?? null) &&
            (t.parentLinkId ?? null) === (where.parentLinkId ?? null),
        );
        return hydrateThread(found, true);
      },
      findUnique: async ({ where }: any) =>
        hydrateThread(chatThreads.get(where.id), true),
      findMany: async ({ where }: any) => {
        const uid = where?.OR?.[0]?.ownerTutorId;
        return Array.from(chatThreads.values())
          .filter(
            (t) =>
              t.ownerTutorId === uid ||
              Array.from(chatParticipants.values()).some(
                (p) => p.threadId === t.id && p.userId === uid,
              ),
          )
          .map((t) => hydrateThread(t, false));
      },
      create: async ({ data }: any) => {
        const now = new Date();
        const row = {
          id: nextId('thr'),
          lastMessageAt: null,
          lastMessagePreview: null,
          ...data,
          createdAt: now,
          updatedAt: now,
        };
        chatThreads.set(row.id, row);
        return row;
      },
      update: async ({ where, data }: any) => {
        const existing = chatThreads.get(where.id);
        const updated = { ...existing, ...data, updatedAt: new Date() };
        chatThreads.set(where.id, updated);
        return updated;
      },
    },

    chatParticipant: {
      upsert: async ({ where, create, update }: any) => {
        const comp = where.threadId_userId;
        const key = `${comp.threadId}::${comp.userId}`;
        const existing = chatParticipants.get(key);
        if (existing) {
          const updated = { ...existing, ...update };
          chatParticipants.set(key, updated);
          return updated;
        }
        const row = {
          id: nextId('cpart'),
          isMuted: false,
          lastReadAt: null,
          lastSeenAt: null,
          typingUntil: null,
          joinedAt: new Date(),
          ...create,
        };
        chatParticipants.set(key, row);
        return row;
      },
      updateMany: async ({ where, data }: any) => {
        const key = `${where.threadId}::${where.userId}`;
        const existing = chatParticipants.get(key);
        if (!existing) return { count: 0 };
        chatParticipants.set(key, { ...existing, ...data });
        return { count: 1 };
      },
    },

    chatMessage: {
      create: async ({ data }: any) => {
        const now = new Date();
        const row = {
          id: nextId('msg'),
          isPinned: false,
          isRevoked: false,
          editedAt: null,
          ...data,
          createdAt: now,
          updatedAt: now,
        };
        chatMessages.set(row.id, row);
        return row;
      },
      findUnique: async ({ where }: any) => {
        const m = chatMessages.get(where.id);
        if (!m) return null;
        return {
          ...hydrateMessage(m),
          thread: hydrateThread(chatThreads.get(m.threadId), false),
        };
      },
      update: async ({ where, data }: any) => {
        const existing = chatMessages.get(where.id);
        const updated = { ...existing, ...data, updatedAt: new Date() };
        chatMessages.set(where.id, updated);
        return hydrateMessage(updated);
      },
      findMany: async ({ where }: any) => {
        const needle = String(where.body?.contains ?? '').toLowerCase();
        return Array.from(chatMessages.values())
          .filter(
            (m) =>
              where.threadId.in.includes(m.threadId) &&
              m.isRevoked === false &&
              typeof m.body === 'string' &&
              m.body.toLowerCase().includes(needle),
          )
          .map((m) => ({
            ...hydrateMessage(m),
            thread: hydrateThread(chatThreads.get(m.threadId), false),
          }));
      },
    },

    announcement: {
      create: async ({ data }: any) => {
        const now = new Date();
        const row = { id: nextId('ann'), ...data, createdAt: now, updatedAt: now };
        announcements.set(row.id, row);
        return row;
      },
      findUnique: async ({ where }: any) =>
        hydrateAnnouncement(announcements.get(where.id)),
      findMany: async ({ where }: any) => {
        return Array.from(announcements.values())
          .filter((a) => {
            if (where?.ownerTutorId && a.ownerTutorId !== where.ownerTutorId) return false;
            if (where?.classId && typeof where.classId === 'string' && a.classId !== where.classId) {
              return false;
            }
            if (where?.classId?.in && !where.classId.in.includes(a.classId)) return false;
            if (where?.recipients?.some?.recipientUserId) {
              const uid = where.recipients.some.recipientUserId;
              const matched = Array.from(announcementRecipients.values()).some(
                (r) => r.announcementId === a.id && r.recipientUserId === uid,
              );
              if (!matched) return false;
            }
            return true;
          })
          .sort((a, b) => Number(b.isPinned) - Number(a.isPinned))
          .map(hydrateAnnouncement);
      },
      update: async ({ where, data }: any) => {
        const existing = announcements.get(where.id);
        const updated = { ...existing, ...data, updatedAt: new Date() };
        announcements.set(where.id, updated);
        return hydrateAnnouncement(updated);
      },
    },

    announcementRecipient: {
      upsert: async ({ where, create }: any) => {
        const comp = where.announcementId_recipientUserId;
        const key = `${comp.announcementId}::${comp.recipientUserId}`;
        if (!announcementRecipients.has(key)) {
          announcementRecipients.set(key, {
            id: nextId('arec'),
            readAt: null,
            createdAt: new Date(),
            ...create,
          });
        }
        return announcementRecipients.get(key);
      },
      updateMany: async ({ where, data }: any) => {
        const key = `${where.announcementId}::${where.recipientUserId}`;
        const existing = announcementRecipients.get(key);
        if (!existing || existing.readAt !== null) return { count: 0 };
        announcementRecipients.set(key, { ...existing, ...data });
        return { count: 1 };
      },
    },

    notificationPreference: {
      findUnique: async ({ where }: any) =>
        notificationPreferences.get(where.userId) ?? null,
      create: async ({ data }: any) => {
        const row = { ...data, updatedAt: new Date() };
        notificationPreferences.set(row.userId, row);
        return row;
      },
      upsert: async ({ where, create, update }: any) => {
        const existing = notificationPreferences.get(where.userId);
        const row = existing
          ? { ...existing, ...update, updatedAt: new Date() }
          : { ...create, updatedAt: new Date() };
        notificationPreferences.set(where.userId, row);
        return row;
      },
    },

    notification: {
      findUnique: async ({ where }: any) => {
        if (where.id) return notifications.get(where.id) ?? null;
        const comp = where.recipientUserId_dedupeKey;
        return (
          Array.from(notifications.values()).find(
            (n) =>
              n.recipientUserId === comp.recipientUserId &&
              n.dedupeKey === comp.dedupeKey,
          ) ?? null
        );
      },
      create: async ({ data }: any) => {
        const row = {
          id: nextId('notif'),
          readAt: null,
          ...data,
          createdAt: new Date(),
        };
        notifications.set(row.id, row);
        return row;
      },
      findMany: async ({ where }: any) =>
        Array.from(notifications.values())
          .filter((n) => n.recipientUserId === where.recipientUserId)
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()),
      count: async ({ where }: any) =>
        Array.from(notifications.values()).filter(
          (n) =>
            n.recipientUserId === where.recipientUserId &&
            n.isRead === where.isRead,
        ).length,
      update: async ({ where, data }: any) => {
        const existing = notifications.get(where.id);
        const updated = { ...existing, ...data };
        notifications.set(where.id, updated);
        return updated;
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const [id, n] of Array.from(notifications.entries())) {
          if (n.recipientUserId === where.recipientUserId && n.isRead === false) {
            notifications.set(id, { ...n, ...data });
            count += 1;
          }
        }
        return { count };
      },
    },

    outboxEvent: {
      findMany: async ({ where }: any) =>
        Array.from(outboxEvents.values()).filter(
          (e) => e.status === where.status,
        ),
      update: async ({ where, data }: any) => {
        const existing = outboxEvents.get(where.id);
        const updated = {
          ...existing,
          ...data,
          attempts: (existing.attempts ?? 0) + 1,
        };
        outboxEvents.set(where.id, updated);
        return updated;
      },
    },

    lesson: {
      findMany: async ({ where }: any) =>
        Array.from(lessons.values()).filter(
          (l) =>
            l.status === where.status &&
            l.scheduledStartAt > where.scheduledStartAt.gt &&
            l.scheduledStartAt <= where.scheduledStartAt.lte,
        ),
    },

    assignment: {
      findMany: async ({ where }: any) =>
        Array.from(assignments.values())
          .filter(
            (a) =>
              a.status === where.status &&
              a.dueAt > where.dueAt.gt &&
              a.dueAt <= where.dueAt.lte,
          )
          .map((a) => ({
            ...a,
            targets: [],
            submissions: Array.from(submissions.values()).filter(
              (s) => s.assignmentId === a.id && s.isLatest === true,
            ),
          })),
    },

    submission: {
      findMany: async ({ where }: any) =>
        Array.from(submissions.values())
          .filter((s) => where.id.in.includes(s.id))
          .map((s) => ({
            ...s,
            enrollment: enrollments.get(s.enrollmentId) ?? null,
            studentProfile: profiles.get(s.studentProfileId) ?? null,
          })),
    },

    reportRecipient: {
      findMany: async ({ where }: any) =>
        Array.from(reportRecipients.values())
          .filter((r) => r.reportVersionId === where.reportVersionId)
          .map((r) => {
            const ver = reportVersions.get(r.reportVersionId);
            return {
              ...r,
              reportVersion: {
                report: reports.get(ver.reportId),
              },
            };
          }),
    },

    tuitionCharge: {
      findMany: async () =>
        Array.from(tuitionCharges.values()).map((c) => ({
          ...c,
          class: classes.get(c.classId) ?? null,
          studentProfile: profiles.get(c.studentProfileId) ?? null,
          payments: [],
        })),
    },

    auditEvent: {
      create: async ({ data }: any) => {
        const row = { id: nextId('aud'), ...data, createdAt: new Date() };
        auditEvents.push(row);
        return row;
      },
    },
  };

  return {
    prismaMock,
    state: {
      users,
      classes,
      profiles,
      enrollments,
      parentLinks,
      lessons,
      assignments,
      submissions,
      reports,
      reportVersions,
      reportRecipients,
      tuitionCharges,
      outboxEvents,
      notifications,
    },
  };
}

let currentDb = createInMemoryNotificationsDb();
let currentActor: UserDTO | null = null;

vi.mock('@/lib/db/prisma', () => ({
  get prisma() {
    return currentDb.prismaMock;
  },
}));

vi.mock('@/modules/accounts/auth', () => ({
  getAuthStatus: vi.fn(async (): Promise<AuthStatus> => {
    if (!currentActor) {
      return { status: 'unauthenticated' };
    }
    return {
      status: 'authenticated',
      session: {
        user: currentActor,
        expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
      },
    };
  }),
}));

import {
  createAnnouncementAction,
  createOrGetChatThreadAction,
  editChatMessageAction,
  markAllNotificationsReadAction,
  markAnnouncementReadAction,
  markNotificationReadAction,
  revokeChatMessageAction,
  sendChatMessageAction,
  syncNotificationEventsAction,
  togglePinAnnouncementAction,
  togglePinChatMessageAction,
  updateChatThreadStateAction,
  updateNotificationPreferencesAction,
} from '../actions';
import {
  getChatThreadDetailQuery,
  getNotificationInboxBundleQuery,
  listAnnouncementsQuery,
  listChatThreadsQuery,
  searchChatMessagesQuery,
} from '../queries';
import { uploadChatAttachment } from '../services/attachment-service';
import { GET as downloadChatAttachmentRoute } from '@/app/api/v1/notifications/attachments/[attachmentId]/download/route';
import { POST as cronDispatchRoute } from '@/app/api/v1/notifications/cron/dispatch/route';
import { POST as postThreadRoute } from '@/app/api/v1/notifications/threads/route';

function makeActor(
  id: string,
  name: string,
  roles: Array<'tutor' | 'student' | 'parent'>,
): UserDTO {
  return {
    id,
    email: `${id}@example.com`,
    name,
    username: id,
    roles,
    authMethods: ['password'],
    onboardingStatus: 'COMPLETE',
    activeWorkspace: roles[0] ?? null,
  };
}

// Valid WAV RIFF....WAVE magic header for VOICE_NOTE verification
const VALID_WAV_BYTES = Buffer.from([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x41, 0x56, 0x45,
]);

describe('Module 09 — Messaging, Announcements, Event Notifications & Preferences', () => {
  const tutorA = makeActor('tutor_a', 'Cô Minh Anh', ['tutor']);
  const student1 = makeActor('stu_1', 'Minh An', ['student']);
  const parent1 = makeActor('par_1', 'Mẹ Hoa', ['parent']);
  const outsiderStudent = makeActor('stu_out', 'Outsider', ['student']);

  beforeEach(() => {
    currentDb = createInMemoryNotificationsDb();
    currentActor = null;
    storedChatObjects.clear();
    vi.unstubAllEnvs();

    const { state } = currentDb;
    state.users.set(tutorA.id, tutorA);
    state.users.set(student1.id, student1);
    state.users.set(parent1.id, parent1);
    state.users.set(outsiderStudent.id, outsiderStudent);

    state.classes.set('cls_1', {
      id: 'cls_1',
      ownerTutorId: tutorA.id,
      name: 'IELTS Intensive',
      status: 'ACTIVE',
    });

    state.profiles.set('sp_1', {
      id: 'sp_1',
      ownerTutorId: tutorA.id,
      userId: student1.id,
      fullName: 'Minh An',
    });

    state.enrollments.set('enr_1', {
      id: 'enr_1',
      classId: 'cls_1',
      ownerTutorId: tutorA.id,
      studentProfileId: 'sp_1',
      status: 'ACTIVE',
    });

    state.parentLinks.set('plink_1', {
      id: 'plink_1',
      parentUserId: parent1.id,
      ownerTutorId: tutorA.id,
      classId: 'cls_1',
      enrollmentId: 'enr_1',
      studentProfileId: 'sp_1',
      relationshipLabel: 'Mother',
      status: 'ACTIVE',
    });
  });

  it('Scenario 1: supports all 4 thread types, voice notes, safe call links, reply, edit, revoke redaction, pin, typing/mute & search', async () => {
    currentActor = tutorA;

    const tStudent = await createOrGetChatThreadAction({
      threadType: 'DIRECT_TUTOR_STUDENT',
      enrollmentId: 'enr_1',
    });
    const tParent = await createOrGetChatThreadAction({
      threadType: 'DIRECT_TUTOR_PARENT',
      enrollmentId: 'enr_1',
    });
    const tClass = await createOrGetChatThreadAction({
      threadType: 'CLASS_GROUP',
      classId: 'cls_1',
    });
    const tTriad = await createOrGetChatThreadAction({
      threadType: 'TRIAD_GROUP',
      enrollmentId: 'enr_1',
    });

    expect(tStudent.success && tParent.success && tClass.success && tTriad.success).toBe(
      true,
    );
    if (!tTriad.success) throw new Error('Expected triad thread');
    expect(tTriad.data.participants).toHaveLength(3);

    // Unsafe call link rejected (http:// or non-allowlisted host)
    const unsafeCall = await sendChatMessageAction(tTriad.data.id, {
      messageType: 'CALL_LINK',
      callRoomUrl: 'http://evil.local/room',
    });
    expect(unsafeCall).toMatchObject({
      success: false,
      errorCode: 'UNSAFE_CALL_URL',
    });

    // Safe HTTPS call link succeeds
    const safeCall = await sendChatMessageAction(tTriad.data.id, {
      messageType: 'CALL_LINK',
      callRoomUrl: 'https://meet.google.com/abc-defg-hij',
      body: 'Join speaking practice',
    });
    expect(safeCall.success).toBe(true);
    if (!safeCall.success) throw new Error('Expected call link');

    // Voice note upload + reply + pin + edit + revoke redaction
    const stagedVoice = await uploadChatAttachment(student1, {
      purpose: 'VOICE_NOTE',
      fileBuffer: VALID_WAV_BYTES,
      fileName: 'speaking.wav',
      declaredMimeType: 'audio/wav',
    });

    currentActor = student1;
    const voiceMsg = await sendChatMessageAction(tTriad.data.id, {
      messageType: 'VOICE_NOTE',
      attachmentId: stagedVoice.id,
      durationSeconds: 18,
      body: 'Pronunciation recording sample',
      replyToMessageId: safeCall.data.id,
    });
    expect(voiceMsg.success).toBe(true);
    if (!voiceMsg.success) throw new Error('Expected voice message');
    expect(voiceMsg.data.replyTo?.id).toBe(safeCall.data.id);
    expect(voiceMsg.data.durationSeconds).toBe(18);

    // Edit & Pin
    const edited = await editChatMessageAction(voiceMsg.data.id, {
      body: 'Updated pronunciation recording',
    });
    expect(edited.success).toBe(true);

    const pinned = await togglePinChatMessageAction(voiceMsg.data.id);
    expect(pinned.success && pinned.data.isPinned).toBe(true);

    // Search finds active message
    const hitsBeforeRevoke = await searchChatMessagesQuery('pronunciation');
    expect(hitsBeforeRevoke).toHaveLength(1);

    // Typing & mute state
    await updateChatThreadStateAction(tTriad.data.id, {
      isTyping: true,
      isMuted: true,
      markRead: true,
    });
    const detail = await getChatThreadDetailQuery(tTriad.data.id);
    expect(detail?.isMuted).toBe(true);
    expect(
      detail?.participants.find((p) => p.userId === student1.id)?.isTyping,
    ).toBe(true);

    // Revoke message -> redacts body/attachment/callRoomUrl & blocks private attachment download!
    const revoked = await revokeChatMessageAction(voiceMsg.data.id);
    expect(revoked.success).toBe(true);
    if (revoked.success) {
      expect(revoked.data.isRevoked).toBe(true);
      expect(revoked.data.body).toBeNull();
      expect(revoked.data.attachment).toBeNull();
      expect(revoked.data.isPinned).toBe(false);
    }
    expect(await searchChatMessagesQuery('pronunciation')).toHaveLength(0);

    const dlRevoked = await downloadChatAttachmentRoute(
      new Request(
        `http://localhost/api/v1/notifications/attachments/${stagedVoice.id}/download`,
      ),
      { params: { attachmentId: stagedVoice.id } },
    );
    expect(dlRevoked.status).toBe(403);
  });

  it('Scenario 2: immediately locks out chat read, send, and private attachment download upon ParentLink revocation or Enrollment removal', async () => {
    currentActor = tutorA;
    const tParent = await createOrGetChatThreadAction({
      threadType: 'DIRECT_TUTOR_PARENT',
      enrollmentId: 'enr_1',
    });
    const tStudent = await createOrGetChatThreadAction({
      threadType: 'DIRECT_TUTOR_STUDENT',
      enrollmentId: 'enr_1',
    });
    if (!tParent.success || !tStudent.success) throw new Error('Expected threads');

    const stagedWav = await uploadChatAttachment(tutorA, {
      purpose: 'VOICE_NOTE',
      fileBuffer: VALID_WAV_BYTES,
      fileName: 'note.wav',
      declaredMimeType: 'audio/wav',
    });
    await sendChatMessageAction(tParent.data.id, {
      messageType: 'VOICE_NOTE',
      attachmentId: stagedWav.id,
      durationSeconds: 5,
    });

    // Parent can read while ParentLink is ACTIVE
    currentActor = parent1;
    expect(await listChatThreadsQuery()).toHaveLength(1);

    // Revoke ParentLink -> immediate PARENT_LINK_INACTIVE lockout on read, send & download!
    currentDb.state.parentLinks.get('plink_1').status = 'REVOKED';
    expect(await listChatThreadsQuery()).toHaveLength(0);
    await expect(getChatThreadDetailQuery(tParent.data.id)).rejects.toMatchObject({
      code: 'PARENT_LINK_INACTIVE',
    });
    const blockedSend = await sendChatMessageAction(tParent.data.id, {
      body: 'Should fail after revoke',
    });
    expect(blockedSend).toMatchObject({
      success: false,
      errorCode: 'PARENT_LINK_INACTIVE',
    });
    const dlAfterRevoke = await downloadChatAttachmentRoute(
      new Request(
        `http://localhost/api/v1/notifications/attachments/${stagedWav.id}/download`,
      ),
      { params: { attachmentId: stagedWav.id } },
    );
    expect(dlAfterRevoke.status).toBe(403);

    // Remove Enrollment -> immediate FORBIDDEN lockout for Student!
    currentDb.state.enrollments.get('enr_1').status = 'REMOVED';
    currentActor = student1;
    await expect(getChatThreadDetailQuery(tStudent.data.id)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
  });

  it('Scenario 3: creates scoped Announcements with audience count, pinning, read tracking & Tutor-only receipts', async () => {
    currentActor = tutorA;

    const annParents = await createAnnouncementAction({
      classId: 'cls_1',
      scope: 'CLASS_PARENTS',
      title: 'Lịch họp phụ huynh tháng 12',
      content: 'Kính mời quý phụ huynh tham dự họp online.',
      isPinned: false,
    });
    expect(annParents.success).toBe(true);
    if (!annParents.success) throw new Error('Expected announcement');
    expect(annParents.data.recipientCount).toBe(1);
    expect(annParents.data.readCount).toBe(0);
    expect(annParents.data.receipts).toHaveLength(1);

    const pinned = await togglePinAnnouncementAction(annParents.data.id);
    expect(pinned.success && pinned.data.isPinned).toBe(true);

    // Outsider cannot mark read
    currentActor = outsiderStudent;
    const outsiderRead = await markAnnouncementReadAction(annParents.data.id);
    expect(outsiderRead).toMatchObject({ success: false, errorCode: 'FORBIDDEN' });

    // Linked Parent lists announcement (receipts omitted on non-tutor DTO) & marks read
    currentActor = parent1;
    const parentList = await listAnnouncementsQuery('cls_1');
    expect(parentList).toHaveLength(1);
    expect(parentList[0]?.receipts).toBeUndefined();
    expect(parentList[0]?.isReadByMe).toBe(false);

    const marked = await markAnnouncementReadAction(annParents.data.id);
    expect(marked).toEqual({
      success: true,
      data: { announcementId: annParents.data.id },
    });

    // Tutor sees updated readCount === 1
    currentActor = tutorA;
    const tutorList = await listAnnouncementsQuery('cls_1');
    expect(tutorList[0]?.readCount).toBe(1);
  });

  it('Scenario 4: dispatches Outbox & Reminders idempotently, respects NotificationPreference muting, CRON_SECRET & CSRF', async () => {
    const { state } = currentDb;
    const now = new Date();
    const in12h = new Date(now.getTime() + 12 * 3_600_000);

    // Upcoming lesson (<48h), unsubmitted assignment (<48h), and overdue tuition charge
    state.lessons.set('les_soon', {
      id: 'les_soon',
      ownerTutorId: tutorA.id,
      classId: 'cls_1',
      title: 'Mock Speaking Exam',
      status: 'SCHEDULED',
      scheduledStartAt: in12h,
    });
    state.assignments.set('asg_soon', {
      id: 'asg_soon',
      ownerTutorId: tutorA.id,
      classId: 'cls_1',
      title: 'Essay Task 2',
      status: 'PUBLISHED',
      targetScope: 'CLASS',
      dueAt: in12h,
    });
    state.tuitionCharges.set('chg_overdue', {
      id: 'chg_overdue',
      chargeCode: 'CHG-202611-AA11',
      ownerTutorId: tutorA.id,
      classId: 'cls_1',
      enrollmentId: 'enr_1',
      studentProfileId: 'sp_1',
      currencyCode: 'VND',
      amountDueMinor: 500_000,
      dueDate: '2026-11-15',
    });

    // Pending Outbox events across modules
    state.outboxEvents.set('ob_1', {
      id: 'ob_1',
      topic: 'TUITION_CHARGE_CREATED',
      status: 'PENDING',
      payload: {
        enrollmentId: 'enr_1',
        classId: 'cls_1',
        studentProfileId: 'sp_1',
        title: 'December Tuition',
        dueDate: '2026-12-20',
      },
    });
    state.outboxEvents.set('ob_2', {
      id: 'ob_2',
      topic: 'LESSON_STUDENT_ABSENT',
      status: 'PENDING',
      payload: {
        enrollmentId: 'enr_1',
        classId: 'cls_1',
        studentProfileId: 'sp_1',
        studentName: 'Minh An',
        lessonTitle: 'Grammar Workshop',
      },
    });
    state.outboxEvents.set('ob_3', {
      id: 'ob_3',
      topic: 'SUBMISSION_CREATED',
      status: 'PENDING',
      payload: {
        ownerTutorId: tutorA.id,
        classId: 'cls_1',
        studentProfileId: 'sp_1',
        studentName: 'Minh An',
        assignmentTitle: 'Listening Test',
      },
    });

    // Parent mutes TUITION_DUE_REMINDER before dispatch
    currentActor = parent1;
    const prefRes = await updateNotificationPreferencesAction({
      mutedCategories: ['TUITION_DUE_REMINDER'],
      quietHoursStart: '22:00',
      quietHoursEnd: '07:00',
    });
    expect(prefRes.success).toBe(true);

    // Run sync dispatcher
    const sync1 = await syncNotificationEventsAction();
    expect(sync1.success).toBe(true);
    if (!sync1.success) throw new Error('Expected sync');
    expect(sync1.data.processedOutboxCount).toBe(3);
    expect(sync1.data.generatedReminderCount).toBeGreaterThan(0);

    // Parent receives TUITION_NEW_CHARGE, STUDENT_ABSENT, LESSON_REMINDER, ASSIGNMENT_DEADLINE, but NOT muted TUITION_DUE_REMINDER!
    const parentInbox = await getNotificationInboxBundleQuery();
    const categories = parentInbox.items.map((i) => i.category);
    expect(categories).toEqual(
      expect.arrayContaining([
        'TUITION_NEW_CHARGE',
        'STUDENT_ABSENT',
        'LESSON_REMINDER',
        'ASSIGNMENT_DEADLINE',
      ]),
    );
    expect(categories).not.toContain('TUITION_DUE_REMINDER');

    const countAfterFirstSync = parentInbox.items.length;

    // Re-running sync creates 0 duplicate notifications!
    const sync2 = await syncNotificationEventsAction();
    expect(sync2.success && sync2.data.generatedReminderCount).toBe(0);
    const parentInbox2 = await getNotificationInboxBundleQuery();
    expect(parentInbox2.items).toHaveLength(countAfterFirstSync);

    // Mark single & mark all notifications read
    const firstNotifId = parentInbox2.items[0]!.id;
    const m1 = await markNotificationReadAction(firstNotifId);
    expect(m1.success).toBe(true);
    const mAll = await markAllNotificationsReadAction();
    expect(mAll.success).toBe(true);
    expect((await getNotificationInboxBundleQuery()).unreadCount).toBe(0);

    // CRON_SECRET Bearer check on /api/v1/notifications/cron/dispatch
    vi.stubEnv('CRON_SECRET', 'top-secret-cron-token');
    currentActor = null;

    const badCron = await cronDispatchRoute(
      new Request('http://localhost/api/v1/notifications/cron/dispatch', {
        method: 'POST',
        headers: { authorization: 'Bearer wrong-token' },
      }),
    );
    expect(badCron.status).toBe(403);

    const goodCron = await cronDispatchRoute(
      new Request('http://localhost/api/v1/notifications/cron/dispatch', {
        method: 'POST',
        headers: { authorization: 'Bearer top-secret-cron-token' },
      }),
    );
    expect(goodCron.status).toBe(200);

    // CSRF protection on browser POST route
    currentActor = tutorA;
    const csrfResp = await postThreadRoute(
      new Request('http://localhost/api/v1/notifications/threads', {
        method: 'POST',
        headers: {
          host: 'localhost',
          origin: 'https://evil.example',
          'content-type': 'application/json',
        },
        body: JSON.stringify({ threadType: 'CLASS_GROUP', classId: 'cls_1' }),
      }),
    );
    expect(csrfResp.status).toBe(403);
  });
});
