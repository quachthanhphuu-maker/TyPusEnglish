import { getParentChildOverviewBundleQuery } from '@/modules/parents/queries';
import { ParentAssignmentsClient } from './parent-assignments-client';

export default async function ParentAssignmentsPage({
  params,
  searchParams,
}: {
  params: { locale: string };
  searchParams?: { linkId?: string };
}) {
  const locale = params.locale === 'en' ? 'en' : 'vi';
  const linkId =
    typeof searchParams?.linkId === 'string' && searchParams.linkId.trim()
      ? searchParams.linkId.trim()
      : undefined;

  const bundle = await getParentChildOverviewBundleQuery(linkId);

  return <ParentAssignmentsClient locale={locale} bundle={bundle} />;
}
