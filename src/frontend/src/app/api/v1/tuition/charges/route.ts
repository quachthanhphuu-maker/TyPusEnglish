import type {
  CreateManualChargeInput,
  TuitionChargeStatus,
} from '@/modules/tuition/contracts/tuition-contract';
import {
  parseJsonBodyOrEmpty,
  runTuitionApiRoute,
} from '@/modules/tuition/lib/http-response';
import { requireTutorActor } from '@/modules/tuition/services/actor-context';
import {
  createManualCharge,
  listTutorTuitionCharges,
} from '@/modules/tuition/services/tuition-service';

export async function GET(request: Request) {
  return runTuitionApiRoute(request, {}, async () => {
    const actor = await requireTutorActor();
    const { searchParams } = new URL(request.url);
    const classId = searchParams.get('classId')?.trim() || undefined;
    const enrollmentId = searchParams.get('enrollmentId')?.trim() || undefined;
    const billingMonth = searchParams.get('billingMonth')?.trim() || undefined;
    const status = (searchParams.get('status')?.trim() || undefined) as
      | TuitionChargeStatus
      | 'ALL'
      | undefined;
    return listTutorTuitionCharges(actor, {
      classId,
      enrollmentId,
      billingMonth,
      status,
    });
  });
}

export async function POST(request: Request) {
  return runTuitionApiRoute(
    request,
    { successStatus: 201, mutation: true },
    async () => {
      const actor = await requireTutorActor();
      const body = (await parseJsonBodyOrEmpty(
        request,
      )) as CreateManualChargeInput;
      return createManualCharge(actor, body);
    },
  );
}
