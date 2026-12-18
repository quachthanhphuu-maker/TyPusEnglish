import type { RecordTutorPaymentInput } from '@/modules/tuition/contracts/tuition-contract';
import {
  parseJsonBodyOrEmpty,
  runTuitionApiRoute,
} from '@/modules/tuition/lib/http-response';
import { requireTutorActor } from '@/modules/tuition/services/actor-context';
import { recordTutorPayment } from '@/modules/tuition/services/tuition-service';

export async function POST(
  request: Request,
  { params }: { params: { chargeId: string } },
) {
  return runTuitionApiRoute(
    request,
    { successStatus: 201, mutation: true },
    async () => {
      const actor = await requireTutorActor();
      const body = (await parseJsonBodyOrEmpty(
        request,
      )) as RecordTutorPaymentInput;
      return recordTutorPayment(actor, params.chargeId, body);
    },
  );
}
