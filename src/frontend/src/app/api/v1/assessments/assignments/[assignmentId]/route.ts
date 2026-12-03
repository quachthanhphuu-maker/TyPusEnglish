import type { UpdateAssignmentInput } from '@/modules/assessments/contracts/assessment-contract';
import { AssessmentDomainError } from '@/modules/assessments/lib/errors';
import {
  parseJsonBodyOrEmpty,
  runAssessmentsApiRoute,
} from '@/modules/assessments/lib/http-response';
import {
  getTutorAssignmentDetail,
  updateTutorAssignment,
} from '@/modules/assessments/services/assignment-service';

export async function GET(
  request: Request,
  { params }: { params: { assignmentId: string } },
) {
  return runAssessmentsApiRoute(request, {}, async () => {
    const detail = await getTutorAssignmentDetail(params.assignmentId);
    if (!detail) {
      throw new AssessmentDomainError('ASSIGNMENT_NOT_FOUND');
    }
    return detail;
  });
}

export async function PATCH(
  request: Request,
  { params }: { params: { assignmentId: string } },
) {
  return runAssessmentsApiRoute(request, { mutation: true }, async () => {
    const body = (await parseJsonBodyOrEmpty(request)) as UpdateAssignmentInput;
    return updateTutorAssignment(params.assignmentId, body);
  });
}
