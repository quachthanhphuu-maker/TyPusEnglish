import { runNotificationsApiRoute } from '@/modules/notifications/lib/http-response';
import { requireAuthenticatedActor } from '@/modules/notifications/services/actor-context';
import { togglePinChatMessage } from '@/modules/notifications/services/chat-service';

export async function POST(
  request: Request,
  { params }: { params: { messageId: string } },
) {
  return runNotificationsApiRoute(request, { mutation: true }, async () => {
    const actor = await requireAuthenticatedActor();
    return togglePinChatMessage(actor, params.messageId);
  });
}
