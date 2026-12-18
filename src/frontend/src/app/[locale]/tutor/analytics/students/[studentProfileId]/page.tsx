import { getTutorStudentAnalyticsDetailQuery } from '@/modules/reports/queries';
import {
  StudentDrilldownClient,
  StudentDrilldownNotFound,
} from './student-drilldown-client';

export default async function TutorStudentDrilldownPage({
  params,
  searchParams,
}: {
  params: { locale: string; studentProfileId: string };
  searchParams?: { classId?: string };
}) {
  const locale = params.locale === 'en' ? 'en' : 'vi';
  const detail = await getTutorStudentAnalyticsDetailQuery(
    params.studentProfileId,
    searchParams?.classId,
  );

  if (!detail) {
    return <StudentDrilldownNotFound locale={locale} />;
  }

  return <StudentDrilldownClient locale={locale} initialDetail={detail} />;
}
