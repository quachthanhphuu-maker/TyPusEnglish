import type { SendChatMessageInput } from '@/modules/notifications/contracts/notification-contract';
import { NotificationDomainError } from '@/modules/notifications/lib/errors';
import {
  parseJsonBodyOrEmpty,
  runNotificationsApiRoute,
} from '@/modules/notifications/lib/http-response';
import { requireAuthenticatedActor } from '@/modules/notifications/services/actor-context';
import {
  getChatThreadDetail,
  sendChatMessage,
} from '@/modules/notifications/services/chat-service';

export async function GET(
  request: Request,
  { params }: { params: { threadId: string } },
) {
  return runNotificationsApiRoute(request, {}, async () => {
    const actor = await requireAuthenticatedActor();
    const detail = await getChatThreadDetail(actor, params.threadId);
    if (!detail) {
      throw new NotificationDomainError('THREAD_NOT_FOUND');
    }
    return detail;
  });
}

export async function POST(
  request: Request,
  { params }: { params: { threadId: string } },
) {
  return runNotificationsApiRoute(
    request,
    { successStatus: 201, mutation: true },
    async () => {
      const actor = await requireAuthenticatedActor();
      const body = (await parseJsonBodyOrEmpty(
        request,
      )) as SendChatMessageInput;
      return sendChatMessage(actor, params.threadId, body);
    },
  );
}
