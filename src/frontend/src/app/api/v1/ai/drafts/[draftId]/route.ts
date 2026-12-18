import { AiDomainError } from '@/modules/ai/lib/errors';
import { runAiApiRoute } from '@/modules/ai/lib/http-response';
import { requireTutorActor } from '@/modules/ai/services/actor-context';
import { getTutorAiDraftDetail } from '@/modules/ai/services/ai-authoring-service';

export async function GET(
  request: Request,
  { params }: { params: { draftId: string } },
) {
  return runAiApiRoute(request, {}, async () => {
    const actor = await requireTutorActor();
    const detail = await getTutorAiDraftDetail(actor, params.draftId);
    if (!detail) {
      throw new AiDomainError('DRAFT_NOT_FOUND');
    }
    return detail;
  });
}
