import { runNotificationsApiRoute } from '@/modules/notifications/lib/http-response';
import { requireAuthenticatedActor } from '@/modules/notifications/services/actor-context';
import { getNotificationInboxBundle } from '@/modules/notifications/services/dispatcher-service';

export async function GET(request: Request) {
  return runNotificationsApiRoute(request, {}, async () => {
    const actor = await requireAuthenticatedActor();
    return getNotificationInboxBundle(actor);
  });
}
