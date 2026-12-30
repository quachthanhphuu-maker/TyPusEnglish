import type { RegenerateSingleQuestionInput } from '@/modules/ai/contracts/exam-paper-schema';
import {
  parseJsonBodyOrEmpty,
  runAiApiRoute,
} from '@/modules/ai/lib/http-response';
import { requireTutorActor } from '@/modules/ai/services/actor-context';
import { regenerateSingleExamQuestion } from '@/modules/ai/services/ai-authoring-service';

export async function POST(
  request: Request,
  { params }: { params: { draftId: string } },
) {
  return runAiApiRoute(request, { mutation: true }, async () => {
    const actor = await requireTutorActor();
    const body = (await parseJsonBodyOrEmpty(request)) as RegenerateSingleQuestionInput;
    return regenerateSingleExamQuestion(actor, params.draftId, body);
  });
}
