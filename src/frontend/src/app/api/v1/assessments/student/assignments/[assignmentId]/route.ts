import { AssessmentDomainError } from '@/modules/assessments/lib/errors';
import { runAssessmentsApiRoute } from '@/modules/assessments/lib/http-response';
import { getStudentAssignmentDetail } from '@/modules/assessments/services/assignment-service';

export async function GET(
  request: Request,
  { params }: { params: { assignmentId: string } },
) {
  return runAssessmentsApiRoute(request, {}, async () => {
    const detail = await getStudentAssignmentDetail(params.assignmentId);
    if (!detail) {
      throw new AssessmentDomainError('ASSIGNMENT_NOT_FOUND');
    }
    return detail;
  });
}
