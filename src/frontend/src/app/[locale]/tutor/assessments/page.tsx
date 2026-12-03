import { listTutorExamsQuery } from '@/modules/assessments/queries';
import type { ExamSummaryDTO } from '@/modules/assessments/contracts/assessment-contract';
import { ExamBankClient } from './exam-bank-client';

export default async function TutorAssessmentsPage({
  params,
}: {
  params: { locale: string };
}) {
  const locale = params.locale === 'en' ? 'en' : 'vi';

  const exams = await listTutorExamsQuery({ status: 'ALL', limit: 100 }).catch(
    () => [] as ExamSummaryDTO[],
  );

  return <ExamBankClient locale={locale} initialExams={exams} />;
}
