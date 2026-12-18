import { materialService, studentService } from '@/services/api-client';
import type { MaterialSummaryDTO } from '@/modules/materials/contracts/material-contract';

export const dynamic = 'force-dynamic';
import type { ClassSummaryDTO } from '@/types';
import { StudentMaterialsClient } from './student-materials-client';

export default async function StudentMaterialsPage({
  params,
  searchParams,
}: {
  params: { locale: string };
  searchParams?: { classId?: string; search?: string };
}) {
  const locale = params.locale === 'en' ? 'en' : 'vi';

  const [materials, classes] = await Promise.all([
    materialService.listStudentSharedMaterials({
      classId: searchParams?.classId,
      search: searchParams?.search,
    }).catch(() => [] as MaterialSummaryDTO[]),
    studentService.getMyClasses().catch(() => [] as ClassSummaryDTO[]),
  ]);

  return (
    <StudentMaterialsClient
      locale={locale}
      initialMaterials={materials}
      classes={classes}
      initialClassId={searchParams?.classId}
      initialSearch={searchParams?.search ?? ''}
    />
  );
}
