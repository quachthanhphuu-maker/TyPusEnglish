import type { UpdatePeriodicReportDraftInput } from '@/modules/reports/contracts/report-contract';
import { ReportDomainError } from '@/modules/reports/lib/errors';
import {
  parseJsonBodyOrEmpty,
  runReportsApiRoute,
} from '@/modules/reports/lib/http-response';
import { requireTutorActor } from '@/modules/reports/services/actor-context';
import {
  getTutorPeriodicReportDetail,
  updatePeriodicReportDraft,
} from '@/modules/reports/services/report-service';

export async function GET(
  request: Request,
  { params }: { params: { reportId: string } },
) {
  return runReportsApiRoute(request, {}, async () => {
    const actor = await requireTutorActor();
    const detail = await getTutorPeriodicReportDetail(actor, params.reportId);
    if (!detail) {
      throw new ReportDomainError('REPORT_NOT_FOUND');
    }
    return detail;
  });
}

export async function PATCH(
  request: Request,
  { params }: { params: { reportId: string } },
) {
  return runReportsApiRoute(request, { mutation: true }, async () => {
    const actor = await requireTutorActor();
    const body = (await parseJsonBodyOrEmpty(
      request,
    )) as UpdatePeriodicReportDraftInput;
    return updatePeriodicReportDraft(actor, params.reportId, body);
  });
}
