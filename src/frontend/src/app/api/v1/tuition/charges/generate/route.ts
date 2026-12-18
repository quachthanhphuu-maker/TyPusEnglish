import type { GenerateCompletedLessonChargesInput } from '@/modules/tuition/contracts/tuition-contract';
import {
  parseJsonBodyOrEmpty,
  runTuitionApiRoute,
} from '@/modules/tuition/lib/http-response';
import { requireTutorActor } from '@/modules/tuition/services/actor-context';
import { generateCompletedLessonCharges } from '@/modules/tuition/services/tuition-service';

export async function POST(request: Request) {
  return runTuitionApiRoute(request, { mutation: true }, async () => {
    const actor = await requireTutorActor();
    const body = (await parseJsonBodyOrEmpty(
      request,
    )) as GenerateCompletedLessonChargesInput;
    return generateCompletedLessonCharges(actor, body);
  });
}
