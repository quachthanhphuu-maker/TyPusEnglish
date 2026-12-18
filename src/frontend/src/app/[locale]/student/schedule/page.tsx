import { StudentScheduleView } from '@/modules/dashboards/components/student-schedule-view';
import { listStudentLessonsQuery } from '@/modules/lessons/queries';

export const dynamic = 'force-dynamic';

export default async function StudentSchedulePage({
  params,
}: {
  params: { locale: string };
}) {
  const locale = params.locale === 'en' ? 'en' : 'vi';
  const realLessons = await listStudentLessonsQuery({ status: 'ALL' }).catch(
    () => [],
  );

  return (
    <StudentScheduleView
      locale={locale}
      basePath={`/${locale}/student`}
      classes={[]}
      schedule={[]}
      realLessons={realLessons}
    />
  );
}
