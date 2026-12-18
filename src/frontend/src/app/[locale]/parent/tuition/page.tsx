import { listParentLinkedChildrenQuery } from '@/modules/parents/queries';
import { getParentChildTuitionBundleQuery } from '@/modules/tuition/queries';
import { ParentTuitionClient } from './parent-tuition-client';

export default async function ParentTuitionPage({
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

  const [bundle, allChildren] = await Promise.all([
    getParentChildTuitionBundleQuery(linkId),
    listParentLinkedChildrenQuery(),
  ]);

  return (
    <ParentTuitionClient
      locale={locale}
      bundle={bundle}
      allChildren={allChildren}
    />
  );
}
