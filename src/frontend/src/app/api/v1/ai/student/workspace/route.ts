import { runAiApiRoute } from '@/modules/ai/lib/http-response';
import { requireStudentActor } from '@/modules/ai/services/actor-context';
import { getStudentAiWorkspaceBundle } from '@/modules/ai/services/student-tutor-service';

export async function GET(request: Request) {
  return runAiApiRoute(request, {}, async () => {
    const actor = await requireStudentActor();
    return getStudentAiWorkspaceBundle(actor);
  });
}
