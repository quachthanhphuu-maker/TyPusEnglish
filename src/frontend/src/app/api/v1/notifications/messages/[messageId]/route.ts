import type { EditChatMessageInput } from '@/modules/notifications/contracts/notification-contract';
import {
  parseJsonBodyOrEmpty,
  runNotificationsApiRoute,
} from '@/modules/notifications/lib/http-response';
import { requireAuthenticatedActor } from '@/modules/notifications/services/actor-context';
import {
  editChatMessage,
  revokeChatMessage,
} from '@/modules/notifications/services/chat-service';

export async function PATCH(
  request: Request,
  { params }: { params: { messageId: string } },
) {
  return runNotificationsApiRoute(request, { mutation: true }, async () => {
    const actor = await requireAuthenticatedActor();
    const body = (await parseJsonBodyOrEmpty(request)) as EditChatMessageInput;
    return editChatMessage(actor, params.messageId, body);
  });
}

export async function DELETE(
  request: Request,
  { params }: { params: { messageId: string } },
) {
  return runNotificationsApiRoute(request, { mutation: true }, async () => {
    const actor = await requireAuthenticatedActor();
    return revokeChatMessage(actor, params.messageId);
  });
}
