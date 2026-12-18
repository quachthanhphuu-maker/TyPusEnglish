import type { CreateLearningGoalInput } from '@/modules/reports/contracts/report-contract';
import {
  parseJsonBodyOrEmpty,
  runReportsApiRoute,
} from '@/modules/reports/lib/http-response';
import { requireGoalActor } from '@/modules/reports/services/actor-context';
import { createLearningGoal } from '@/modules/reports/services/analytics-service';

export async function POST(request: Request) {
  return runReportsApiRoute(
    request,
    { successStatus: 201, mutation: true },
    async () => {
      const actor = await requireGoalActor();
      const body = (await parseJsonBodyOrEmpty(request)) as CreateLearningGoalInput;
      return createLearningGoal(actor, body);
    },
  );
}
