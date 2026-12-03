import {
  getTutorAssignmentDetailQuery,
  getTutorSubmissionDetailQuery,
} from '@/modules/assessments/queries';
import {
  TutorSubmissionGradingClient,
  TutorSubmissionNotFound,
} from './tutor-submission-grading-client';

export default async function TutorSubmissionGradingPage({
  params,
}: {
  params: { locale: string; assignmentId: string; submissionId: string };
}) {
  const locale = params.locale === 'en' ? 'en' : 'vi';

  const [assignment, submission] = await Promise.all([
    getTutorAssignmentDetailQuery(params.assignmentId).catch(() => null),
    getTutorSubmissionDetailQuery(params.submissionId).catch(() => null),
  ]);

  if (!assignment || !submission || submission.assignmentId !== assignment.id) {
    return (
      <TutorSubmissionNotFound locale={locale} assignmentId={params.assignmentId} />
    );
  }

  return (
    <TutorSubmissionGradingClient
      locale={locale}
      assignment={assignment}
      initialSubmission={submission}
    />
  );
}
