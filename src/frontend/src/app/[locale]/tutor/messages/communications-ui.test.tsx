import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import enMessages from '../../../../../messages/en.json';
import viMessages from '../../../../../messages/vi.json';
import type {
  AnnouncementDTO,
  ChatThreadDetailDTO,
  ChatThreadSummaryDTO,
  NotificationInboxBundleDTO,
} from '@/modules/notifications/contracts/notification-contract';

vi.mock('server-only', () => ({}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
  }),
  usePathname: () => '/vi/tutor/messages',
}));

vi.mock('@/modules/notifications/actions', () => ({
  createOrGetChatThreadAction: vi.fn(),
  sendChatMessageAction: vi.fn(),
  editChatMessageAction: vi.fn(),
  revokeChatMessageAction: vi.fn(),
  togglePinChatMessageAction: vi.fn(),
  updateChatThreadStateAction: vi.fn(),
  createAnnouncementAction: vi.fn(),
  togglePinAnnouncementAction: vi.fn(),
  markAnnouncementReadAction: vi.fn(),
  markNotificationReadAction: vi.fn(),
  markAllNotificationsReadAction: vi.fn(),
  updateNotificationPreferencesAction: vi.fn(),
  syncNotificationEventsAction: vi.fn(),
}));

import { ChatWorkspaceClient } from '@/components/communications/chat-workspace-client';
import { AnnouncementsBoardClient } from '@/components/communications/announcements-board-client';
import { NotificationsCenterClient } from '@/components/communications/notifications-center-client';

function collectKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  const keys: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      keys.push(...collectKeys(v as Record<string, unknown>, full));
    } else {
      keys.push(full);
    }
  }
  return keys;
}

const SAMPLE_THREADS: ChatThreadSummaryDTO[] = [
  {
    id: 'thr_01',
    threadType: 'DIRECT_TUTOR_STUDENT',
    title: 'Bé Minh Anh',
    classId: null,
    className: null,
    enrollmentId: 'enr_01',
    isMuted: false,
    unreadCount: 1,
    pinnedMessagesCount: 1,
    participants: [
      {
        userId: 'usr_tutor',
        displayName: 'Cô Minh',
        role: 'TUTOR',
        isOnline: true,
        isTyping: false,
        lastReadAt: '2026-12-07T06:00:00.000Z',
      },
      {
        userId: 'usr_stu_1',
        displayName: 'Bé Minh Anh',
        role: 'STUDENT',
        isOnline: true,
        isTyping: true,
        lastReadAt: '2026-12-07T06:01:00.000Z',
      },
    ],
    lastMessagePreview: 'Em đã nộp bài tập rồi ạ',
    lastMessageAt: '2026-12-07T06:01:00.000Z',
    updatedAt: '2026-12-07T06:01:00.000Z',
  },
  {
    id: 'thr_02',
    threadType: 'DIRECT_TUTOR_PARENT',
    title: 'Chị Lan (Mẹ Bé Minh Anh)',
    classId: null,
    className: null,
    enrollmentId: 'enr_01',
    isMuted: true,
    unreadCount: 0,
    pinnedMessagesCount: 0,
    participants: [],
    lastMessagePreview: 'Cảm ơn cô!',
    lastMessageAt: '2026-12-06T10:00:00.000Z',
    updatedAt: '2026-12-06T10:00:00.000Z',
  },
  {
    id: 'thr_03',
    threadType: 'CLASS_GROUP',
    title: 'IELTS Intensive 6.5+',
    classId: 'cls_01',
    className: 'IELTS Intensive 6.5+',
    enrollmentId: null,
    isMuted: false,
    unreadCount: 0,
    pinnedMessagesCount: 0,
    participants: [],
    lastMessagePreview: null,
    lastMessageAt: null,
    updatedAt: '2026-12-06T09:00:00.000Z',
  },
  {
    id: 'thr_04',
    threadType: 'TRIAD_GROUP',
    title: 'Gia đình Bé Minh Anh',
    classId: 'cls_01',
    className: 'IELTS Intensive 6.5+',
    enrollmentId: 'enr_01',
    isMuted: false,
    unreadCount: 0,
    pinnedMessagesCount: 0,
    participants: [],
    lastMessagePreview: null,
    lastMessageAt: null,
    updatedAt: '2026-12-06T09:00:00.000Z',
  },
];

