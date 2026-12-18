import { runParentsApiRoute } from '@/modules/parents/lib/http-response';
import { requireTutorActor } from '@/modules/parents/services/actor-context';
import { revokeParentInvitation } from '@/modules/parents/services/link-service';

export async function DELETE(
  request: Request,
  { params }: { params: { invitationId: string } },
) {
  return runParentsApiRoute(request, { mutation: true }, async () => {
    const actor = await requireTutorActor();
    return revokeParentInvitation(actor, params.invitationId);
  });
}
