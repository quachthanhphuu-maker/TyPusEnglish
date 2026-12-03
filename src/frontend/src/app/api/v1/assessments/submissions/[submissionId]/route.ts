import { AssessmentDomainError } from '@/modules/assessments/lib/errors';
import { runAssessmentsApiRoute } from '@/modules/assessments/lib/http-response';
import { getTutorSubmissionDetail } from '@/modules/assessments/services/submission-service';

export async function GET(
  request: Request,
  { params }: { params: { submissionId: string } },
) {
  return runAssessmentsApiRoute(request, {}, async () => {
    const detail = await getTutorSubmissionDetail(params.submissionId);
    if (!detail) {
      throw new AssessmentDomainError('SUBMISSION_NOT_FOUND');
    }
    return detail;
  });
}
