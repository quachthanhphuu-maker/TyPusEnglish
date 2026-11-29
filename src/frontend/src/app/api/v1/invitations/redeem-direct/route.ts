import { parseJsonBodyOrEmpty, runClassesApiRoute } from '@/modules/classes/lib/http-response';
import { requireAuthenticatedActor } from '@/modules/classes/services/actor-context';
import { redeemDirectStudentInvite } from '@/modules/classes/services/invitation-service';

export async function POST(request: Request) {
  return runClassesApiRoute(request, { mutation: true }, async () => {
    const actor = await requireAuthenticatedActor();
    const body = (await parseJsonBodyOrEmpty(request)) as {
      token?: unknown;
      locale?: unknown;
    };
    const locale = body?.locale === 'en' ? 'en' : 'vi';
    return redeemDirectStudentInvite(actor, { token: body?.token }, locale);
  });
}
