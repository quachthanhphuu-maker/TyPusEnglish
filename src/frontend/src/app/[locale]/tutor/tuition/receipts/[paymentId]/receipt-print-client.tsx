'use client';

import * as React from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { ArrowLeft, Printer } from 'lucide-react';
import type {
  TuitionChargeDetailDTO,
  TuitionPaymentDTO,
} from '@/modules/tuition/contracts/tuition-contract';
import { formatTuitionMoney } from '../../_components/tuition-utils';

export function ReceiptPrintClient({
  locale,
  charge,
  payment,
}: {
  locale: 'vi' | 'en';
  charge: TuitionChargeDetailDTO;
  payment: TuitionPaymentDTO;
}) {
  const t = useTranslations('tuition');
  const tRec = useTranslations('tuition.receipt');

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex items-center justify-between print:hidden">
        <Link
          href={`/${locale}/tutor/tuition/charges/${charge.id}`}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-400 hover:text-sky-300"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>{tRec('backToCharge')}</span>
        </Link>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-sky-500 px-4 text-xs font-bold text-slate-950 hover:bg-sky-400"
        >
          <Printer className="h-4 w-4" />
          <span>{t('common.print')}</span>
        </button>
      </div>

      <article className="rounded-2xl border border-[#1E293B] bg-white p-8 text-slate-900 space-y-6 shadow-xl print:border-0 print:shadow-none">
        <div className="border-b border-slate-200 pb-4 text-center">
          <h1 className="text-lg font-extrabold tracking-wide text-slate-900">
            {tRec('title')}
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            {tRec('receiptNumber')} <strong className="font-mono">{payment.receiptNumber}</strong>
          </p>
        </div>

        <div className="grid gap-3 text-xs sm:grid-cols-2">
          <div>
            <span className="text-slate-500">{tRec('chargeCode')}</span>{' '}
            <strong className="font-mono">{charge.chargeCode}</strong>
          </div>
          <div>
            <span className="text-slate-500">{tRec('studentLabel')}</span>{' '}
            <strong>{charge.studentName}</strong>
          </div>
          <div>
            <span className="text-slate-500">{tRec('classLabel')}</span>{' '}
            <strong>{charge.className}</strong>
          </div>
          <div>
            <span className="text-slate-500">{tRec('methodLabel')}</span>{' '}
            <strong>{t(`paymentMethods.${payment.method}`)}</strong>
          </div>
          <div>
            <span className="text-slate-500">{tRec('paidAtLabel')}</span>{' '}
            <strong>{payment.paidAt.slice(0, 10)}</strong>
          </div>
          {payment.referenceNote && (
            <div>
              <span className="text-slate-500">{tRec('referenceLabel')}</span>{' '}
              <strong>{payment.referenceNote}</strong>
            </div>
          )}
        </div>

        <div className="rounded-xl bg-slate-100 p-4 flex items-center justify-between">
          <span className="text-sm font-bold text-slate-700">
            {tRec('amountLabel')}
          </span>
          <span className="text-2xl font-extrabold text-emerald-700 tabular-nums">
            {formatTuitionMoney(
              payment.amountMinor,
              payment.currencyCode,
              locale,
            )}
          </span>
        </div>
      </article>
    </div>
  );
}
