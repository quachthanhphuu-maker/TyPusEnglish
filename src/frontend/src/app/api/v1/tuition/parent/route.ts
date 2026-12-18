import { runTuitionApiRoute } from '@/modules/tuition/lib/http-response';
import { requireParentActor } from '@/modules/tuition/services/actor-context';
import { getParentChildTuitionBundle } from '@/modules/tuition/services/tuition-service';

export async function GET(request: Request) {
  return runTuitionApiRoute(request, {}, async () => {
    const actor = await requireParentActor();
    const { searchParams } = new URL(request.url);
    const parentLinkId = searchParams.get('parentLinkId')?.trim() || undefined;
    return getParentChildTuitionBundle(actor, parentLinkId);
  });
}
