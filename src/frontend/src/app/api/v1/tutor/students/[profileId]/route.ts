import { parseJsonBodyOrEmpty, runClassesApiRoute } from '@/modules/classes/lib/http-response';
import { requireTutorActor } from '@/modules/classes/services/actor-context';
import {
  getTutorStudentProfileDetail,
  updateTutorStudentProfile,
} from '@/modules/classes/services/student-profile-service';

interface RouteContext {
  params: { profileId: string };
}

export async function GET(request: Request, { params }: RouteContext) {
  return runClassesApiRoute(request, {}, async () => {
    const actor = await requireTutorActor();
    return getTutorStudentProfileDetail(actor, params.profileId);
  });
}

export async function PATCH(request: Request, { params }: RouteContext) {
  return runClassesApiRoute(request, { mutation: true }, async () => {
    const actor = await requireTutorActor();
    const body = await parseJsonBodyOrEmpty(request);
    return updateTutorStudentProfile(actor, params.profileId, body);
  });
}
