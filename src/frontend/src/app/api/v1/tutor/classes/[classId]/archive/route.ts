import { runClassesApiRoute } from '@/modules/classes/lib/http-response';
import { requireTutorActor } from '@/modules/classes/services/actor-context';
import { archiveTutorClass } from '@/modules/classes/services/class-service';

interface RouteContext {
  params: { classId: string };
}

export async function POST(request: Request, { params }: RouteContext) {
  return runClassesApiRoute(request, { mutation: true }, async () => {
    const actor = await requireTutorActor();
    return archiveTutorClass(actor, params.classId);
  });
}
