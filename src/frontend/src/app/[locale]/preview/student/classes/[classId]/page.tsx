import { notFound } from 'next/navigation';
import {
  MOCK_LESSONS,
  MOCK_STUDENT_ASSIGNMENTS,
  MOCK_STUDENT_RESULTS,
} from '@/mocks/data';
import { getSyntheticStudentClassDetail } from '@/modules/dashboards/lib/classes-ui-helpers';
import { StudentClassDetailView } from '@/modules/dashboards/components/student-class-detail-view';

export default function StudentPreviewClassDetailPage({
  params,
}: {
  params: { locale: string; classId: string };
}) {
  if (process.env.NODE_ENV === 'production') {
    notFound();
  }

  const locale = params.locale === 'en' ? 'en' : 'vi';

  return (
    <StudentClassDetailView
      locale={locale}
      basePath={`/${locale}/preview/student`}
      classId={params.classId}
      classDetail={getSyntheticStudentClassDetail(params.classId)}
      schedule={MOCK_LESSONS.filter(
        (lesson) => lesson.classId === 'cls_01' || lesson.classId === 'cls_02',
      )}
      assignments={[...MOCK_STUDENT_ASSIGNMENTS]}
      results={[...MOCK_STUDENT_RESULTS]}
    />
  );
}
