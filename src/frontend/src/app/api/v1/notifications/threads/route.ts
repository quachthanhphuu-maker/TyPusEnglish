import type { CreateOrGetChatThreadInput } from '@/modules/notifications/contracts/notification-contract';
import {
  parseJsonBodyOrEmpty,
  runNotificationsApiRoute,
} from '@/modules/notifications/lib/http-response';
import { requireAuthenticatedActor } from '@/modules/notifications/services/actor-context';
import {
  createOrGetChatThread,
  listChatThreads,
} from '@/modules/notifications/services/chat-service';

export async function GET(request: Request) {
  return runNotificationsApiRoute(request, {}, async () => {
    const actor = await requireAuthenticatedActor();
    return listChatThreads(actor);
  });
}

export async function POST(request: Request) {
  return runNotificationsApiRoute(
    request,
    { successStatus: 201, mutation: true },
    async () => {
      const actor = await requireAuthenticatedActor();
      const body = (await parseJsonBodyOrEmpty(
        request,
      )) as CreateOrGetChatThreadInput;
      return createOrGetChatThread(actor, body);
    },
  );
}
