import { getTutorPeriodicReportDetailQuery } from '@/modules/reports/queries';
import {
  TutorReportDetailClient,
  TutorReportNotFound,
} from './tutor-report-detail-client';

export default async function TutorReportDetailPage({
  params,
}: {
  params: { locale: string; reportId: string };
}) {
  const locale = params.locale === 'en' ? 'en' : 'vi';
  const detail = await getTutorPeriodicReportDetailQuery(params.reportId);

  if (!detail) {
    return <TutorReportNotFound locale={locale} />;
  }

  return <TutorReportDetailClient locale={locale} initialDetail={detail} />;
}
