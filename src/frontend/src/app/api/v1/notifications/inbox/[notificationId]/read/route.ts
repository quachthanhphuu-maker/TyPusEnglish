import { runNotificationsApiRoute } from '@/modules/notifications/lib/http-response';
import { requireAuthenticatedActor } from '@/modules/notifications/services/actor-context';
import { markNotificationRead } from '@/modules/notifications/services/dispatcher-service';

export async function POST(
  request: Request,
  { params }: { params: { notificationId: string } },
) {
  return runNotificationsApiRoute(request, { mutation: true }, async () => {
    const actor = await requireAuthenticatedActor();
    return markNotificationRead(actor, params.notificationId);
  });
}
