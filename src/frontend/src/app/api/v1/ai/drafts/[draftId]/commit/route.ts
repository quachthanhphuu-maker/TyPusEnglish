import type { CommitReviewedAiDraftInput } from '@/modules/ai/contracts/ai-contract';
import {
  parseJsonBodyOrEmpty,
  runAiApiRoute,
} from '@/modules/ai/lib/http-response';
import { requireTutorActor } from '@/modules/ai/services/actor-context';
import { commitReviewedAiDraft } from '@/modules/ai/services/ai-authoring-service';

export async function POST(
  request: Request,
  { params }: { params: { draftId: string } },
) {
  return runAiApiRoute(request, { mutation: true }, async () => {
    const actor = await requireTutorActor();
    const body = (await parseJsonBodyOrEmpty(
      request,
      true,
    )) as CommitReviewedAiDraftInput;
    return commitReviewedAiDraft(actor, params.draftId, body);
  });
}
