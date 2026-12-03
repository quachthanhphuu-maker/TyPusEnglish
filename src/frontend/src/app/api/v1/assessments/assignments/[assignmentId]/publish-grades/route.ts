import type { PublishAssignmentGradesInput } from '@/modules/assessments/contracts/assessment-contract';
import {
  parseJsonBodyOrEmpty,
  runAssessmentsApiRoute,
} from '@/modules/assessments/lib/http-response';
import { publishAssignmentGrades } from '@/modules/assessments/services/assignment-service';

export async function POST(
  request: Request,
  { params }: { params: { assignmentId: string } },
) {
  return runAssessmentsApiRoute(request, { mutation: true }, async () => {
    const body = (await parseJsonBodyOrEmpty(request)) as PublishAssignmentGradesInput;
    return publishAssignmentGrades(params.assignmentId, body);
  });
}
