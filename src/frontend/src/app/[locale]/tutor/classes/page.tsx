import { listTutorClassesQuery } from '@/modules/classes/queries';
import type { TutorClassSummaryDTO } from '@/modules/classes/contracts/class-contract';
import { TutorClassesClient } from './tutor-classes-client';

export const dynamic = 'force-dynamic';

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

  const page = await listTutorClassesQuery({ status: 'ALL', limit: 50 }).catch((err) => {
    console.error('[TutorClassesPage] Failed to load classes:', err);
    return {
      items: [] as TutorClassSummaryDTO[],
      nextCursor: null,
      totalCount: 0,
    };
  });
  const initialClasses: TutorClassSummaryDTO[] = page.items;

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
