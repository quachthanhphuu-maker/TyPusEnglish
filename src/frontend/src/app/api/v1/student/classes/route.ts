import { runClassesApiRoute } from '@/modules/classes/lib/http-response';
import { requireStudentActor } from '@/modules/classes/services/actor-context';
import { listStudentEnrolledClasses } from '@/modules/classes/services/class-service';

export async function GET(request: Request) {
  return runClassesApiRoute(request, {}, async () => {
    const actor = await requireStudentActor();
    const includeArchived = new URL(request.url).searchParams.get('includeArchived');
    return listStudentEnrolledClasses(actor, {
      includeArchived: includeArchived ?? false,
    });
  });
}
