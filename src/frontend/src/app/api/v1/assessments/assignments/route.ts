import type {
  AssignmentStatus,
  CreateAssignmentInput,
} from '@/modules/assessments/contracts/assessment-contract';
import {
  parseJsonBodyOrEmpty,
  runAssessmentsApiRoute,
} from '@/modules/assessments/lib/http-response';
import {
  createTutorAssignment,
  listTutorAssignments,
} from '@/modules/assessments/services/assignment-service';

export async function GET(request: Request) {
  return runAssessmentsApiRoute(request, {}, async () => {
    const { searchParams } = new URL(request.url);
    return listTutorAssignments({
      classId: searchParams.get('classId') ?? undefined,
      status: (searchParams.get('status') as AssignmentStatus | 'ALL') ?? undefined,
    });
  });
}

export async function POST(request: Request) {
  return runAssessmentsApiRoute(
    request,
    { mutation: true, successStatus: 201 },
    async () => {
      const body = (await parseJsonBodyOrEmpty(request)) as CreateAssignmentInput;
      return createTutorAssignment(body);
    },
  );
}
