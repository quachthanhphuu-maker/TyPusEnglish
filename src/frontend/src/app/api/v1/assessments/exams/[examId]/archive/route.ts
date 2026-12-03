import { runAssessmentsApiRoute } from '@/modules/assessments/lib/http-response';
import { archiveTutorExam } from '@/modules/assessments/services/exam-service';

export async function POST(
  request: Request,
  { params }: { params: { examId: string } },
) {
  return runAssessmentsApiRoute(request, { mutation: true }, async () => {
    return archiveTutorExam(params.examId);
  });
}
