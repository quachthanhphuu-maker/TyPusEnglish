import type { GradeSubmissionInput } from '@/modules/assessments/contracts/assessment-contract';
import {
  parseJsonBodyOrEmpty,
  runAssessmentsApiRoute,
} from '@/modules/assessments/lib/http-response';
import { gradeTutorSubmission } from '@/modules/assessments/services/submission-service';

export async function POST(
  request: Request,
  { params }: { params: { submissionId: string } },
) {
  return runAssessmentsApiRoute(request, { mutation: true }, async () => {
    const body = (await parseJsonBodyOrEmpty(request)) as GradeSubmissionInput;
    return gradeTutorSubmission(params.submissionId, body);
  });
}
