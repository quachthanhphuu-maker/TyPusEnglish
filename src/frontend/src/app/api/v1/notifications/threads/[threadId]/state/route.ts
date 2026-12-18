import type { UpdateThreadStateInput } from '@/modules/notifications/contracts/notification-contract';
import {
  parseJsonBodyOrEmpty,
  runNotificationsApiRoute,
} from '@/modules/notifications/lib/http-response';
import { requireAuthenticatedActor } from '@/modules/notifications/services/actor-context';
import { updateChatThreadState } from '@/modules/notifications/services/chat-service';

export async function POST(
  request: Request,
  { params }: { params: { threadId: string } },
) {
  return runNotificationsApiRoute(request, { mutation: true }, async () => {
    const actor = await requireAuthenticatedActor();
    const body = (await parseJsonBodyOrEmpty(
      request,
      true,
    )) as UpdateThreadStateInput;
    return updateChatThreadState(actor, params.threadId, body);
  });
}
