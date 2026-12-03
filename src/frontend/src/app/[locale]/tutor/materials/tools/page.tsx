import { materialService } from '@/services/api-client';
import type { LessonPlanDTO, MaterialSummaryDTO } from '@/modules/materials/contracts/material-contract';
import { TeachingToolsClient } from './teaching-tools-client';

export default async function TeachingToolsPage({
  params,
}: {
  params: { locale: string };
}) {
  const locale = params.locale === 'en' ? 'en' : 'vi';

  const [lessonPlans, materialsRes] = await Promise.all([
    materialService.listLessonPlans().catch(() => [] as LessonPlanDTO[]),
    materialService.listTutorMaterials({ limit: 50 }).catch(() => ({ items: [] as MaterialSummaryDTO[], totalCount: 0 })),
  ]);

  return (
    <TeachingToolsClient
      locale={locale}
      initialLessonPlans={lessonPlans}
      materials={materialsRes.items}
    />
  );
}
