import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { getTutorTuitionChargeDetailQuery } from '@/modules/tuition/queries';
import { ReceiptPrintClient } from './receipt-print-client';

export default async function TutorReceiptPage({
  params,
  searchParams,
}: {
  params: { locale: string; paymentId: string };
  searchParams?: { chargeId?: string };
}) {
  const locale = params.locale === 'en' ? 'en' : 'vi';
  const tRec = await getTranslations('tuition.receipt');

  const chargeId =
    typeof searchParams?.chargeId === 'string'
      ? searchParams.chargeId.trim()
      : '';
  const charge = chargeId
    ? await getTutorTuitionChargeDetailQuery(chargeId)
    : null;
  const payment = charge?.payments.find(
    (p) =>
      p.id === params.paymentId &&
      p.confirmationStatus === 'CONFIRMED' &&
      !p.isReversed,
  );

  if (!charge || !payment) {
    return (
      <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-8 text-center space-y-4">
        <p className="text-sm text-slate-300">{tRec('notFound')}</p>
        <Link
          href={`/${locale}/tutor/tuition`}
          className="inline-flex h-9 items-center rounded-xl border border-[#243244] bg-[#0B131E] px-4 text-xs font-semibold text-sky-300"
        >
          {tRec('backToCharge')}
        </Link>
      </div>
    );
  }

  return (
    <ReceiptPrintClient locale={locale} charge={charge} payment={payment} />
  );
}
