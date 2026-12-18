import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { getStudentClassDetailQuery } from '@/modules/classes/queries';
import { listStudentLessonsQuery } from '@/modules/lessons/queries';
import { listStudentAssignmentsQuery } from '@/modules/assessments/queries';
import { getStudentPersonalProgressBundleQuery } from '@/modules/reports/queries';
import { StudentClassDetailClient } from './student-class-detail-client';

export default async function StudentClassDetailPage({
  params,
}: {
  params: { locale: string; classId: string };
}) {
  const locale = params.locale === 'en' ? 'en' : 'vi';

  const [detail, lessons, assignments, progressBundle] = await Promise.all([
    getStudentClassDetailQuery(params.classId).catch(() => null),
    listStudentLessonsQuery({
      classId: params.classId,
      status: 'ALL',
    }).catch(() => []),
    listStudentAssignmentsQuery({ classId: params.classId }).catch(() => []),
    getStudentPersonalProgressBundleQuery().catch(() => null),
  ]);

  if (!detail) {
    const t = await getTranslations('student');
    return (
      <div className="mx-auto max-w-2xl rounded-2xl border border-border bg-card p-8 text-center shadow-sm">
        <h1 className="text-lg font-semibold text-foreground">
          {t('classNotFoundTitle')}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {t('classNotFoundDescription')}
        </p>
        <Link
          href={`/${locale}/student/classes`}
          className="mt-4 inline-flex items-center rounded-xl bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
        >
          {t('backToClasses')}
        </Link>
      </div>
    );
  }

  const classGradeHistory = (progressBundle?.gradeHistory ?? []).filter(
    (item) => item.classId === params.classId,
  );
  const classPublishedReports = (progressBundle?.publishedReports ?? []).filter(
    (report) => report.classId === params.classId,
  );

  const markedLessons = lessons.filter((l) => l.myAttendance?.status);
  const attendedCount = markedLessons.filter(
    (l) =>
      l.myAttendance?.status === 'PRESENT' ||
      l.myAttendance?.status === 'LATE',
  ).length;
  const attendanceRatePercent =
    markedLessons.length > 0
      ? Math.round((attendedCount / markedLessons.length) * 100)
      : (progressBundle?.attendanceRatePercent ?? 0);

  const submittedCount = assignments.filter(
    (a) => a.timingStatus !== 'NOT_SUBMITTED',
  ).length;
  const homeworkCompletionRatePercent =
    assignments.length > 0
      ? Math.round((submittedCount / assignments.length) * 100)
      : (progressBundle?.homeworkCompletionRatePercent ?? 0);

  const averageScorePercent =
    classGradeHistory.length > 0
      ? Math.round(
          classGradeHistory.reduce((sum, item) => sum + item.percentage, 0) /
            classGradeHistory.length,
        )
      : (progressBundle?.averagePublishedScorePercent ?? null);

  return (
    <StudentClassDetailClient
      locale={locale}
      detail={detail}
      lessons={lessons}
      assignments={assignments}
      progressBundle={progressBundle}
      classGradeHistory={classGradeHistory}
      classPublishedReports={classPublishedReports}
      classMetrics={{
        averageScorePercent,
        homeworkCompletionRatePercent,
        attendanceRatePercent,
      }}
    />
  );
}
