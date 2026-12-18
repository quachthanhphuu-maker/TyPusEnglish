import type { ResolveParentLeaveRequestInput } from '@/modules/parents/contracts/parent-contract';
import {
  parseJsonBodyOrEmpty,
  runParentsApiRoute,
} from '@/modules/parents/lib/http-response';
import { requireTutorActor } from '@/modules/parents/services/actor-context';
import { resolveParentLeaveRequest } from '@/modules/parents/services/portal-service';

export async function POST(
  request: Request,
  { params }: { params: { requestId: string } },
) {
  return runParentsApiRoute(request, { mutation: true }, async () => {
    const actor = await requireTutorActor();
    const body = (await parseJsonBodyOrEmpty(
      request,
    )) as ResolveParentLeaveRequestInput;
    return resolveParentLeaveRequest(actor, params.requestId, body);
  });
}
