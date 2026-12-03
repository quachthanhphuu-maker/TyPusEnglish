import type { GrantAssignmentExtensionInput } from '@/modules/assessments/contracts/assessment-contract';
import { AssessmentDomainError } from '@/modules/assessments/lib/errors';
import {
  parseJsonBodyOrEmpty,
  runAssessmentsApiRoute,
} from '@/modules/assessments/lib/http-response';
import { grantStudentAssignmentExtension } from '@/modules/assessments/services/assignment-service';

export async function POST(
  request: Request,
  { params }: { params: { assignmentId: string } },
) {
  return runAssessmentsApiRoute(request, { mutation: true }, async () => {
    const body = (await parseJsonBodyOrEmpty(request)) as GrantAssignmentExtensionInput & {
      studentProfileId?: string;
    };
    const studentProfileId =
      typeof body.studentProfileId === 'string' ? body.studentProfileId.trim() : '';
    if (!studentProfileId) {
      throw new AssessmentDomainError('VALIDATION_ERROR', {
        studentProfileId: 'STUDENT_PROFILE_ID_REQUIRED',
      });
    }
    return grantStudentAssignmentExtension(params.assignmentId, studentProfileId, {
      extendedDueAt: body.extendedDueAt,
      reason: body.reason ?? null,
    });
  });
}
