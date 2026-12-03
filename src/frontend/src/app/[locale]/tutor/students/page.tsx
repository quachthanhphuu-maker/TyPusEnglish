import {
  getTutorStudentProfileQuery,
  listTutorClassesQuery,
  listTutorStudentsQuery,
} from '@/modules/classes/queries';
import type {
  TutorClassSummaryDTO,
  TutorStudentProfileDTO,
  TutorStudentProfileDetailDTO,
} from '@/modules/classes/contracts/class-contract';
import { isMockMode } from '@/services/api-client';
import {
  SYNTHETIC_TUTOR_CLASSES,
  SYNTHETIC_TUTOR_STUDENTS,
} from '@/modules/dashboards/lib/classes-ui-helpers';
import { TutorStudentsClient } from './tutor-students-client';

export default async function TutorStudentsPage({
  params,
  searchParams,
}: {
  params: { locale: string };
  searchParams?: {
    profileId?: string;
    status?: string;
    search?: string;
  };
}) {
  const locale = params.locale === 'en' ? 'en' : 'vi';
  const requestedProfileId =
    typeof searchParams?.profileId === 'string' ? searchParams.profileId.trim() : '';

  let initialStudents: TutorStudentProfileDTO[] = [];
  let activeClasses: TutorClassSummaryDTO[] = [];
  let selectedProfile: TutorStudentProfileDetailDTO | null = null;

  if (isMockMode()) {
    initialStudents = SYNTHETIC_TUTOR_STUDENTS.map(({ tutorNotes: _n, enrollments: _e, ...rest }) => rest);
    activeClasses = SYNTHETIC_TUTOR_CLASSES.filter((c) => c.status === 'ACTIVE');
    if (requestedProfileId) {
      selectedProfile =
        SYNTHETIC_TUTOR_STUDENTS.find((s) => s.id === requestedProfileId) ?? null;
    }
  } else {
    const [studentsPage, classesPage, detail] = await Promise.all([
      listTutorStudentsQuery({ status: 'ALL', limit: 100 }).catch(() => ({
        items: [] as TutorStudentProfileDTO[],
        nextCursor: null,
        totalCount: 0,
      })),
      listTutorClassesQuery({ status: 'ACTIVE', limit: 100 }).catch(() => ({
        items: [] as TutorClassSummaryDTO[],
        nextCursor: null,
        totalCount: 0,
      })),
      requestedProfileId
        ? getTutorStudentProfileQuery(requestedProfileId).catch(() => null)
        : Promise.resolve(null),
    ]);
    initialStudents = studentsPage.items;
    activeClasses = classesPage.items;
    selectedProfile = detail;
  }

  return (
    <TutorStudentsClient
      locale={locale}
      initialStudents={initialStudents}
      activeClasses={activeClasses}
      selectedProfile={selectedProfile}
      initialSearch={typeof searchParams?.search === 'string' ? searchParams.search : ''}
      initialStatus={
        searchParams?.status === 'ACTIVE' || searchParams?.status === 'ARCHIVED'
          ? searchParams.status
          : 'ALL'
      }
    />
  );
}
