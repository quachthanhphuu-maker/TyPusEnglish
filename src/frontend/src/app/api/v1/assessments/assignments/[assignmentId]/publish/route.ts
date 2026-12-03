import { runAssessmentsApiRoute } from '@/modules/assessments/lib/http-response';
import { publishTutorAssignment } from '@/modules/assessments/services/assignment-service';

export async function POST(
  request: Request,
  { params }: { params: { assignmentId: string } },
) {
  return runAssessmentsApiRoute(request, { mutation: true }, async () => {
    return publishTutorAssignment(params.assignmentId);
  });
}
