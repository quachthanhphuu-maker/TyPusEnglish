import { getStudentAssignmentDetailQuery } from '@/modules/assessments/queries';
import {
  StudentAssignmentNotFound,
  StudentAssignmentSolverClient,
} from './student-assignment-solver-client';

export default async function StudentAssignmentDetailPage({
  params,
}: {
  params: { locale: string; assignmentId: string };
}) {
  const locale = params.locale === 'en' ? 'en' : 'vi';

  const detail = await getStudentAssignmentDetailQuery(params.assignmentId).catch(
    () => null,
  );

  if (!detail) {
    return <StudentAssignmentNotFound locale={locale} />;
  }

  return <StudentAssignmentSolverClient locale={locale} initialDetail={detail} />;
}
