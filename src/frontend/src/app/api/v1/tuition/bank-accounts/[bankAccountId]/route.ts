import { runTuitionApiRoute } from '@/modules/tuition/lib/http-response';
import { requireTutorActor } from '@/modules/tuition/services/actor-context';
import { deleteTutorBankAccount } from '@/modules/tuition/services/tuition-service';

export async function DELETE(
  request: Request,
  { params }: { params: { bankAccountId: string } },
) {
  return runTuitionApiRoute(request, { mutation: true }, async () => {
    const actor = await requireTutorActor();
    return deleteTutorBankAccount(actor, params.bankAccountId);
  });
}
