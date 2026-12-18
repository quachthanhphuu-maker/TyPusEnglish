import { getParentChildOverviewBundleQuery } from '@/modules/parents/queries';
import { ParentMaterialsClient } from './parent-materials-client';

export default async function ParentMaterialsPage({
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

  return <ParentMaterialsClient locale={locale} bundle={bundle} />;
}
