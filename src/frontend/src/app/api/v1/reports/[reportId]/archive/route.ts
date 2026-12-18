import { runReportsApiRoute } from '@/modules/reports/lib/http-response';
import { requireTutorActor } from '@/modules/reports/services/actor-context';
import { archivePeriodicReport } from '@/modules/reports/services/report-service';

export async function POST(
  request: Request,
  { params }: { params: { reportId: string } },
) {
  return runReportsApiRoute(request, { mutation: true }, async () => {
    const actor = await requireTutorActor();
    return archivePeriodicReport(actor, params.reportId);
  });
}
