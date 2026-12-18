import type { RedeemParentInviteInput } from '@/modules/parents/contracts/parent-contract';
import {
  parseJsonBodyOrEmpty,
  runParentsApiRoute,
} from '@/modules/parents/lib/http-response';
import { requireAuthenticatedActor } from '@/modules/parents/services/actor-context';
import { redeemParentInvitation } from '@/modules/parents/services/link-service';

export async function POST(request: Request) {
  return runParentsApiRoute(request, { mutation: true }, async () => {
    const actor = await requireAuthenticatedActor();
    const body = (await parseJsonBodyOrEmpty(request)) as RedeemParentInviteInput;
    return redeemParentInvitation(actor, body);
  });
}
