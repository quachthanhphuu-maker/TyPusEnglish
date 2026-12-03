import { materialService, tutorService } from '@/services/api-client';
import type {
  ListMaterialsFilter,
  MaterialFolderDTO,
  MaterialSummaryDTO,
} from '@/modules/materials/contracts/material-contract';
import type {
  TutorClassSummaryDTO,
  TutorStudentProfileDTO,
} from '@/modules/classes/contracts/class-contract';
import { TutorMaterialsClient } from './tutor-materials-client';

export default async function TutorMaterialsPage({
  params,
  searchParams,
}: {
  params: { locale: string };
  searchParams?: {
    folderId?: string;
    type?: string;
    subject?: string;
    proficiency?: string;
    grade?: string;
    favorite?: string;
    search?: string;
  };
}) {
  const locale = params.locale === 'en' ? 'en' : 'vi';

  const filter: ListMaterialsFilter = {
    folderId: searchParams?.folderId ?? null,
    materialType:
      searchParams?.type && searchParams.type !== 'ALL'
        ? (searchParams.type as any)
        : 'ALL',
    subjectCode:
      searchParams?.subject && searchParams.subject !== 'ALL'
        ? (searchParams.subject as any)
        : 'ALL',
    proficiencyLevel:
      searchParams?.proficiency && searchParams.proficiency !== 'ALL'
        ? (searchParams.proficiency as any)
        : 'ALL',
    gradeLevel: searchParams?.grade,
    isFavorite: searchParams?.favorite === 'true' ? true : undefined,
    search: searchParams?.search,
  };

  const [materialsRes, folders, classesRes, studentsRes] = await Promise.all([
    materialService.listTutorMaterials(filter).catch(() => ({ items: [] as MaterialSummaryDTO[], totalCount: 0 })),
    materialService.listMaterialFolders().catch(() => [] as MaterialFolderDTO[]),
    tutorService.listTutorClasses({ status: 'ACTIVE', limit: 100 }).catch(() => ({ items: [] as TutorClassSummaryDTO[], totalCount: 0, nextCursor: null })),
    tutorService.listTutorStudents({ status: 'ACTIVE', limit: 100 }).catch(() => ({ items: [] as TutorStudentProfileDTO[], totalCount: 0, nextCursor: null })),
  ]);

  return (
    <TutorMaterialsClient
      locale={locale}
      initialMaterials={materialsRes.items}
      initialFolders={folders}
      classes={classesRes.items}
      students={studentsRes.items}
      initialFolderId={searchParams?.folderId ?? null}
      initialSearch={searchParams?.search ?? ''}
      initialType={searchParams?.type ?? 'ALL'}
      initialSubject={searchParams?.subject ?? 'ALL'}
      initialProficiency={searchParams?.proficiency ?? 'ALL'}
      initialFavorite={searchParams?.favorite === 'true'}
    />
  );
}
