import type { UpdateTutorEntitlementCapInput } from '@/modules/ai/contracts/ai-contract';
import {
  parseJsonBodyOrEmpty,
  runAiApiRoute,
} from '@/modules/ai/lib/http-response';
import { requireTutorActor } from '@/modules/ai/services/actor-context';
import {
  getTutorEntitlement,
  updateTutorEntitlementCap,
} from '@/modules/ai/services/ai-authoring-service';

export async function GET(request: Request) {
  return runAiApiRoute(request, {}, async () => {
    const actor = await requireTutorActor();
    return getTutorEntitlement(actor);
  });
}

export async function PATCH(request: Request) {
  return runAiApiRoute(request, { mutation: true }, async () => {
    const actor = await requireTutorActor();
    const body = (await parseJsonBodyOrEmpty(
      request,
    )) as UpdateTutorEntitlementCapInput;
    return updateTutorEntitlementCap(actor, body);
  });
}
