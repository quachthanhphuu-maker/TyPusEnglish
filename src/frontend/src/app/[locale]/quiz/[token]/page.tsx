import { PublicQuizClient } from './public-quiz-client';

export const dynamic = 'force-dynamic';

export default function PublicQuizPage({
  params,
}: {
  params: { locale: string; token: string };
}) {
  const locale = params.locale === 'en' ? 'en' : 'vi';
  return <PublicQuizClient locale={locale} token={params.token} />;
}
