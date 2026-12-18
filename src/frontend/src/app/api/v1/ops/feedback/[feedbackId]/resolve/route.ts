import type { ResolveUserFeedbackInput } from '@/modules/ops/contracts/ops-contract';
import {
  parseJsonBodyOrEmpty,
  runOpsApiRoute,
} from '@/modules/ops/lib/http-response';
import { requireTutorActor } from '@/modules/ops/services/actor-context';
import { resolveUserFeedbackReport } from '@/modules/ops/services/ops-service';

export async function POST(
  request: Request,
  context: { params: { feedbackId: string } },
) {
  return runOpsApiRoute(request, { mutation: true }, async () => {
    const actor = await requireTutorActor();
    const body = (await parseJsonBodyOrEmpty(
      request,
    )) as ResolveUserFeedbackInput;
    return resolveUserFeedbackReport(actor, context.params.feedbackId, body);
  });
}
