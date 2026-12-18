import { ReportDomainError } from '@/modules/reports/lib/errors';
import { runReportsApiRoute } from '@/modules/reports/lib/http-response';
import { requireTutorActor } from '@/modules/reports/services/actor-context';
import { getClassAnalyticsDetail } from '@/modules/reports/services/analytics-service';

export async function GET(
  request: Request,
  { params }: { params: { classId: string } },
) {
  return runReportsApiRoute(request, {}, async () => {
    const actor = await requireTutorActor();
    const detail = await getClassAnalyticsDetail(actor, params.classId);
    if (!detail) {
      throw new ReportDomainError('CLASS_NOT_FOUND');
    }
    return detail;
  });
}
