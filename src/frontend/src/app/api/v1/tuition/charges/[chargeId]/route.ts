import type { AdjustTuitionChargeInput } from '@/modules/tuition/contracts/tuition-contract';
import { TuitionDomainError } from '@/modules/tuition/lib/errors';
import {
  parseJsonBodyOrEmpty,
  runTuitionApiRoute,
} from '@/modules/tuition/lib/http-response';
import { requireTutorActor } from '@/modules/tuition/services/actor-context';
import {
  adjustTuitionCharge,
  getTutorTuitionChargeDetail,
} from '@/modules/tuition/services/tuition-service';

export async function GET(
  request: Request,
  { params }: { params: { chargeId: string } },
) {
  return runTuitionApiRoute(request, {}, async () => {
    const actor = await requireTutorActor();
    const detail = await getTutorTuitionChargeDetail(actor, params.chargeId);
    if (!detail) {
      throw new TuitionDomainError('CHARGE_NOT_FOUND');
    }
    return detail;
  });
}

export async function PATCH(
  request: Request,
  { params }: { params: { chargeId: string } },
) {
  return runTuitionApiRoute(request, { mutation: true }, async () => {
    const actor = await requireTutorActor();
    const body = (await parseJsonBodyOrEmpty(
      request,
    )) as AdjustTuitionChargeInput;
    return adjustTuitionCharge(actor, params.chargeId, body);
  });
}
