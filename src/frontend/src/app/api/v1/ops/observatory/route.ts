import { runOpsApiRoute } from '@/modules/ops/lib/http-response';
import { requireTutorActor } from '@/modules/ops/services/actor-context';
import { getOpsObservatoryBundle } from '@/modules/ops/services/ops-service';

export async function GET(request: Request) {
  return runOpsApiRoute(request, {}, async () => {
    const actor = await requireTutorActor();
    return getOpsObservatoryBundle(actor);
  });
}
