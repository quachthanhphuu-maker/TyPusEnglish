import { WhiteboardClient } from './whiteboard-client';

export default function WhiteboardPage({
  params,
}: {
  params: { locale: string };
}) {
  const locale = params.locale === 'en' ? 'en' : 'vi';
  return <WhiteboardClient locale={locale} />;
}
