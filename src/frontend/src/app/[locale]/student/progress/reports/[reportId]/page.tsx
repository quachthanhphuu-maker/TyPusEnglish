import { getStudentPublishedReportDetailQuery } from '@/modules/reports/queries';
import {
  StudentReportNotFound,
  StudentReportReaderClient,
} from './student-report-reader-client';

export default async function StudentReportDetailPage({
  params,
}: {
  params: { locale: string; reportId: string };
}) {
  const locale = params.locale === 'en' ? 'en' : 'vi';
  const version = await getStudentPublishedReportDetailQuery(params.reportId);

  if (!version) {
    return <StudentReportNotFound locale={locale} />;
  }

  return <StudentReportReaderClient locale={locale} version={version} />;
}
