import type { UpsertFeePlanInput } from '@/modules/tuition/contracts/tuition-contract';
import {
  parseJsonBodyOrEmpty,
  runTuitionApiRoute,
} from '@/modules/tuition/lib/http-response';
import { requireTutorActor } from '@/modules/tuition/services/actor-context';
import {
  listTutorFeePlans,
  upsertFeePlan,
} from '@/modules/tuition/services/tuition-service';

export async function GET(request: Request) {
  return runTuitionApiRoute(request, {}, async () => {
    const actor = await requireTutorActor();
    const { searchParams } = new URL(request.url);
    const classId = searchParams.get('classId')?.trim() || undefined;
    return listTutorFeePlans(actor, classId);
  });
}

export async function POST(request: Request) {
  return runTuitionApiRoute(request, { mutation: true }, async () => {
    const actor = await requireTutorActor();
    const body = (await parseJsonBodyOrEmpty(request)) as UpsertFeePlanInput;
    return upsertFeePlan(actor, body);
  });
}
