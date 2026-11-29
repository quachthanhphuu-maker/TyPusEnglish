import { parseJsonBodyOrEmpty, runClassesApiRoute } from '@/modules/classes/lib/http-response';
import { requireTutorActor } from '@/modules/classes/services/actor-context';
import { createTutorClass, listTutorClasses } from '@/modules/classes/services/class-service';

export async function GET(request: Request) {
  return runClassesApiRoute(request, {}, async () => {
    const actor = await requireTutorActor();
    const { searchParams } = new URL(request.url);
    return listTutorClasses(actor, {
      status: searchParams.get('status') ?? undefined,
      classType: searchParams.get('classType') ?? undefined,
      subjectCode: searchParams.get('subjectCode') ?? undefined,
      proficiencyLevel: searchParams.get('proficiencyLevel') ?? undefined,
      gradeLevel: searchParams.get('gradeLevel') ?? undefined,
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
    return createTutorClass(actor, body);
  });
}
