import type {
  AiDraftKind,
  AiReviewStatus,
} from '@/modules/ai/contracts/ai-contract';
import { AiDomainError } from '@/modules/ai/lib/errors';
import { runAiApiRoute } from '@/modules/ai/lib/http-response';
import { requireTutorActor } from '@/modules/ai/services/actor-context';
import { listTutorAiDrafts } from '@/modules/ai/services/ai-authoring-service';

const VALID_KINDS = new Set([
  'ALL',
  'EXAM_QUESTIONS',
  'TEACHING_TOOL',
  'WRITING_EVALUATION',
  'PROGRESS_INSIGHT',
]);

const VALID_STATUSES = new Set([
  'ALL',
  'DRAFT_PENDING_REVIEW',
  'APPROVED_COMMITTED',
  'DISCARDED',
]);

export async function GET(request: Request) {
  return runAiApiRoute(request, {}, async () => {
    const actor = await requireTutorActor();
    const url = new URL(request.url);
    const kindParam = url.searchParams.get('kind');
    const statusParam = url.searchParams.get('reviewStatus');

    if (kindParam && !VALID_KINDS.has(kindParam)) {
      throw new AiDomainError('VALIDATION_ERROR', { kind: 'INVALID_FILTER' });
    }
    if (statusParam && !VALID_STATUSES.has(statusParam)) {
      throw new AiDomainError('VALIDATION_ERROR', {
        reviewStatus: 'INVALID_FILTER',
      });
    }

    return listTutorAiDrafts(actor, {
      ...(kindParam ? { kind: kindParam as AiDraftKind | 'ALL' } : {}),
      ...(statusParam
        ? { reviewStatus: statusParam as AiReviewStatus | 'ALL' }
        : {}),
    });
  });
}
