import type { ReplyParentPedagogicalNoteInput } from '@/modules/parents/contracts/parent-contract';
import {
  parseJsonBodyOrEmpty,
  runParentsApiRoute,
} from '@/modules/parents/lib/http-response';
import { requireTutorActor } from '@/modules/parents/services/actor-context';
import { replyParentPedagogicalNote } from '@/modules/parents/services/portal-service';

export async function POST(
  request: Request,
  { params }: { params: { noteId: string } },
) {
  return runParentsApiRoute(request, { mutation: true }, async () => {
    const actor = await requireTutorActor();
    const body = (await parseJsonBodyOrEmpty(
      request,
    )) as ReplyParentPedagogicalNoteInput;
    return replyParentPedagogicalNote(actor, params.noteId, body);
  });
}
