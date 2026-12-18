import { getTutorClassDetailQuery } from '@/modules/classes/queries';
import {
  getTutorAnalyticsOverviewQuery,
  listTutorPeriodicReportsQuery,
} from '@/modules/reports/queries';
import { TutorReportsClient } from '../../../reports/tutor-reports-client';

export default async function ClassReportsPage({
  params,
}: {
  params: { locale: string; classId: string };
}) {
  const locale = params.locale === 'en' ? 'en' : 'vi';
  const [classDetail, reports, overview] = await Promise.all([
    getTutorClassDetailQuery(params.classId),
    listTutorPeriodicReportsQuery({ classId: params.classId }),
    getTutorAnalyticsOverviewQuery({ classId: params.classId }),
  ]);

  return (
    <TutorReportsClient
      locale={locale}
      initialReports={reports}
      enrollments={overview.students}
      fixedClassId={params.classId}
      fixedClassName={classDetail?.name}
    />
  );
}
