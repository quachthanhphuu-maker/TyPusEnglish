import { parseJsonBodyOrEmpty, runClassesApiRoute } from '@/modules/classes/lib/http-response';
import { requireTutorActor } from '@/modules/classes/services/actor-context';
import { resolveTutorClassJoinRequest } from '@/modules/classes/services/invitation-service';

interface RouteContext {
  params: { classId: string; requestId: string };
}

export async function POST(request: Request, { params }: RouteContext) {
  return runClassesApiRoute(request, { mutation: true }, async () => {
    const actor = await requireTutorActor();
    const body = await parseJsonBodyOrEmpty(request);
    return resolveTutorClassJoinRequest(actor, params.classId, params.requestId, body);
  });
}
