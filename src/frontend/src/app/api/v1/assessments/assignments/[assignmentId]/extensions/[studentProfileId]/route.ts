import type { GrantAssignmentExtensionInput } from '@/modules/assessments/contracts/assessment-contract';
import {
  parseJsonBodyOrEmpty,
  runAssessmentsApiRoute,
} from '@/modules/assessments/lib/http-response';
import { grantStudentAssignmentExtension } from '@/modules/assessments/services/assignment-service';

export async function POST(
  request: Request,
  { params }: { params: { assignmentId: string; studentProfileId: string } },
) {
  return runAssessmentsApiRoute(request, { mutation: true }, async () => {
    const body = (await parseJsonBodyOrEmpty(request)) as GrantAssignmentExtensionInput;
    return grantStudentAssignmentExtension(
      params.assignmentId,
      params.studentProfileId,
      body,
    );
  });
}
