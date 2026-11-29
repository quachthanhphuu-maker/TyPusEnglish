import { parseJsonBodyOrEmpty, runClassesApiRoute } from '@/modules/classes/lib/http-response';
import { requireTutorActor } from '@/modules/classes/services/actor-context';
import {
  createManualStudentProfile,
  listTutorStudentProfiles,
} from '@/modules/classes/services/student-profile-service';

export async function GET(request: Request) {
  return runClassesApiRoute(request, {}, async () => {
    const actor = await requireTutorActor();
    const { searchParams } = new URL(request.url);
    return listTutorStudentProfiles(actor, {
      status: searchParams.get('status') ?? undefined,
      hasAccount: searchParams.get('hasAccount') ?? undefined,
      proficiencyLevel: searchParams.get('proficiencyLevel') ?? undefined,
      gradeLevel: searchParams.get('gradeLevel') ?? undefined,
      classId: searchParams.get('classId') ?? undefined,
      excludeClassId: searchParams.get('excludeClassId') ?? undefined,
      search: searchParams.get('search') ?? undefined,
      cursor: searchParams.get('cursor') ?? undefined,
      limit: searchParams.get('limit') ?? undefined,
    });
  });
}

export async function POST(request: Request) {
  return runClassesApiRoute(request, { mutation: true, successStatus: 201 }, async () => {
    const actor = await requireTutorActor();
    const body = await parseJsonBodyOrEmpty(request);
    return createManualStudentProfile(actor, body);
  });
}
