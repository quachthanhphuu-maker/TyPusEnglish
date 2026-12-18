import type { UpsertClassAiPolicyInput } from '@/modules/ai/contracts/ai-contract';
import {
  parseJsonBodyOrEmpty,
  runAiApiRoute,
} from '@/modules/ai/lib/http-response';
import { requireTutorActor } from '@/modules/ai/services/actor-context';
import {
  listTutorClassAiPolicies,
  upsertClassAiPolicy,
} from '@/modules/ai/services/student-tutor-service';

export async function GET(request: Request) {
  return runAiApiRoute(request, {}, async () => {
    const actor = await requireTutorActor();
    return listTutorClassAiPolicies(actor);
  });
}

export async function POST(request: Request) {
  return runAiApiRoute(request, { mutation: true }, async () => {
    const actor = await requireTutorActor();
    const body = (await parseJsonBodyOrEmpty(
      request,
    )) as UpsertClassAiPolicyInput;
    return upsertClassAiPolicy(actor, body);
  });
}
