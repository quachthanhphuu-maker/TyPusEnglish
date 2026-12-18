import {
  parseJsonBodyOrEmpty,
  runOpsApiRoute,
} from '@/modules/ops/lib/http-response';
import { requireTutorActor } from '@/modules/ops/services/actor-context';
import {
  listDatabaseBackupRecords,
  recordDatabaseBackupSnapshot,
} from '@/modules/ops/services/ops-service';

export async function GET(request: Request) {
  return runOpsApiRoute(request, {}, async () => {
    const actor = await requireTutorActor();
    return listDatabaseBackupRecords(actor);
  });
}

export async function POST(request: Request) {
  return runOpsApiRoute(
    request,
    { mutation: true, successStatus: 201 },
    async () => {
      const actor = await requireTutorActor();
      const body = (await parseJsonBodyOrEmpty(request, true)) as {
        backupLabel?: string;
        backupKind?: 'SCHEDULED' | 'MANUAL_SNAPSHOT';
      };
      return recordDatabaseBackupSnapshot(
        actor,
        body.backupLabel,
        body.backupKind === 'SCHEDULED' ? 'SCHEDULED' : 'MANUAL_SNAPSHOT',
      );
    },
  );
}
