import {
  REVENUE_PERIOD_WINDOWS,
  type RevenuePeriodWindow,
} from '@/modules/tuition/contracts/tuition-contract';
import { runTuitionApiRoute } from '@/modules/tuition/lib/http-response';
import { requireTutorActor } from '@/modules/tuition/services/actor-context';
import { getTutorFinanceAnalytics } from '@/modules/tuition/services/finance-analytics-service';

export async function GET(request: Request) {
  return runTuitionApiRoute(request, {}, async () => {
    const actor = await requireTutorActor();
    const { searchParams } = new URL(request.url);
    const rawWindow = searchParams.get('window')?.trim() as
      | RevenuePeriodWindow
      | undefined;
    const window: RevenuePeriodWindow =
      rawWindow && REVENUE_PERIOD_WINDOWS.includes(rawWindow)
        ? rawWindow
        : 'MONTH';
    return getTutorFinanceAnalytics(actor, window);
  });
}
