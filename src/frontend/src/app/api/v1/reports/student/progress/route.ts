import { runReportsApiRoute } from '@/modules/reports/lib/http-response';
import { requireStudentActor } from '@/modules/reports/services/actor-context';
import { getStudentPersonalProgressBundle } from '@/modules/reports/services/analytics-service';

export async function GET(request: Request) {
  return runReportsApiRoute(request, {}, async () => {
    const actor = await requireStudentActor();
    return getStudentPersonalProgressBundle(actor);
  });
}
