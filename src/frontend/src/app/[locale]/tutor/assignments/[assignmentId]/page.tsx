import {
  getTutorAssignmentDetailQuery,
  listTutorExamsQuery,
} from '@/modules/assessments/queries';
import type {
  ExamSummaryDTO,
  TutorAssignmentDetailDTO,
} from '@/modules/assessments/contracts/assessment-contract';
import type { TutorClassSummaryDTO } from '@/modules/classes/contracts/class-contract';
import type { MaterialSummaryDTO } from '@/modules/materials/contracts/material-contract';
import { materialService, tutorService } from '@/services/api-client';
import {
  TutorAssignmentDetailClient,
  TutorAssignmentNotFound,
} from './tutor-assignment-detail-client';

export default async function TutorAssignmentDetailPage({
  params,
}: {
  params: { locale: string; assignmentId: string };
}) {
  const locale = params.locale === 'en' ? 'en' : 'vi';

  const [detail, classesRes, exams, materialsRes] = await Promise.all([
    getTutorAssignmentDetailQuery(params.assignmentId).catch(
      () => null as TutorAssignmentDetailDTO | null,
    ),
    tutorService
      .listTutorClasses({ status: 'ACTIVE', limit: 100 })
      .catch(() => ({
        items: [] as TutorClassSummaryDTO[],
        totalCount: 0,
        nextCursor: null,
      })),
    listTutorExamsQuery({ status: 'ACTIVE', limit: 100 }).catch(
      () => [] as ExamSummaryDTO[],
    ),
    materialService
      .listTutorMaterials({ limit: 100 })
      .catch(() => ({ items: [] as MaterialSummaryDTO[], totalCount: 0 })),
  ]);

  if (!detail) {
    return <TutorAssignmentNotFound locale={locale} />;
  }

  return (
    <TutorAssignmentDetailClient
      locale={locale}
      initialDetail={detail}
      classes={classesRes.items}
      exams={exams}
      materials={materialsRes.items}
    />
  );
}
