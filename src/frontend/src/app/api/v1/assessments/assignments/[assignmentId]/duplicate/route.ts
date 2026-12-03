import { runAssessmentsApiRoute } from '@/modules/assessments/lib/http-response';
import { duplicateTutorAssignment } from '@/modules/assessments/services/assignment-service';

export async function POST(
  request: Request,
  { params }: { params: { assignmentId: string } },
) {
  return runAssessmentsApiRoute(
    request,
    { mutation: true, successStatus: 201 },
    async () => {
      return duplicateTutorAssignment(params.assignmentId);
    },
  );
}
