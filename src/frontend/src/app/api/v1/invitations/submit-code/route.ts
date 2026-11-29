import { parseJsonBodyOrEmpty, runClassesApiRoute } from '@/modules/classes/lib/http-response';
import { requireAuthenticatedActor } from '@/modules/classes/services/actor-context';
import { submitClassCodeJoinRequest } from '@/modules/classes/services/invitation-service';

export async function POST(request: Request) {
  return runClassesApiRoute(request, { mutation: true, successStatus: 201 }, async () => {
    const actor = await requireAuthenticatedActor();
    const body = await parseJsonBodyOrEmpty(request);
    return submitClassCodeJoinRequest(actor, body);
  });
}
