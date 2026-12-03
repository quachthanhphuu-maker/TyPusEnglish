import { runClassesApiRoute } from '@/modules/classes/lib/http-response';
import { previewDirectStudentInvitation } from '@/modules/classes/services/invitation-service';

export async function GET(request: Request) {
  return runClassesApiRoute(request, {}, async () => {
    const token = new URL(request.url).searchParams.get('token') ?? '';
    return previewDirectStudentInvitation(token);
  });
}
