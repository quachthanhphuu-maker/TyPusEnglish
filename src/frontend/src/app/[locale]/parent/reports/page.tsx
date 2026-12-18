import { getParentChildOverviewBundleQuery } from '@/modules/parents/queries';
import { ParentReportsClient } from './parent-reports-client';

export default async function ParentReportsPage({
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

  return <ParentReportsClient locale={locale} bundle={bundle} />;
}
