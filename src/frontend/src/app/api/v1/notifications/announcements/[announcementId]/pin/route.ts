import { runNotificationsApiRoute } from '@/modules/notifications/lib/http-response';
import { requireTutorActor } from '@/modules/notifications/services/actor-context';
import { togglePinAnnouncement } from '@/modules/notifications/services/announcement-service';

export async function POST(
  request: Request,
  { params }: { params: { announcementId: string } },
) {
  return runNotificationsApiRoute(request, { mutation: true }, async () => {
    const actor = await requireTutorActor();
    return togglePinAnnouncement(actor, params.announcementId);
  });
}
