import type { PublishPeriodicReportInput } from '@/modules/reports/contracts/report-contract';
import {
  parseJsonBodyOrEmpty,
  runReportsApiRoute,
} from '@/modules/reports/lib/http-response';
import { requireTutorActor } from '@/modules/reports/services/actor-context';
import { publishPeriodicReport } from '@/modules/reports/services/report-service';

export async function POST(
  request: Request,
  { params }: { params: { reportId: string } },
) {
  return runReportsApiRoute(request, { mutation: true }, async () => {
    const actor = await requireTutorActor();
    const body = (await parseJsonBodyOrEmpty(
      request,
      true,
    )) as PublishPeriodicReportInput;
    return publishPeriodicReport(actor, params.reportId, body);
  });
}
