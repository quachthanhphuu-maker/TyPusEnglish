import { getParentChildOverviewBundleQuery } from '@/modules/parents/queries';
import { ParentOverviewClient } from './parent-overview-client';

export const dynamic = 'force-dynamic';

export default async function ParentDashboard({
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
  return <ParentOverviewClient locale={locale} bundle={bundle} />;
}
