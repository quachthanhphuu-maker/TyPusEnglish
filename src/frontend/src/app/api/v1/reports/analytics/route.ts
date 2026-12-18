import { runReportsApiRoute } from '@/modules/reports/lib/http-response';
import { requireTutorActor } from '@/modules/reports/services/actor-context';
import { getTutorAnalyticsOverview } from '@/modules/reports/services/analytics-service';

export async function GET(request: Request) {
  return runReportsApiRoute(request, {}, async () => {
    const actor = await requireTutorActor();
    const { searchParams } = new URL(request.url);
    const classId = searchParams.get('classId')?.trim() || undefined;
    return getTutorAnalyticsOverview(actor, { classId });
  });
}
