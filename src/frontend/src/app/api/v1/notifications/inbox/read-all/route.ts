import { runNotificationsApiRoute } from '@/modules/notifications/lib/http-response';
import { requireAuthenticatedActor } from '@/modules/notifications/services/actor-context';
import { markAllNotificationsRead } from '@/modules/notifications/services/dispatcher-service';

export async function POST(request: Request) {
  return runNotificationsApiRoute(request, { mutation: true }, async () => {
    const actor = await requireAuthenticatedActor();
    return markAllNotificationsRead(actor);
  });
}
