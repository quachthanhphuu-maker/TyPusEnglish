import { notFound } from 'next/navigation';
import { getTutorExamDetailQuery } from '@/modules/assessments/queries';
import { ExamPrintClient } from './exam-print-client';

export const dynamic = 'force-dynamic';

export default async function TutorExamPrintPage({
  params,
}: {
  params: { locale: string; id: string };
}) {
  const locale = params.locale === 'en' ? 'en' : 'vi';
  const exam = await getTutorExamDetailQuery(params.id).catch(() => null);

  if (!exam) {
    notFound();
  }

  return <ExamPrintClient locale={locale} exam={exam} />;
}
