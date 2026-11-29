import { parseJsonBodyOrEmpty, runClassesApiRoute } from '@/modules/classes/lib/http-response';
import { requireTutorActor } from '@/modules/classes/services/actor-context';
import { getTutorClassDetail, updateTutorClass } from '@/modules/classes/services/class-service';

interface RouteContext {
  params: { classId: string };
}

export async function GET(request: Request, { params }: RouteContext) {
  return runClassesApiRoute(request, {}, async () => {
    const actor = await requireTutorActor();
    return getTutorClassDetail(actor, params.classId);
  });
}

export async function PATCH(request: Request, { params }: RouteContext) {
  return runClassesApiRoute(request, { mutation: true }, async () => {
    const actor = await requireTutorActor();
    const body = await parseJsonBodyOrEmpty(request);
    return updateTutorClass(actor, params.classId, body);
  });
}
