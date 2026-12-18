import { getParentChildOverviewBundleQuery } from '@/modules/parents/queries';
import { ParentAttendanceClient } from './parent-attendance-client';

export default async function ParentAttendancePage({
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

  return <ParentAttendanceClient locale={locale} bundle={bundle} />;
}
