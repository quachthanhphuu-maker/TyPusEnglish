import { runClassesApiRoute } from '@/modules/classes/lib/http-response';
import { requireTutorActor } from '@/modules/classes/services/actor-context';
import { revokeClassInvitation } from '@/modules/classes/services/invitation-service';

interface RouteContext {
  params: { classId: string; invitationId: string };
}

export async function DELETE(request: Request, { params }: RouteContext) {
  return runClassesApiRoute(request, { mutation: true }, async () => {
    const actor = await requireTutorActor();
    return revokeClassInvitation(actor, params.classId, params.invitationId);
  });
}
