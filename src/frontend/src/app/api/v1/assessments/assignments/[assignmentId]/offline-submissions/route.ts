import type { TutorOfflineSubmissionInput } from '@/modules/assessments/contracts/assessment-contract';
import {
  parseJsonBodyOrEmpty,
  runAssessmentsApiRoute,
} from '@/modules/assessments/lib/http-response';
import { tutorRecordOfflineSubmission } from '@/modules/assessments/services/submission-service';

export async function POST(
  request: Request,
  { params }: { params: { assignmentId: string } },
) {
  return runAssessmentsApiRoute(
    request,
    { mutation: true, successStatus: 201 },
    async () => {
      const body = (await parseJsonBodyOrEmpty(request)) as TutorOfflineSubmissionInput;
      return tutorRecordOfflineSubmission(params.assignmentId, body);
    },
  );
}
