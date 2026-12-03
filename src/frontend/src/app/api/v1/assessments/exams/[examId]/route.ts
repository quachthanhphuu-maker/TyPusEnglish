import type { UpdateExamInput } from '@/modules/assessments/contracts/assessment-contract';
import { AssessmentDomainError } from '@/modules/assessments/lib/errors';
import {
  parseJsonBodyOrEmpty,
  runAssessmentsApiRoute,
} from '@/modules/assessments/lib/http-response';
import {
  getTutorExamDetail,
  updateTutorExam,
} from '@/modules/assessments/services/exam-service';

export async function GET(
  request: Request,
  { params }: { params: { examId: string } },
) {
  return runAssessmentsApiRoute(request, {}, async () => {
    const detail = await getTutorExamDetail(params.examId);
    if (!detail) {
      throw new AssessmentDomainError('EXAM_NOT_FOUND');
    }
    return detail;
  });
}

export async function PATCH(
  request: Request,
  { params }: { params: { examId: string } },
) {
  return runAssessmentsApiRoute(request, { mutation: true }, async () => {
    const body = (await parseJsonBodyOrEmpty(request)) as UpdateExamInput;
    return updateTutorExam(params.examId, body);
  });
}
