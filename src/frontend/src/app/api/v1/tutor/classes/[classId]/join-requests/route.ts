import type { JoinRequestStatus } from '@/modules/classes/contracts/class-contract';
import { JOIN_REQUEST_STATUSES } from '@/modules/classes/contracts/class-contract';
import { ClassDomainError } from '@/modules/classes/lib/errors';
import { runClassesApiRoute } from '@/modules/classes/lib/http-response';
import { requireTutorActor } from '@/modules/classes/services/actor-context';
import { listTutorClassJoinRequests } from '@/modules/classes/services/invitation-service';

interface RouteContext {
  params: { classId: string };
}

export async function GET(request: Request, { params }: RouteContext) {
  return runClassesApiRoute(request, {}, async () => {
    const actor = await requireTutorActor();
    const statusParam = new URL(request.url).searchParams.get('status');
    let status: JoinRequestStatus | undefined;
    if (statusParam) {
      if (!(JOIN_REQUEST_STATUSES as readonly string[]).includes(statusParam)) {
        throw new ClassDomainError('VALIDATION_ERROR', { status: 'INVALID_STATUS' });
      }
      status = statusParam as JoinRequestStatus;
    }
    return listTutorClassJoinRequests(actor, params.classId, status);
  });
}
