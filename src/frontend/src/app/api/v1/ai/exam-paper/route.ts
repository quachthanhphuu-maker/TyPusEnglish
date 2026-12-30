import type { GenerateExamPaperInput } from '@/modules/ai/contracts/exam-paper-schema';
import {
  parseJsonBodyOrEmpty,
  runAiApiRoute,
} from '@/modules/ai/lib/http-response';
import { requireTutorActor } from '@/modules/ai/services/actor-context';
import { generateStructuredExamPaperDraft } from '@/modules/ai/services/ai-authoring-service';

export async function POST(request: Request) {
  return runAiApiRoute(request, { successStatus: 201, mutation: true }, async () => {
    const actor = await requireTutorActor();
    const body = (await parseJsonBodyOrEmpty(request)) as GenerateExamPaperInput;
    return generateStructuredExamPaperDraft(actor, body);
  });
}
