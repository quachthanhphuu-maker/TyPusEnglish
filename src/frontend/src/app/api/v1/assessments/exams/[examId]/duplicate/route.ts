import { runAssessmentsApiRoute } from '@/modules/assessments/lib/http-response';
import { duplicateTutorExam } from '@/modules/assessments/services/exam-service';

export async function POST(
  request: Request,
  { params }: { params: { examId: string } },
) {
  return runAssessmentsApiRoute(
    request,
    { mutation: true, successStatus: 201 },
    async () => {
      return duplicateTutorExam(params.examId);
    },
  );
}
