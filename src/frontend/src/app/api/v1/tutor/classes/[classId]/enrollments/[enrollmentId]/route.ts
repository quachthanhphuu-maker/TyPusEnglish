import { parseJsonBodyOrEmpty, runClassesApiRoute } from '@/modules/classes/lib/http-response';
import { requireTutorActor } from '@/modules/classes/services/actor-context';
import { removeStudentFromClass } from '@/modules/classes/services/enrollment-service';

interface RouteContext {
  params: { classId: string; enrollmentId: string };
}

export async function DELETE(request: Request, { params }: RouteContext) {
  return runClassesApiRoute(request, { mutation: true }, async () => {
    const actor = await requireTutorActor();
    const body = await parseJsonBodyOrEmpty(request, true);
    return removeStudentFromClass(actor, params.classId, params.enrollmentId, body);
  });
}
