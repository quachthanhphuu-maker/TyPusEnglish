import type { UpdateLearningGoalInput } from '@/modules/reports/contracts/report-contract';
import {
  parseJsonBodyOrEmpty,
  runReportsApiRoute,
} from '@/modules/reports/lib/http-response';
import { requireGoalActor } from '@/modules/reports/services/actor-context';
import {
  deleteLearningGoal,
  updateLearningGoal,
} from '@/modules/reports/services/analytics-service';

export async function PATCH(
  request: Request,
  { params }: { params: { goalId: string } },
) {
  return runReportsApiRoute(request, { mutation: true }, async () => {
    const actor = await requireGoalActor();
    const body = (await parseJsonBodyOrEmpty(request)) as UpdateLearningGoalInput;
    return updateLearningGoal(actor, params.goalId, body);
  });
}

export async function DELETE(
  request: Request,
  { params }: { params: { goalId: string } },
) {
  return runReportsApiRoute(request, { mutation: true }, async () => {
    const actor = await requireGoalActor();
    return deleteLearningGoal(actor, params.goalId);
  });
}
