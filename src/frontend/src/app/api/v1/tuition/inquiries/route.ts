import type { CreateTuitionInquiryInput } from '@/modules/tuition/contracts/tuition-contract';
import {
  parseJsonBodyOrEmpty,
  runTuitionApiRoute,
} from '@/modules/tuition/lib/http-response';
import { requireParentActor } from '@/modules/tuition/services/actor-context';
import { createTuitionInquiry } from '@/modules/tuition/services/tuition-service';

export async function POST(request: Request) {
  return runTuitionApiRoute(
    request,
    { successStatus: 201, mutation: true },
    async () => {
      const actor = await requireParentActor();
      const body = (await parseJsonBodyOrEmpty(
        request,
      )) as CreateTuitionInquiryInput;
      return createTuitionInquiry(actor, body);
    },
  );
}
