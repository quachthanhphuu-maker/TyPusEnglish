import {
  getParentChildOverviewBundleQuery,
  getParentReportDetailQuery,
} from '@/modules/parents/queries';
import {
  ParentReportDetailClient,
  ParentReportNotFound,
} from './parent-report-detail-client';

export default async function ParentReportDetailPage({
  params,
  searchParams,
}: {
  params: { locale: string; reportId: string };
  searchParams?: { linkId?: string };
}) {
  const locale = params.locale === 'en' ? 'en' : 'vi';
  const requestedLinkId =
    typeof searchParams?.linkId === 'string' && searchParams.linkId.trim()
      ? searchParams.linkId.trim()
      : undefined;

  const bundle = await getParentChildOverviewBundleQuery(requestedLinkId);
  const resolvedLinkId = bundle?.selectedChild.parentLinkId;

  if (!resolvedLinkId) {
    return <ParentReportNotFound locale={locale} />;
  }

  const report = await getParentReportDetailQuery(
    resolvedLinkId,
    params.reportId,
  );

  if (!report) {
    return <ParentReportNotFound locale={locale} />;
  }

  return (
    <ParentReportDetailClient
      locale={locale}
      parentLinkId={resolvedLinkId}
      initialReport={report}
    />
  );
}
