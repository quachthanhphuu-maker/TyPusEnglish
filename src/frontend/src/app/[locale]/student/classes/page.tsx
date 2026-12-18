import { listStudentClassesQuery } from '@/modules/classes/queries';
import { StudentClassesView } from '@/modules/dashboards/components/student-classes-view';

export const dynamic = 'force-dynamic';

export default async function StudentClassesPage({
  params,
}: {
  params: { locale: string };
}) {
  const locale = params.locale === 'en' ? 'en' : 'vi';
  const classes = await listStudentClassesQuery({ includeArchived: false }).catch(
    () => [],
  );

  return (
    <StudentClassesView
      locale={locale}
      basePath={`/${locale}/student`}
      classes={classes}
    />
  );
}
