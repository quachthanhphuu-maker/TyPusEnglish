import type { IssueParentInviteInput } from '@/modules/parents/contracts/parent-contract';
import {
  parseJsonBodyOrEmpty,
  runParentsApiRoute,
} from '@/modules/parents/lib/http-response';
import { requireTutorActor } from '@/modules/parents/services/actor-context';
import {
  issueParentInvitation,
  listTutorParentInvitations,
} from '@/modules/parents/services/link-service';

export async function GET(request: Request) {
  return runParentsApiRoute(request, {}, async () => {
    const actor = await requireTutorActor();
    const { searchParams } = new URL(request.url);
    const classId = searchParams.get('classId')?.trim() || undefined;
    return listTutorParentInvitations(actor, classId);
  });
}

export async function POST(request: Request) {
  return runParentsApiRoute(
    request,
    { successStatus: 201, mutation: true },
    async () => {
      const actor = await requireTutorActor();
      const body = (await parseJsonBodyOrEmpty(request)) as IssueParentInviteInput;
      return issueParentInvitation(actor, body);
    },
  );
}
