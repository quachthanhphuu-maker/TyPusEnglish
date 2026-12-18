import { runParentsApiRoute } from '@/modules/parents/lib/http-response';
import { requireTutorActor } from '@/modules/parents/services/actor-context';
import { revokeParentLink } from '@/modules/parents/services/link-service';

export async function DELETE(
  request: Request,
  { params }: { params: { parentLinkId: string } },
) {
  return runParentsApiRoute(request, { mutation: true }, async () => {
    const actor = await requireTutorActor();
    return revokeParentLink(actor, params.parentLinkId);
  });
}
