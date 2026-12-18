import type {
  ParentLinkRequestStatus,
  SubmitParentLinkRequestInput,
} from '@/modules/parents/contracts/parent-contract';
import {
  parseJsonBodyOrEmpty,
  runParentsApiRoute,
} from '@/modules/parents/lib/http-response';
import {
  requireAuthenticatedActor,
  requireTutorActor,
} from '@/modules/parents/services/actor-context';
import {
  listTutorParentLinkRequests,
  submitParentLinkRequest,
} from '@/modules/parents/services/link-service';

export async function GET(request: Request) {
  return runParentsApiRoute(request, {}, async () => {
    const actor = await requireTutorActor();
    const { searchParams } = new URL(request.url);
    const status = (searchParams.get('status')?.trim() || undefined) as
      | ParentLinkRequestStatus
      | 'ALL'
      | undefined;
    return listTutorParentLinkRequests(actor, status);
  });
}

export async function POST(request: Request) {
  return runParentsApiRoute(
    request,
    { successStatus: 201, mutation: true },
    async () => {
      const actor = await requireAuthenticatedActor();
      const body = (await parseJsonBodyOrEmpty(
        request,
      )) as SubmitParentLinkRequestInput;
      return submitParentLinkRequest(actor, body);
    },
  );
}
