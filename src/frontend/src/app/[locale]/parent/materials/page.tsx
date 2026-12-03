import { ParentMaterialsClient } from './parent-materials-client';

export default async function ParentMaterialsPage({
  params,
}: {
  params: { locale: string };
}) {
  const locale = params.locale === 'en' ? 'en' : 'vi';

  // 03-017 is BLOCKED until Module 07 (ParentLink) is implemented; do not invoke student material queries here.
  return <ParentMaterialsClient locale={locale} />;
}
