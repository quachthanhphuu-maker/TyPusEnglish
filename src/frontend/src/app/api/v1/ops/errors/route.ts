import type { LogClientErrorInput } from '@/modules/ops/contracts/ops-contract';
import {
  parseJsonBodyOrEmpty,
  runOpsApiRoute,
} from '@/modules/ops/lib/http-response';
import { getCurrentActor } from '@/modules/ops/services/actor-context';
import { recordAppErrorLog } from '@/modules/ops/services/ops-service';

export async function POST(request: Request) {
  return runOpsApiRoute(
    request,
    { mutation: true, successStatus: 201 },
    async () => {
      const actor = await getCurrentActor();
      const body = (await parseJsonBodyOrEmpty(request)) as LogClientErrorInput;
      return recordAppErrorLog({ ...body, source: 'FRONTEND' }, actor);
    },
  );
}
