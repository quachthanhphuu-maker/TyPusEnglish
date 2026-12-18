import type { ResolveRescheduleRequestInput } from '@/modules/lessons/contracts/lesson-contract';
import {
  parseJsonBodyOrEmpty,
  runLessonsApiRoute,
} from '@/modules/lessons/lib/http-response';
import { resolveTutorRescheduleRequest } from '@/modules/lessons/services/reschedule-service';

export async function POST(
  request: Request,
  { params }: { params: { requestId: string } },
) {
  return runLessonsApiRoute(request, { mutation: true }, async () => {
    const body = (await parseJsonBodyOrEmpty(request)) as ResolveRescheduleRequestInput;
    return resolveTutorRescheduleRequest(params.requestId, body);
  });
}
