import type {
  CreateExamInput,
  ExamStatus,
  ProficiencyLevel,
  QuestionType,
  SubjectCode,
} from '@/modules/assessments/contracts/assessment-contract';
import {
  parseJsonBodyOrEmpty,
  runAssessmentsApiRoute,
} from '@/modules/assessments/lib/http-response';
import {
  createTutorExam,
  listTutorExams,
} from '@/modules/assessments/services/exam-service';

export async function GET(request: Request) {
  return runAssessmentsApiRoute(request, {}, async () => {
    const { searchParams } = new URL(request.url);
    const limitParam = searchParams.get('limit');
    return listTutorExams({
      status: (searchParams.get('status') as ExamStatus | 'ALL') ?? undefined,
      subjectCode: (searchParams.get('subjectCode') as SubjectCode | 'ALL') ?? undefined,
      proficiencyLevel:
        (searchParams.get('proficiencyLevel') as ProficiencyLevel | 'ALL') ?? undefined,
      questionType: (searchParams.get('questionType') as QuestionType) ?? undefined,
      search: searchParams.get('search') ?? undefined,
      limit: limitParam ? parseInt(limitParam, 10) : undefined,
      cursor: searchParams.get('cursor') ?? undefined,
    });
  });
}

export async function POST(request: Request) {
  return runAssessmentsApiRoute(
    request,
    { mutation: true, successStatus: 201 },
    async () => {
      const body = (await parseJsonBodyOrEmpty(request)) as CreateExamInput;
      return createTutorExam(body);
    },
  );
}
