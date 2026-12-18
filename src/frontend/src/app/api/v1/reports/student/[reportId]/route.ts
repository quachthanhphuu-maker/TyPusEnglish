import { ReportDomainError } from '@/modules/reports/lib/errors';
import { runReportsApiRoute } from '@/modules/reports/lib/http-response';
import { requireStudentActor } from '@/modules/reports/services/actor-context';
import { getStudentPublishedReportDetail } from '@/modules/reports/services/report-service';

export async function GET(
  request: Request,
  { params }: { params: { reportId: string } },
) {
  return runReportsApiRoute(request, {}, async () => {
    const actor = await requireStudentActor();
    const version = await getStudentPublishedReportDetail(actor, params.reportId);
    if (!version) {
      throw new ReportDomainError('REPORT_NOT_FOUND');
    }
    return version;
  });
}
