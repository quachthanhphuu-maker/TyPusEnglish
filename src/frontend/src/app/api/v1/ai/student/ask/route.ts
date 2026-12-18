import type { AskStudentAiTutorInput } from '@/modules/ai/contracts/ai-contract';
import {
  parseJsonBodyOrEmpty,
  runAiApiRoute,
} from '@/modules/ai/lib/http-response';
import { requireStudentActor } from '@/modules/ai/services/actor-context';
import { askStudentAiTutor } from '@/modules/ai/services/student-tutor-service';

export async function POST(request: Request) {
  return runAiApiRoute(
    request,
    { successStatus: 201, mutation: true },
    async () => {
      const actor = await requireStudentActor();
      const body = (await parseJsonBodyOrEmpty(
        request,
      )) as AskStudentAiTutorInput;
      return askStudentAiTutor(actor, body);
    },
  );
}
