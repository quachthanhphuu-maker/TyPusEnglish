import { runParentsApiRoute } from '@/modules/parents/lib/http-response';
import { requireTutorActor } from '@/modules/parents/services/actor-context';
import { listTutorActiveParentLinks } from '@/modules/parents/services/link-service';

export async function GET(request: Request) {
  return runParentsApiRoute(request, {}, async () => {
    const actor = await requireTutorActor();
    const { searchParams } = new URL(request.url);
    const classId = searchParams.get('classId')?.trim() || undefined;
    return listTutorActiveParentLinks(actor, classId);
  });
}
