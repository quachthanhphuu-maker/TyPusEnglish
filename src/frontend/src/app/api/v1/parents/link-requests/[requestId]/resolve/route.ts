import type { ResolveParentLinkRequestInput } from '@/modules/parents/contracts/parent-contract';
import {
  parseJsonBodyOrEmpty,
  runParentsApiRoute,
} from '@/modules/parents/lib/http-response';
import { requireTutorActor } from '@/modules/parents/services/actor-context';
import { resolveParentLinkRequest } from '@/modules/parents/services/link-service';

export async function POST(
  request: Request,
  { params }: { params: { requestId: string } },
) {
  return runParentsApiRoute(request, { mutation: true }, async () => {
    const actor = await requireTutorActor();
    const body = (await parseJsonBodyOrEmpty(
      request,
    )) as ResolveParentLinkRequestInput;
    return resolveParentLinkRequest(actor, params.requestId, body);
  });
}
