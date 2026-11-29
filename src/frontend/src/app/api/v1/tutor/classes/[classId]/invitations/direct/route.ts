import { parseJsonBodyOrEmpty, runClassesApiRoute } from '@/modules/classes/lib/http-response';
import { requireTutorActor } from '@/modules/classes/services/actor-context';
import { issueDirectStudentInvite } from '@/modules/classes/services/invitation-service';

interface RouteContext {
  params: { classId: string };
}

export async function POST(request: Request, { params }: RouteContext) {
  return runClassesApiRoute(request, { mutation: true, successStatus: 201 }, async () => {
    const actor = await requireTutorActor();
    const body = await parseJsonBodyOrEmpty(request);
    return issueDirectStudentInvite(actor, params.classId, body);
  });
}
