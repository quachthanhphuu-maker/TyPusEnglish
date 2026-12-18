'use server';

import type {
  AnnouncementDTO,
  ChatMessageDTO,
  ChatThreadDetailDTO,
  CreateAnnouncementInput,
  CreateOrGetChatThreadInput,
  EditChatMessageInput,
  NotificationActionResult,
  NotificationPreferenceDTO,
  SendChatMessageInput,
  UpdateNotificationPreferenceInput,
  UpdateThreadStateInput,
} from './contracts/notification-contract';
import { toNotificationActionFailure } from './lib/errors';
import {
  requireAuthenticatedActor,
  requireTutorActor,
} from './services/actor-context';
import * as announcementService from './services/announcement-service';
import * as chatService from './services/chat-service';
import * as dispatcherService from './services/dispatcher-service';

export async function createOrGetChatThreadAction(
  input: CreateOrGetChatThreadInput,
): Promise<NotificationActionResult<ChatThreadDetailDTO>> {
  try {
    const actor = await requireAuthenticatedActor();
    const data = await chatService.createOrGetChatThread(actor, input);
    return { success: true, data };
  } catch (error) {
    return toNotificationActionFailure(error);
  }
}

export async function sendChatMessageAction(
  threadId: string,
  input: SendChatMessageInput,
): Promise<NotificationActionResult<ChatMessageDTO>> {
  try {
    const actor = await requireAuthenticatedActor();
    const data = await chatService.sendChatMessage(actor, threadId, input);
    return { success: true, data };
  } catch (error) {
    return toNotificationActionFailure(error);
  }
}

export async function editChatMessageAction(
  messageId: string,
  input: EditChatMessageInput,
): Promise<NotificationActionResult<ChatMessageDTO>> {
  try {
    const actor = await requireAuthenticatedActor();
    const data = await chatService.editChatMessage(actor, messageId, input);
    return { success: true, data };
  } catch (error) {
    return toNotificationActionFailure(error);
  }
}

export async function revokeChatMessageAction(
  messageId: string,
): Promise<NotificationActionResult<ChatMessageDTO>> {
  try {
    const actor = await requireAuthenticatedActor();
    const data = await chatService.revokeChatMessage(actor, messageId);
    return { success: true, data };
  } catch (error) {
    return toNotificationActionFailure(error);
  }
}

export async function togglePinChatMessageAction(
  messageId: string,
): Promise<NotificationActionResult<ChatMessageDTO>> {
  try {
    const actor = await requireAuthenticatedActor();
    const data = await chatService.togglePinChatMessage(actor, messageId);
    return { success: true, data };
  } catch (error) {
    return toNotificationActionFailure(error);
  }
}

export async function updateChatThreadStateAction(
  threadId: string,
  input: UpdateThreadStateInput,
): Promise<NotificationActionResult<{ threadId: string }>> {
  try {
    const actor = await requireAuthenticatedActor();
    const data = await chatService.updateChatThreadState(actor, threadId, input);
    return { success: true, data };
  } catch (error) {
    return toNotificationActionFailure(error);
  }
}

export async function createAnnouncementAction(
  input: CreateAnnouncementInput,
): Promise<NotificationActionResult<AnnouncementDTO>> {
  try {
    const actor = await requireTutorActor();
    const data = await announcementService.createAnnouncement(actor, input);
    return { success: true, data };
  } catch (error) {
    return toNotificationActionFailure(error);
  }
}

export async function togglePinAnnouncementAction(
  announcementId: string,
): Promise<NotificationActionResult<AnnouncementDTO>> {
  try {
    const actor = await requireTutorActor();
    const data = await announcementService.togglePinAnnouncement(
      actor,
      announcementId,
    );
    return { success: true, data };
  } catch (error) {
    return toNotificationActionFailure(error);
  }
}

export async function markAnnouncementReadAction(
  announcementId: string,
): Promise<NotificationActionResult<{ announcementId: string }>> {
  try {
    const actor = await requireAuthenticatedActor();
    const data = await announcementService.markAnnouncementRead(
      actor,
      announcementId,
    );
    return { success: true, data };
  } catch (error) {
    return toNotificationActionFailure(error);
  }
}

export async function markNotificationReadAction(
  notificationId: string,
): Promise<NotificationActionResult<{ id: string }>> {
  try {
    const actor = await requireAuthenticatedActor();
    const data = await dispatcherService.markNotificationRead(
      actor,
      notificationId,
    );
    return { success: true, data };
  } catch (error) {
    return toNotificationActionFailure(error);
  }
}

export async function markAllNotificationsReadAction(): Promise<
  NotificationActionResult<{ updatedCount: number }>
> {
  try {
    const actor = await requireAuthenticatedActor();
    const data = await dispatcherService.markAllNotificationsRead(actor);
    return { success: true, data };
  } catch (error) {
    return toNotificationActionFailure(error);
  }
}

export async function updateNotificationPreferencesAction(
  input: UpdateNotificationPreferenceInput,
): Promise<NotificationActionResult<NotificationPreferenceDTO>> {
  try {
    const actor = await requireAuthenticatedActor();
    const data = await dispatcherService.updateNotificationPreferences(
      actor,
      input,
    );
    return { success: true, data };
  } catch (error) {
    return toNotificationActionFailure(error);
  }
}

export async function syncNotificationEventsAction(): Promise<
  NotificationActionResult<{
    processedOutboxCount: number;
    generatedReminderCount: number;
  }>
> {
  try {
    await requireAuthenticatedActor();
    const data = await dispatcherService.syncNotificationEvents();
    return { success: true, data };
  } catch (error) {
    return toNotificationActionFailure(error);
  }
}
