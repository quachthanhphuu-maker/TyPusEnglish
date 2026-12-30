import type { SaveAiExamDraftInput } from '@/modules/ai/contracts/exam-paper-schema';
import { AiDomainError } from '@/modules/ai/lib/errors';
import {
  parseJsonBodyOrEmpty,
  runAiApiRoute,
} from '@/modules/ai/lib/http-response';
import { requireTutorActor } from '@/modules/ai/services/actor-context';
import {
  getTutorAiDraftDetail,
  updateAiExamDraft,
} from '@/modules/ai/services/ai-authoring-service';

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

export async function PATCH(
  request: Request,
  { params }: { params: { draftId: string } },
) {
  return runAiApiRoute(request, { mutation: true }, async () => {
    const actor = await requireTutorActor();
    const body = (await parseJsonBodyOrEmpty(request)) as SaveAiExamDraftInput;
    return updateAiExamDraft(actor, params.draftId, body);
  });
}
