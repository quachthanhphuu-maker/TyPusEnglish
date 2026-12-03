import { listTutorClassesQuery } from '@/modules/classes/queries';
import type { TutorClassSummaryDTO } from '@/modules/classes/contracts/class-contract';
import { isMockMode } from '@/services/api-client';
import { SYNTHETIC_TUTOR_CLASSES } from '@/modules/dashboards/lib/classes-ui-helpers';
import { TutorClassesClient } from './tutor-classes-client';

export default async function TutorClassesPage({
  params,
  searchParams,
}: {
  params: { locale: string };
  searchParams?: {
    status?: string;
    classType?: string;
    subject?: string;
    search?: string;
  };
}) {
  const locale = params.locale === 'en' ? 'en' : 'vi';

  let initialClasses: TutorClassSummaryDTO[] = [];
  if (isMockMode()) {
    initialClasses = [...SYNTHETIC_TUTOR_CLASSES];
  } else {
    const page = await listTutorClassesQuery({ status: 'ALL', limit: 100 }).catch(() => ({
      items: [] as TutorClassSummaryDTO[],
      nextCursor: null,
      totalCount: 0,
    }));
    initialClasses = page.items;
  }

  return (
    <TutorClassesClient
      locale={locale}
      initialClasses={initialClasses}
      initialSearch={typeof searchParams?.search === 'string' ? searchParams.search : ''}
      initialStatus={
        searchParams?.status === 'ACTIVE' || searchParams?.status === 'ARCHIVED'
          ? searchParams.status
          : 'ALL'
      }
      initialClassType={
        searchParams?.classType === 'ONE_TO_ONE' || searchParams?.classType === 'SMALL_GROUP'
          ? searchParams.classType
          : 'ALL'
      }
      initialSubject={
        typeof searchParams?.subject === 'string' ? searchParams.subject : 'ALL'
      }
    />
  );
}
