import { runNotificationsApiRoute } from '@/modules/notifications/lib/http-response';
import { requireAuthenticatedActor } from '@/modules/notifications/services/actor-context';
import { markAnnouncementRead } from '@/modules/notifications/services/announcement-service';

export async function POST(
  request: Request,
  { params }: { params: { announcementId: string } },
) {
  return runNotificationsApiRoute(request, { mutation: true }, async () => {
    const actor = await requireAuthenticatedActor();
    return markAnnouncementRead(actor, params.announcementId);
  });
}
