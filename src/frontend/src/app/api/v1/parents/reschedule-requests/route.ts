import {
  parseJsonBodyOrEmpty,
  runParentsApiRoute,
} from '@/modules/parents/lib/http-response';
import { requireParentActor } from '@/modules/parents/services/actor-context';
import { createParentRescheduleRequest } from '@/modules/parents/services/portal-service';
import {
  assertParentZod,
  CreateParentRescheduleApiSchema,
} from '@/modules/parents/validators/parent-validators';

export async function POST(request: Request) {
  return runParentsApiRoute(
    request,
    { successStatus: 201, mutation: true },
    async () => {
      const actor = await requireParentActor();
      const raw = await parseJsonBodyOrEmpty(request);
      const input = assertParentZod(CreateParentRescheduleApiSchema, raw);
      return createParentRescheduleRequest(
        actor,
        input.parentLinkId,
        input.lessonId,
        input.proposedStartAt,
        input.proposedEndAt,
        input.reason,
      );
    },
  );
}
