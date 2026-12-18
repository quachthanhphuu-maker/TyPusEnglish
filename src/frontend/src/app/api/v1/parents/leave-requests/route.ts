import type {
  CreateParentLeaveRequestInput,
  ParentLeaveRequestStatus,
} from '@/modules/parents/contracts/parent-contract';
import {
  parseJsonBodyOrEmpty,
  runParentsApiRoute,
} from '@/modules/parents/lib/http-response';
import {
  requireParentActor,
  requireTutorActor,
} from '@/modules/parents/services/actor-context';
import {
  createParentLeaveRequest,
  listTutorParentLeaveRequests,
} from '@/modules/parents/services/portal-service';

export async function GET(request: Request) {
  return runParentsApiRoute(request, {}, async () => {
    const actor = await requireTutorActor();
    const { searchParams } = new URL(request.url);
    const status = (searchParams.get('status')?.trim() || undefined) as
      | ParentLeaveRequestStatus
      | 'ALL'
      | undefined;
    return listTutorParentLeaveRequests(actor, status);
  });
}

export async function POST(request: Request) {
  return runParentsApiRoute(
    request,
    { successStatus: 201, mutation: true },
    async () => {
      const actor = await requireParentActor();
      const body = (await parseJsonBodyOrEmpty(
        request,
      )) as CreateParentLeaveRequestInput;
      return createParentLeaveRequest(actor, body);
    },
  );
}
