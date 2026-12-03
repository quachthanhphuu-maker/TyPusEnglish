import type { SubmitAssignmentWorkInput } from '@/modules/assessments/contracts/assessment-contract';
import {
  parseJsonBodyOrEmpty,
  runAssessmentsApiRoute,
} from '@/modules/assessments/lib/http-response';
import {
  listTutorSubmissionsForAssignment,
  submitStudentWork,
} from '@/modules/assessments/services/submission-service';

export async function GET(
  request: Request,
  { params }: { params: { assignmentId: string } },
) {
  return runAssessmentsApiRoute(request, {}, async () => {
    return listTutorSubmissionsForAssignment(params.assignmentId);
  });
}

export async function POST(
  request: Request,
  { params }: { params: { assignmentId: string } },
) {
  return runAssessmentsApiRoute(
    request,
    { mutation: true, successStatus: 201 },
    async () => {
      const body = (await parseJsonBodyOrEmpty(request)) as SubmitAssignmentWorkInput;
      return submitStudentWork(params.assignmentId, body);
    },
  );
}
