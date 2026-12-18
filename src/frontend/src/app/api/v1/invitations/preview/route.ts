import { runClassesApiRoute } from '@/modules/classes/lib/http-response';
import {
  previewClassCodeInvitation,
  previewDirectStudentInvitation,
} from '@/modules/classes/services/invitation-service';

export async function GET(request: Request) {
  return runClassesApiRoute(request, {}, async () => {
    const searchParams = new URL(request.url).searchParams;
    const code = searchParams.get('code');
    if (code !== null) {
      return previewClassCodeInvitation(code);
    }
    const token = searchParams.get('token') ?? '';
    return previewDirectStudentInvitation(token);
  });
}
