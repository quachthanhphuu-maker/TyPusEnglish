import { getAuthStatus } from '@/modules/accounts/auth';
import {
  getChatThreadDetailQuery,
  listAnnouncementsQuery,
  listChatThreadsQuery,
} from '@/modules/notifications/queries';
import { MessagesHubClient } from '@/components/communications/messages-hub-client';

export default async function ParentMessagesPage({
  params,
  searchParams,
}: {
  params: { locale: string };
  searchParams?: { threadId?: string };
}) {
  const locale = params.locale === 'en' ? 'en' : 'vi';
  const [authStatus, threads, announcements] = await Promise.all([
    getAuthStatus(),
    listChatThreadsQuery(),
    listAnnouncementsQuery(),
  ]);

  const activeThreadId =
    (typeof searchParams?.threadId === 'string' &&
      searchParams.threadId.trim()) ||
    threads[0]?.id ||
    null;
  const activeThread = activeThreadId
    ? await getChatThreadDetailQuery(activeThreadId)
    : null;

  const currentUserId =
    authStatus.status === 'authenticated' ? authStatus.session.user.id : '';

  return (
    <MessagesHubClient
      locale={locale}
      isTutor={false}
      currentUserId={currentUserId}
      initialThreads={threads}
      initialActiveThread={activeThread}
      initialAnnouncements={announcements}
    />
  );
}
