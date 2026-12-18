import { runReportsApiRoute } from '@/modules/reports/lib/http-response';
import { requireStudentActor } from '@/modules/reports/services/actor-context';
import { getStudentClassProgressAndReports } from '@/modules/reports/services/analytics-service';

export async function GET(
  request: Request,
  { params }: { params: { classId: string } },
) {
  return runReportsApiRoute(request, {}, async () => {
    const actor = await requireStudentActor();
    return getStudentClassProgressAndReports(actor, params.classId);
  });
}
