import { runReportsApiRoute } from '@/modules/reports/lib/http-response';
import { requireStudentActor } from '@/modules/reports/services/actor-context';
import { markStudentReportOpened } from '@/modules/reports/services/report-service';

export async function POST(
  request: Request,
  { params }: { params: { versionId: string } },
) {
  return runReportsApiRoute(request, { mutation: true }, async () => {
    const actor = await requireStudentActor();
    return markStudentReportOpened(actor, params.versionId);
  });
}
