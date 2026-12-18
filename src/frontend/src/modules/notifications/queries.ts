import 'server-only';

import type {
  AnnouncementDTO,
  ChatMessageDTO,
  ChatThreadDetailDTO,
  ChatThreadSummaryDTO,
  NotificationInboxBundleDTO,
} from './contracts/notification-contract';
import { requireAuthenticatedActor } from './services/actor-context';
import * as announcementService from './services/announcement-service';
import * as chatService from './services/chat-service';
import * as dispatcherService from './services/dispatcher-service';

export async function listChatThreadsQuery(): Promise<ChatThreadSummaryDTO[]> {
  const actor = await requireAuthenticatedActor();
  return chatService.listChatThreads(actor);
}

export async function getChatThreadDetailQuery(
  threadId: string,
): Promise<ChatThreadDetailDTO | null> {
  const actor = await requireAuthenticatedActor();
  return chatService.getChatThreadDetail(actor, threadId);
}

export async function searchChatMessagesQuery(
  query: string,
  threadId?: string,
): Promise<ChatMessageDTO[]> {
  const actor = await requireAuthenticatedActor();
  return chatService.searchChatMessages(actor, query, threadId);
}

export async function listAnnouncementsQuery(
  classId?: string,
): Promise<AnnouncementDTO[]> {
  const actor = await requireAuthenticatedActor();
  return announcementService.listAnnouncements(actor, classId);
}

export async function getNotificationInboxBundleQuery(): Promise<NotificationInboxBundleDTO> {
  const actor = await requireAuthenticatedActor();
  return dispatcherService.getNotificationInboxBundle(actor);
}
