import { ReportDomainError } from '@/modules/reports/lib/errors';
import { runReportsApiRoute } from '@/modules/reports/lib/http-response';
import { requireTutorActor } from '@/modules/reports/services/actor-context';
import { getTutorStudentAnalyticsDetail } from '@/modules/reports/services/analytics-service';

export async function GET(
  request: Request,
  { params }: { params: { studentProfileId: string } },
) {
  return runReportsApiRoute(request, {}, async () => {
    const actor = await requireTutorActor();
    const { searchParams } = new URL(request.url);
    const classId = searchParams.get('classId')?.trim() || undefined;
    const detail = await getTutorStudentAnalyticsDetail(
      actor,
      params.studentProfileId,
      classId,
    );
    if (!detail) {
      throw new ReportDomainError('STUDENT_PROFILE_NOT_FOUND');
    }
    return detail;
  });
}
