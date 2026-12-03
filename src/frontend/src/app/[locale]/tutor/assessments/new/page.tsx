import { materialService } from '@/services/api-client';
import type { MaterialSummaryDTO } from '@/modules/materials/contracts/material-contract';
import { ExamBuilderClient } from '../_components/exam-builder-client';

export default async function NewExamPage({
  params,
}: {
  params: { locale: string };
}) {
  const locale = params.locale === 'en' ? 'en' : 'vi';

  const audioRes = await materialService
    .listTutorMaterials({ materialType: 'AUDIO', limit: 50 })
    .catch(() => ({ items: [] as MaterialSummaryDTO[], totalCount: 0 }));

  return (
    <ExamBuilderClient
      locale={locale}
      initialExam={null}
      audioMaterials={audioRes.items}
    />
  );
}
