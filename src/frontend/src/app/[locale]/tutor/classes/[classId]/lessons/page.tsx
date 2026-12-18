import { getTutorClassDetailQuery } from '@/modules/classes/queries';
import { getTutorCalendarBundleQuery } from '@/modules/lessons/queries';
import { TutorLessonsClient } from '../../../lessons/tutor-lessons-client';

export default async function ClassLessonsPage({
  params,
}: {
  params: { locale: string; classId: string };
}) {
  const locale = params.locale === 'en' ? 'en' : 'vi';
  const [classDetail, bundle] = await Promise.all([
    getTutorClassDetailQuery(params.classId),
    getTutorCalendarBundleQuery({ classId: params.classId, status: 'ALL' }),
  ]);

  return (
    <TutorLessonsClient
      locale={locale}
      initialLessons={bundle.lessons}
      classes={[]}
      fixedClassId={params.classId}
      fixedClassName={classDetail?.name}
    />
  );
}
