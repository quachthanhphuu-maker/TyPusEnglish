import { getTutorTuitionChargeDetailQuery } from '@/modules/tuition/queries';
import {
  TutorChargeDetailClient,
  TutorChargeNotFound,
} from './tutor-charge-detail-client';

export default async function TutorChargeDetailPage({
  params,
}: {
  params: { locale: string; chargeId: string };
}) {
  const locale = params.locale === 'en' ? 'en' : 'vi';
  const detail = await getTutorTuitionChargeDetailQuery(params.chargeId);

  if (!detail) {
    return <TutorChargeNotFound locale={locale} />;
  }

  return <TutorChargeDetailClient locale={locale} initialDetail={detail} />;
}
