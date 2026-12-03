import { runAssessmentsApiRoute } from '@/modules/assessments/lib/http-response';
import { listStudentAssignments } from '@/modules/assessments/services/assignment-service';

export async function GET(request: Request) {
  return runAssessmentsApiRoute(request, {}, async () => {
    const { searchParams } = new URL(request.url);
    return listStudentAssignments({
      classId: searchParams.get('classId') ?? undefined,
    });
  });
}
