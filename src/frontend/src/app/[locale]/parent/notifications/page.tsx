import { getNotificationInboxBundleQuery } from '@/modules/notifications/queries';
import { NotificationsCenterClient } from '@/components/communications/notifications-center-client';

export default async function ParentNotificationsPage({
  params,
}: {
  params: { locale: string };
}) {
  const locale = params.locale === 'en' ? 'en' : 'vi';
  const bundle = await getNotificationInboxBundleQuery();

  return <NotificationsCenterClient locale={locale} initialBundle={bundle} />;
}
