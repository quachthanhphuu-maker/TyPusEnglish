import type { UpdateNotificationPreferenceInput } from '@/modules/notifications/contracts/notification-contract';
import {
  parseJsonBodyOrEmpty,
  runNotificationsApiRoute,
} from '@/modules/notifications/lib/http-response';
import { requireAuthenticatedActor } from '@/modules/notifications/services/actor-context';
import { updateNotificationPreferences } from '@/modules/notifications/services/dispatcher-service';

export async function PATCH(request: Request) {
  return runNotificationsApiRoute(request, { mutation: true }, async () => {
    const actor = await requireAuthenticatedActor();
    const body = (await parseJsonBodyOrEmpty(
      request,
    )) as UpdateNotificationPreferenceInput;
    return updateNotificationPreferences(actor, body);
  });
}