const SAMPLE_ACTIVE_THREAD: ChatThreadDetailDTO = {
  ...SAMPLE_THREADS[0],
  pinnedMessages: [
    {
      id: 'msg_01',
      threadId: 'thr_01',
      senderUserId: 'usr_tutor',
      senderName: 'Cô Minh',
      senderRole: 'TUTOR',
      messageType: 'TEXT',
      body: 'Lịch thi thử IELTS vào sáng Chủ nhật 08:30.',
      attachment: null,
      durationSeconds: null,
      callRoomUrl: null,
      replyTo: null,
      isPinned: true,
      isRevoked: false,
      editedAt: null,
      readByUserIds: ['usr_tutor', 'usr_stu_1'],
      createdAt: '2026-12-07T05:50:00.000Z',
    },
  ],
  messages: [
    {
      id: 'msg_01',
      threadId: 'thr_01',
      senderUserId: 'usr_tutor',
      senderName: 'Cô Minh',
      senderRole: 'TUTOR',
      messageType: 'TEXT',
      body: 'Lịch thi thử IELTS vào sáng Chủ nhật 08:30.',
      attachment: null,
      durationSeconds: null,
      callRoomUrl: null,
      replyTo: null,
      isPinned: true,
      isRevoked: false,
      editedAt: null,
      readByUserIds: ['usr_tutor', 'usr_stu_1'],
      createdAt: '2026-12-07T05:50:00.000Z',
    },
    {
      id: 'msg_02',
      threadId: 'thr_01',
      senderUserId: 'usr_stu_1',
      senderName: 'Bé Minh Anh',
      senderRole: 'STUDENT',
      messageType: 'VOICE_NOTE',
      body: null,
      attachment: {
        id: 'att_voice_1',
        fileName: 'speaking-practice.webm',
        detectedMimeType: 'audio/webm',
        sizeBytes: 32000,
        checksumSha256: 'a'.repeat(64),
        status: 'VERIFIED',
        downloadUrl: '/api/v1/notifications/attachments/att_voice_1/download',
        createdAt: '2026-12-07T05:55:00.000Z',
      },
      durationSeconds: 18,
      callRoomUrl: null,
      replyTo: null,
      isPinned: false,
      isRevoked: false,
      editedAt: null,
      readByUserIds: ['usr_stu_1'],
      createdAt: '2026-12-07T05:55:00.000Z',
    },
    {
      id: 'msg_03',
      threadId: 'thr_01',
      senderUserId: 'usr_tutor',
      senderName: 'Cô Minh',
      senderRole: 'TUTOR',
      messageType: 'CALL_LINK',
      body: null,
      attachment: null,
      durationSeconds: null,
      callRoomUrl: 'https://meet.google.com/abc-defg-hij',
      replyTo: null,
      isPinned: false,
      isRevoked: false,
      editedAt: null,
      readByUserIds: ['usr_tutor'],
      createdAt: '2026-12-07T05:58:00.000Z',
    },
    {
      id: 'msg_04',
      threadId: 'thr_01',
      senderUserId: 'usr_stu_1',
      senderName: 'Bé Minh Anh',
      senderRole: 'STUDENT',
      messageType: 'TEXT',
      body: null,
      attachment: null,
      durationSeconds: null,
      callRoomUrl: null,
      replyTo: null,
      isPinned: false,
      isRevoked: true,
      editedAt: null,
      readByUserIds: ['usr_stu_1'],
      createdAt: '2026-12-07T06:00:00.000Z',
    },
  ],
};

const SAMPLE_ANNOUNCEMENTS: AnnouncementDTO[] = [
  {
    id: 'ann_01',
    classId: 'cls_01',
    className: 'IELTS Intensive 6.5+',
    authorTutorId: 'usr_tutor',
    authorTutorName: 'Cô Minh',
    scope: 'CLASS',
    title: 'Mock Test Schedule Updated',
    content: 'Please arrive 10 minutes early for the Listening check.',
    isPinned: true,
    recipientCount: 8,
    readCount: 6,
    isReadByMe: false,
    receipts: [],
    createdAt: '2026-12-07T05:00:00.000Z',
    updatedAt: '2026-12-07T05:00:00.000Z',
  },
];

