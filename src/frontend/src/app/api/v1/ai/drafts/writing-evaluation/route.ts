import type { GenerateAiWritingEvaluationInput } from '@/modules/ai/contracts/ai-contract';
import {
  parseJsonBodyOrEmpty,
  runAiApiRoute,
} from '@/modules/ai/lib/http-response';
import { requireTutorActor } from '@/modules/ai/services/actor-context';
import { generateAiWritingEvaluation } from '@/modules/ai/services/ai-authoring-service';

export async function POST(request: Request) {
  return runAiApiRoute(
    request,
    { successStatus: 201, mutation: true },
    async () => {
      const actor = await requireTutorActor();
      const body = (await parseJsonBodyOrEmpty(
        request,
      )) as GenerateAiWritingEvaluationInput;
      return generateAiWritingEvaluation(actor, body);
    },
  );
}
