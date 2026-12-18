import { redirect } from 'next/navigation';

export default function TutorAnalyticsRedirectPage({
  params,
}: {
  params: { locale: string };
}) {
  const locale = params.locale === 'en' ? 'en' : 'vi';
  redirect(`/${locale}/tutor`);
}
