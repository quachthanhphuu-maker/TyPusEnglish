import type { UpsertTutorBankAccountInput } from '@/modules/tuition/contracts/tuition-contract';
import {
  parseJsonBodyOrEmpty,
  runTuitionApiRoute,
} from '@/modules/tuition/lib/http-response';
import { requireTutorActor } from '@/modules/tuition/services/actor-context';
import {
  listTutorBankAccounts,
  upsertTutorBankAccount,
} from '@/modules/tuition/services/tuition-service';

export async function GET(request: Request) {
  return runTuitionApiRoute(request, {}, async () => {
    const actor = await requireTutorActor();
    return listTutorBankAccounts(actor);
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
      )) as UpsertTutorBankAccountInput;
      return upsertTutorBankAccount(actor, body);
    },
  );
}
