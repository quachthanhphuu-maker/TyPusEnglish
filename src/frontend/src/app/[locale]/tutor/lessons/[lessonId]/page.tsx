import { getTutorLessonDetailQuery } from '@/modules/lessons/queries';
import {
  listLessonPlansQuery,
  listTutorMaterialsQuery,
} from '@/modules/materials/queries';
import { listTutorAssignmentsQuery } from '@/modules/assessments/queries';
import type { TutorAssignmentSummaryDTO } from '@/modules/assessments/contracts/assessment-contract';
import type {
  LessonPlanDTO,
  MaterialSummaryDTO,
} from '@/modules/materials/contracts/material-contract';
import {
  TutorLessonDetailClient,
  TutorLessonNotFound,
} from './tutor-lesson-detail-client';

export default async function TutorLessonDetailPage({
  params,
}: {
  params: { locale: string; lessonId: string };
}) {
  const locale = params.locale === 'en' ? 'en' : 'vi';

  const [detail, lessonPlans, materialsRes, assignments] = await Promise.all([
    getTutorLessonDetailQuery(params.lessonId).catch(() => null),
    listLessonPlansQuery().catch(() => [] as LessonPlanDTO[]),
    listTutorMaterialsQuery({ limit: 100 }).catch(() => ({
      items: [] as MaterialSummaryDTO[],
      totalCount: 0,
    })),
    listTutorAssignmentsQuery({ status: 'ALL' }).catch(
      () => [] as TutorAssignmentSummaryDTO[],
    ),
  ]);

  if (!detail) {
    return <TutorLessonNotFound locale={locale} />;
  }

  return (
    <TutorLessonDetailClient
      locale={locale}
      initialDetail={detail}
      lessonPlans={lessonPlans}
      materials={materialsRes.items}
      assignments={assignments}
    />
  );
}
