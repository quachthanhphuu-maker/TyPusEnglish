import {
  listRoleOnboardingGuidesQuery,
  listUserFeedbackReportsQuery,
} from '@/modules/ops/queries';
import { HelpCenterClient } from './help-center-client';

export default async function HelpCenterPage({
  params,
}: {
  params: { locale: string };
}) {
  const locale = params.locale === 'en' ? 'en' : 'vi';
  const [guides, myReports] = await Promise.all([
    listRoleOnboardingGuidesQuery(),
    listUserFeedbackReportsQuery('ALL').catch(() => []),
  ]);

  return (
    <HelpCenterClient
      locale={locale}
      guides={guides}
      initialMyReports={myReports}
    />
  );
}
