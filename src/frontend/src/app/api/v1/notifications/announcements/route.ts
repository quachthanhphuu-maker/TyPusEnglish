import type { CreateAnnouncementInput } from '@/modules/notifications/contracts/notification-contract';
import {
  parseJsonBodyOrEmpty,
  runNotificationsApiRoute,
} from '@/modules/notifications/lib/http-response';
import {
  requireAuthenticatedActor,
  requireTutorActor,
} from '@/modules/notifications/services/actor-context';
import {
  createAnnouncement,
  listAnnouncements,
} from '@/modules/notifications/services/announcement-service';

export async function GET(request: Request) {
  return runNotificationsApiRoute(request, {}, async () => {
    const actor = await requireAuthenticatedActor();
    const { searchParams } = new URL(request.url);
    const classId = searchParams.get('classId')?.trim() || undefined;
    return listAnnouncements(actor, classId);
  });
}

export async function POST(request: Request) {
  return runNotificationsApiRoute(
    request,
    { successStatus: 201, mutation: true },
    async () => {
      const actor = await requireTutorActor();
      const body = (await parseJsonBodyOrEmpty(
        request,
      )) as CreateAnnouncementInput;
      return createAnnouncement(actor, body);
    },
  );
}