const SAMPLE_NOTIF_BUNDLE: NotificationInboxBundleDTO = {
  unreadCount: 1,
  items: [
    {
      id: 'not_01',
      category: 'TUITION_NEW_CHARGE',
      title: 'New Tuition Charge Issued',
      body: 'December tuition invoice is ready.',
      actionHref: '/vi/parent/tuition',
      classId: 'cls_01',
      studentProfileId: 'stu_01',
      isRead: false,
      readAt: null,
      createdAt: '2026-12-07T05:00:00.000Z',
    },
  ],
  preferences: {
    userId: 'usr_tutor',
    inAppEnabled: true,
    emailDigestEnabled: true,
    mutedCategories: ['LESSON_REMINDER'],
    quietHoursStart: '22:00',
    quietHoursEnd: '07:00',
    updatedAt: '2026-12-07T05:00:00.000Z',
  },
};

describe('Task 09 Messaging, Announcements & Notifications UI', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('keeps 100% i18n parity for communications namespace between vi.json and en.json', () => {
    const enKeys = collectKeys(
      enMessages.communications as Record<string, unknown>,
    );
    const viKeys = collectKeys(
      viMessages.communications as Record<string, unknown>,
    );
    expect(enKeys.sort()).toEqual(viKeys.sort());
  });

  it('renders ChatWorkspaceClient in EN & VI with 4 thread types, voice note, call link, revoked placeholder, pinned banner, and typing indicator', () => {
    const enHtml = renderToStaticMarkup(
      <NextIntlClientProvider
        locale="en"
        timeZone="Asia/Ho_Chi_Minh"
        messages={enMessages}
      >
        <ChatWorkspaceClient
          locale="en"
          currentUserId="usr_tutor"
          initialThreads={SAMPLE_THREADS}
          initialActiveThread={SAMPLE_ACTIVE_THREAD}
        />
      </NextIntlClientProvider>,
    );

    expect(enHtml).toContain('Tutor ↔ Student');
    expect(enHtml).toContain('Tutor ↔ Parent');
    expect(enHtml).toContain('Class Group');
    expect(enHtml).toContain('Family Triad (Tutor + Student + Parent)');
    expect(enHtml).toContain('typing...');
    expect(enHtml).toContain('Pinned (1)');
    expect(enHtml).toContain('<audio controls');
    expect(enHtml).toContain('https://meet.google.com/abc-defg-hij');
    expect(enHtml).toContain('This message was unsent.');

    const viHtml = renderToStaticMarkup(
      <NextIntlClientProvider
        locale="vi"
        timeZone="Asia/Ho_Chi_Minh"
        messages={viMessages}
      >
        <ChatWorkspaceClient
          locale="vi"
          currentUserId="usr_tutor"
          initialThreads={SAMPLE_THREADS}
          initialActiveThread={SAMPLE_ACTIVE_THREAD}
        />
      </NextIntlClientProvider>,
    );

    expect(viHtml).toContain('Tin nhắn này đã được thu hồi.');
    expect(viHtml).toContain('đang nhập...');
  });

  it('renders AnnouncementsBoardClient with pinned badge and read receipt counter', () => {
    const html = renderToStaticMarkup(
      <NextIntlClientProvider
        locale="en"
        timeZone="Asia/Ho_Chi_Minh"
        messages={enMessages}
      >
        <AnnouncementsBoardClient
          locale="en"
          isTutor
          initialAnnouncements={SAMPLE_ANNOUNCEMENTS}
          classes={[{ id: 'cls_01', name: 'IELTS Intensive 6.5+', studentCount: 8 }]}
        />
      </NextIntlClientProvider>,
    );

    expect(html).toContain('Mock Test Schedule Updated');
    expect(html).toContain('Pinned');
    expect(html).toContain('6 / 8 read');
  });

  it('renders NotificationsCenterClient with category badges, unread count, and customizable preferences (07-030)', () => {
    const html = renderToStaticMarkup(
      <NextIntlClientProvider
        locale="en"
        timeZone="Asia/Ho_Chi_Minh"
        messages={enMessages}
      >
        <NotificationsCenterClient
          locale="en"
          initialBundle={SAMPLE_NOTIF_BUNDLE}
        />
      </NextIntlClientProvider>,
    );

    expect(html).toContain('Notification Center &amp; Preferences');
    expect(html).toContain('New Tuition Charge');
    expect(html).toContain('Unread (1)');
    expect(html).toContain('Notification Preferences (07-030)');
    expect(html).toContain('22:00');
  });
});
