import { materialService, tutorService } from '@/services/api-client';
import type { MaterialDetailDTO } from '@/modules/materials/contracts/material-contract';
import type {
  TutorClassSummaryDTO,
  TutorStudentProfileDTO,
} from '@/modules/classes/contracts/class-contract';
import {
  MaterialDetailClient,
  TutorMaterialNotFound,
} from './material-detail-client';

export default async function TutorMaterialDetailPage({
  params,
}: {
  params: { locale: string; materialId: string };
}) {
  const locale = params.locale === 'en' ? 'en' : 'vi';

  const [detail, classesRes, studentsRes] = await Promise.all([
    materialService
      .getTutorMaterialDetail(params.materialId)
      .catch(() => null as MaterialDetailDTO | null),
    tutorService
      .listTutorClasses({ status: 'ACTIVE', limit: 100 })
      .catch(() => ({
        items: [] as TutorClassSummaryDTO[],
        totalCount: 0,
        nextCursor: null,
      })),
    tutorService
      .listTutorStudents({ status: 'ACTIVE', limit: 100 })
      .catch(() => ({
        items: [] as TutorStudentProfileDTO[],
        totalCount: 0,
        nextCursor: null,
      })),
  ]);

  if (!detail) {
    return <TutorMaterialNotFound locale={locale} />;
  }

  return (
    <MaterialDetailClient
      locale={locale}
      initialDetail={detail}
      classes={classesRes.items}
      students={studentsRes.items}
    />
  );
}
