import type { ResolveTuitionInquiryInput } from '@/modules/tuition/contracts/tuition-contract';
import {
  parseJsonBodyOrEmpty,
  runTuitionApiRoute,
} from '@/modules/tuition/lib/http-response';
import { requireTutorActor } from '@/modules/tuition/services/actor-context';
import { resolveTuitionInquiry } from '@/modules/tuition/services/tuition-service';

export async function POST(
  request: Request,
  { params }: { params: { inquiryId: string } },
) {
  return runTuitionApiRoute(request, { mutation: true }, async () => {
    const actor = await requireTutorActor();
    const body = (await parseJsonBodyOrEmpty(
      request,
    )) as ResolveTuitionInquiryInput;
    return resolveTuitionInquiry(actor, params.inquiryId, body);
  });
}
