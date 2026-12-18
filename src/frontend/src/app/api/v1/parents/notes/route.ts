import type { CreateParentPedagogicalNoteInput } from '@/modules/parents/contracts/parent-contract';
import {
  parseJsonBodyOrEmpty,
  runParentsApiRoute,
} from '@/modules/parents/lib/http-response';
import {
  requireAuthenticatedActor,
  requireTutorActor,
} from '@/modules/parents/services/actor-context';
import {
  createParentPedagogicalNote,
  listTutorParentPedagogicalNotes,
} from '@/modules/parents/services/portal-service';

export async function GET(request: Request) {
  return runParentsApiRoute(request, {}, async () => {
    const actor = await requireTutorActor();
    const { searchParams } = new URL(request.url);
    const classId = searchParams.get('classId')?.trim() || undefined;
    return listTutorParentPedagogicalNotes(actor, classId);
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
      )) as CreateParentPedagogicalNoteInput;
      return createParentPedagogicalNote(actor, body);
    },
  );
}
