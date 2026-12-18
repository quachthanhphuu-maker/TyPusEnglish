import { redirect } from 'next/navigation';

export default function StudentResultsRedirectPage({
  params,
}: {
  params: { locale: string };
}) {
  const locale = params.locale === 'en' ? 'en' : 'vi';
  redirect(`/${locale}/student/classes`);
}
