import { runClassesApiRoute } from '@/modules/classes/lib/http-response';
import { requireStudentActor } from '@/modules/classes/services/actor-context';
import { getStudentEnrolledClassDetail } from '@/modules/classes/services/class-service';

interface RouteContext {
  params: { classId: string };
}

export async function GET(request: Request, { params }: RouteContext) {
  return runClassesApiRoute(request, {}, async () => {
    const actor = await requireStudentActor();
    return getStudentEnrolledClassDetail(actor, params.classId);
  });
}
