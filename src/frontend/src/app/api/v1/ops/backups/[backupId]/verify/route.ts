import { runOpsApiRoute } from '@/modules/ops/lib/http-response';
import { requireTutorActor } from '@/modules/ops/services/actor-context';
import { verifyDatabaseBackupIntegrity } from '@/modules/ops/services/ops-service';

export async function POST(
  request: Request,
  context: { params: { backupId: string } },
) {
  return runOpsApiRoute(request, { mutation: true }, async () => {
    const actor = await requireTutorActor();
    return verifyDatabaseBackupIntegrity(actor, context.params.backupId);
  });
}
