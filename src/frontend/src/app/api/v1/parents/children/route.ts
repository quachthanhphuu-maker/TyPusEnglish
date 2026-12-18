import { runParentsApiRoute } from '@/modules/parents/lib/http-response';
import { requireParentActor } from '@/modules/parents/services/actor-context';
import {
  getParentChildOverviewBundle,
  listParentLinkedChildren,
} from '@/modules/parents/services/portal-service';

export async function GET(request: Request) {
  return runParentsApiRoute(request, {}, async () => {
    const actor = await requireParentActor();
    const { searchParams } = new URL(request.url);
    const parentLinkId = searchParams.get('parentLinkId')?.trim() || undefined;
    const view = searchParams.get('view')?.trim();
    if (parentLinkId || view === 'overview') {
      return getParentChildOverviewBundle(actor, parentLinkId);
    }
    return listParentLinkedChildren(actor);
  });
}
