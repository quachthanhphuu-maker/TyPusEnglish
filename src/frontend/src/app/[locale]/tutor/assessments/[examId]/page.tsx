import { getTutorExamDetailQuery } from '@/modules/assessments/queries';
import { materialService } from '@/services/api-client';
import type { MaterialSummaryDTO } from '@/modules/materials/contracts/material-contract';
import {
  ExamBuilderClient,
  ExamNotFound,
} from '../_components/exam-builder-client';

export default async function EditExamPage({
  params,
}: {
  params: { locale: string; examId: string };
}) {
  const locale = params.locale === 'en' ? 'en' : 'vi';

  const [exam, audioRes] = await Promise.all([
    getTutorExamDetailQuery(params.examId).catch(() => null),
    materialService
      .listTutorMaterials({ materialType: 'AUDIO', limit: 50 })
      .catch(() => ({ items: [] as MaterialSummaryDTO[], totalCount: 0 })),
  ]);

  if (!exam) {
    return <ExamNotFound locale={locale} />;
  }

  return (
    <ExamBuilderClient
      locale={locale}
      initialExam={exam}
      audioMaterials={audioRes.items}
    />
  );
}
