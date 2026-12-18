import { runNotificationsApiRoute } from '@/modules/notifications/lib/http-response';
import { requireAuthenticatedActor } from '@/modules/notifications/services/actor-context';
import { searchChatMessages } from '@/modules/notifications/services/chat-service';

export async function GET(request: Request) {
  return runNotificationsApiRoute(request, {}, async () => {
    const actor = await requireAuthenticatedActor();
    const { searchParams } = new URL(request.url);
    const query = searchParams.get('q')?.trim() || '';
    const threadId = searchParams.get('threadId')?.trim() || undefined;
    return searchChatMessages(actor, query, threadId);
  });
}
