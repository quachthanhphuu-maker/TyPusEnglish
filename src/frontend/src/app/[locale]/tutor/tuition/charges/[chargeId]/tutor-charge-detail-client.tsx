'use client';

import * as React from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Printer,
  QrCode,
  RotateCcw,
  ShieldAlert,
  Wallet,
  X,
} from 'lucide-react';
import {
  PAYMENT_METHODS,
  type PaymentMethod,
  type TuitionChargeDetailDTO,
  type TuitionErrorCode,
} from '@/modules/tuition/contracts/tuition-contract';
import {
  adjustTuitionChargeAction,
  confirmParentPaymentAction,
  recordTutorPaymentAction,
  resolveTuitionInquiryAction,
  reverseTuitionPaymentAction,
} from '@/modules/tuition/actions';
import {
  KNOWN_TUITION_ERRORS,
  formatTuitionMoney,
  newIdempotencyKey,
} from '../../_components/tuition-utils';
import { ZaloShareButton } from '@/components/shared/zalo-share-button';

export function TutorChargeNotFound({ locale }: { locale: 'vi' | 'en' }) {
  const tDet = useTranslations('tuition.chargeDetail');
  return (
    <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-8 text-center">
      <ShieldAlert className="mx-auto h-10 w-10 text-amber-300" />
      <h1 className="mt-4 text-lg font-bold text-white">{tDet('notFoundTitle')}</h1>
      <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
        {tDet('notFoundDescription')}
      </p>
      <Link
        href={`/${locale}/tutor/tuition`}
        className="mt-6 inline-flex h-10 items-center gap-2 rounded-xl border border-[#243244] bg-[#0B131E] px-4 text-xs font-semibold text-slate-200"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>{tDet('backToTuition')}</span>
      </Link>
    </div>
  );
}

export function TutorChargeDetailClient({
  locale,
  initialDetail,
}: {
  locale: 'vi' | 'en';
  initialDetail: TuitionChargeDetailDTO;
}) {
  const t = useTranslations('tuition');
  const tDet = useTranslations('tuition.chargeDetail');
  const tZalo = useTranslations('zalo');

  const [detail, setDetail] =
    React.useState<TuitionChargeDetailDTO>(initialDetail);

  // Adjust form
  const [newAmount, setNewAmount] = React.useState(initialDetail.amountDueMinor);
  const [adjustReason, setAdjustReason] = React.useState('');

  // Payment form
  const [method, setMethod] = React.useState<PaymentMethod>('CASH');
  const [payAmount, setPayAmount] = React.useState(
    initialDetail.outstandingBalanceMinor,
  );
  const [payNote, setPayNote] = React.useState('');

  // Inquiry replies
  const [inquiryReplies, setInquiryReplies] = React.useState<
    Record<string, string>
  >({});

  const [busy, setBusy] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const mapErr = (code: TuitionErrorCode) => {
    const safe = KNOWN_TUITION_ERRORS.includes(code) ? code : 'INTERNAL_ERROR';
    return t(`errors.${safe}`);
  };

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    const res = await adjustTuitionChargeAction(detail.id, {
      newAmountDueMinor: Number(newAmount),
      reason: adjustReason.trim(),
    });
    setBusy(false);
    if (!res.success) {
      setErrorMsg(mapErr(res.errorCode));
      return;
    }
    setDetail(res.data);
    setAdjustReason('');
    setPayAmount(res.data.outstandingBalanceMinor);
    setNotice(tDet('adjustSuccess'));
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    const res = await recordTutorPaymentAction(detail.id, {
      idempotencyKey: newIdempotencyKey(),
      amountMinor: Number(payAmount),
      method,
      referenceNote: payNote.trim() || null,
    });
    setBusy(false);
    if (!res.success) {
      setErrorMsg(mapErr(res.errorCode));
      return;
    }
    setDetail(res.data);
    setPayNote('');
    setPayAmount(res.data.outstandingBalanceMinor);
    setNotice(tDet('paymentRecordedSuccess'));
  };

  const handleConfirmProof = async (
    paymentId: string,
    action: 'CONFIRM' | 'REJECT',
  ) => {
    setBusy(true);
    setErrorMsg(null);
    const res = await confirmParentPaymentAction(paymentId, { action });
    setBusy(false);
    if (!res.success) {
      setErrorMsg(mapErr(res.errorCode));
      return;
    }
    setDetail(res.data);
    setNotice(
      action === 'CONFIRM'
        ? tDet('proofConfirmedSuccess')
        : tDet('proofRejectedSuccess'),
    );
  };

  const handleReversePayment = async (paymentId: string) => {
    setBusy(true);
    setErrorMsg(null);
    const res = await reverseTuitionPaymentAction(paymentId, {
      idempotencyKey: newIdempotencyKey(),
      reason: tDet('reverseReasonPrompt'),
    });
    setBusy(false);
    if (!res.success) {
      setErrorMsg(mapErr(res.errorCode));
      return;
    }
    setDetail(res.data);
    setNotice(tDet('paymentReversedSuccess'));
  };

  const handleResolveInquiry = async (inquiryId: string) => {
    const reply = (inquiryReplies[inquiryId] ?? '').trim();
    if (!reply) return;
    setBusy(true);
    setErrorMsg(null);
    const res = await resolveTuitionInquiryAction(inquiryId, {
      tutorResponse: reply,
    });
    setBusy(false);
    if (!res.success) {
      setErrorMsg(mapErr(res.errorCode));
      return;
    }
    setDetail((prev) => ({
      ...prev,
      inquiries: prev.inquiries.map((inq) =>
        inq.id === inquiryId ? res.data : inq,
      ),
    }));
    setNotice(tDet('inquiryResolvedSuccess'));
  };

  const bd = detail.breakdown;
  const cur = detail.currencyCode;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href={`/${locale}/tutor/tuition`}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-400 hover:text-sky-300 mb-2"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{tDet('backToTuition')}</span>
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-bold text-sky-300">
              {detail.chargeCode}
            </span>
            <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-[10px] font-bold text-amber-300">
              {t(`chargeStatuses.${detail.status}`)}
            </span>
          </div>
          <h1 className="mt-1 text-2xl font-bold text-white font-heading">
            {detail.studentName} — {detail.title}
          </h1>
          <p className="text-xs text-slate-400">
            {detail.className} • {detail.dueDate}
          </p>
        </div>
      </div>

      {notice && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-300">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{notice}</span>
          </span>
          <button type="button" onClick={() => setNotice(null)} aria-label={t('common.dismiss')}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-300"
        >
          {errorMsg}
        </div>
      )}

      {/* Breakdown & VietQR */}
      <div className="grid gap-5 lg:grid-cols-3">
        <section className="lg:col-span-2 rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-4">
          <h2 className="text-sm font-bold text-white">
            {tDet('breakdownTitle')}
          </h2>

          <div className="grid gap-3 grid-cols-2 sm:grid-cols-4 text-xs">
            <div className="rounded-xl border border-[#1E293B] bg-[#0B131E] p-3">
              <p className="text-[10px] text-slate-400">
                {tDet('billableSessions')}
              </p>
              <p className="mt-1 text-lg font-bold text-white tabular-nums">
                {bd.billableSessionsCount}
              </p>
            </div>
            <div className="rounded-xl border border-[#1E293B] bg-[#0B131E] p-3">
              <p className="text-[10px] text-slate-400">
                {tDet('billableHours')}
              </p>
              <p className="mt-1 text-lg font-bold text-sky-300 tabular-nums">
                {bd.billableHours}
              </p>
            </div>
            <div className="rounded-xl border border-[#1E293B] bg-[#0B131E] p-3">
              <p className="text-[10px] text-slate-400">
                {tDet('excusedWaived')}
              </p>
              <p className="mt-1 text-lg font-bold text-emerald-300 tabular-nums">
                {bd.excusedWaivedCount}
              </p>
            </div>
            <div className="rounded-xl border border-[#1E293B] bg-[#0B131E] p-3">
              <p className="text-[10px] text-slate-400">
                {tDet('makeupSessions')}
              </p>
              <p className="mt-1 text-lg font-bold text-violet-300 tabular-nums">
                {bd.makeupSessionsCount}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-[#1E293B] bg-[#0B131E] p-4 space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-400">{tDet('subtotalLabel')}</span>
              <span className="font-semibold text-white tabular-nums">
                {formatTuitionMoney(bd.subtotalMinor, cur, locale)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">{tDet('discountLabel')}</span>
              <span className="font-semibold text-emerald-300 tabular-nums">
                -{formatTuitionMoney(bd.discountMinor, cur, locale)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">{tDet('adjustmentLabel')}</span>
              <span className="font-semibold text-amber-300 tabular-nums">
                {formatTuitionMoney(bd.adjustmentMinor, cur, locale)}
              </span>
            </div>
            <div className="flex justify-between border-t border-[#1E293B] pt-2 text-sm font-bold">
              <span className="text-white">{tDet('finalAmountLabel')}</span>
              <span className="text-sky-300 tabular-nums">
                {formatTuitionMoney(bd.finalAmountMinor, cur, locale)}
              </span>
            </div>
          </div>
        </section>

        {detail.vietQr && (
          <section className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-3">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <QrCode className="h-4 w-4 text-sky-400" />
              <span>{tDet('vietQrHeading')}</span>
            </h2>
            <div className="rounded-xl bg-white p-3 flex justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={detail.vietQr.qrImageUrl}
                alt={tDet('vietQrHeading')}
                className="h-44 w-44 object-contain"
              />
            </div>
            <div className="text-xs space-y-1 text-slate-300">
              <p className="font-bold text-white">
                {detail.vietQr.bankShortName} • {detail.vietQr.accountNumber}
              </p>
              <p>{detail.vietQr.accountHolderName}</p>
              <p className="text-[11px] text-sky-300">
                {tDet('transferMemoLabel')} {detail.vietQr.transferContent}
              </p>
            </div>
            {detail.status !== 'PAID' && (
              <ZaloShareButton
                className="w-full"
                label={tZalo('remindTuition')}
                copiedLabel={tZalo('copiedHint')}
                message={
                  locale === 'en'
                    ? `[TyPusEnglish] Tuition reminder for ${detail.studentName} (${detail.className})\nAmount due: ${formatTuitionMoney(detail.outstandingBalanceMinor, detail.currencyCode, locale)}\nDue date: ${detail.dueDate}\nTransfer memo: ${detail.vietQr.transferContent}`
                    : `[TyPusEnglish] Nhắc học phí em ${detail.studentName} (lớp ${detail.className})\nSố tiền cần thanh toán: ${formatTuitionMoney(detail.outstandingBalanceMinor, detail.currencyCode, locale)}\nHạn đóng: ${detail.dueDate}\nNội dung CK: ${detail.vietQr.transferContent}`
                }
              />
            )}
          </section>
        )}
      </div>

      {/* Record Payment & Adjust Charge */}
      <div className="grid gap-5 lg:grid-cols-2">
        <form
          onSubmit={handleRecordPayment}
          className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-3"
        >
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <Wallet className="h-4 w-4 text-emerald-400" />
            <span>{tDet('recordPaymentHeading')}</span>
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                {tDet('methodLabel')}
              </label>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                className="h-9 w-full rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs text-white"
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {t(`paymentMethods.${m}`)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                {tDet('amountLabel')}
              </label>
              <input
                type="number"
                min={1}
                required
                value={payAmount}
                onChange={(e) => setPayAmount(Number(e.target.value))}
                className="h-9 w-full rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs text-white"
              />
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              {tDet('referenceLabel')}
            </label>
            <input
              type="text"
              value={payNote}
              onChange={(e) => setPayNote(e.target.value)}
              className="h-9 w-full rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs text-white"
            />
          </div>
          <button
            type="submit"
            disabled={busy || detail.outstandingBalanceMinor <= 0}
            className="h-9 rounded-xl bg-emerald-500 px-4 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
          >
            {tDet('recordPaymentBtn')}
          </button>
        </form>

        <form
          onSubmit={handleAdjust}
          className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-3"
        >
          <h2 className="text-sm font-bold text-white">
            {tDet('adjustHeading')}
          </h2>
          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              {tDet('newAmountLabel')}
            </label>
            <input
              type="number"
              min={0}
              required
              value={newAmount}
              onChange={(e) => setNewAmount(Number(e.target.value))}
              className="h-9 w-full rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              {tDet('adjustReasonLabel')}
            </label>
            <input
              type="text"
              required
              value={adjustReason}
              onChange={(e) => setAdjustReason(e.target.value)}
              className="h-9 w-full rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs text-white"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="h-9 rounded-xl border border-amber-500/30 bg-amber-500/15 px-4 text-xs font-bold text-amber-300 hover:bg-amber-500/25 disabled:opacity-50"
          >
            {tDet('adjustBtn')}
          </button>
        </form>
      </div>

      {/* Payment Ledger & Proofs */}
      <section className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-3">
        <h2 className="text-sm font-bold text-white">
          {tDet('paymentsHeading', { count: detail.payments.length })}
        </h2>

        {detail.payments.length === 0 ? (
          <p className="text-xs text-slate-400">{tDet('paymentsEmpty')}</p>
        ) : (
          <div className="space-y-2.5">
            {detail.payments.map((pm) => (
              <div
                key={pm.id}
                className="rounded-xl border border-[#1E293B] bg-[#0B131E] p-3.5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between text-xs"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-sky-300">
                      {pm.receiptNumber}
                    </span>
                    <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-200">
                      {t(`paymentMethods.${pm.method}`)}
                    </span>
                    <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                      {t(`confirmationStatuses.${pm.confirmationStatus}`)}
                    </span>
                    {pm.isReversed && (
                      <span className="rounded bg-rose-500/15 px-2 py-0.5 text-[10px] font-bold text-rose-300">
                        {tDet('reversedBadge')}
                      </span>
                    )}
                    {pm.kind === 'REVERSAL' && (
                      <span className="rounded bg-rose-500/15 px-2 py-0.5 text-[10px] font-bold text-rose-300">
                        {tDet('reversalEntryBadge')}
                      </span>
                    )}
                  </div>
                  <p className="font-bold text-white tabular-nums">
                    {formatTuitionMoney(pm.amountMinor, pm.currencyCode, locale)}
                  </p>
                  {pm.referenceNote && (
                    <p className="text-slate-400">{pm.referenceNote}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {pm.confirmationStatus === 'PENDING_CONFIRMATION' && (
                    <>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleConfirmProof(pm.id, 'CONFIRM')}
                        className="inline-flex h-8 items-center gap-1 rounded-lg bg-emerald-500 px-3 text-[11px] font-bold text-slate-950"
                      >
                        <Check className="h-3 w-3" />
                        <span>{tDet('confirmProofBtn')}</span>
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleConfirmProof(pm.id, 'REJECT')}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 text-[11px] font-semibold text-rose-300"
                      >
                        <span>{tDet('rejectProofBtn')}</span>
                      </button>
                    </>
                  )}

                  {pm.confirmationStatus === 'CONFIRMED' &&
                    pm.kind === 'PAYMENT' &&
                    !pm.isReversed && (
                      <>
                        <Link
                          href={`/${locale}/tutor/tuition/receipts/${pm.id}?chargeId=${encodeURIComponent(detail.id)}`}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#243244] bg-[#131E2B] px-3 text-[11px] font-semibold text-sky-300"
                        >
                          <Printer className="h-3 w-3" />
                          <span>{tDet('printReceiptBtn')}</span>
                        </Link>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleReversePayment(pm.id)}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 text-[11px] font-semibold text-rose-300"
                        >
                          <RotateCcw className="h-3 w-3" />
                          <span>{tDet('reversePaymentBtn')}</span>
                        </button>
                      </>
                    )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Parent Inquiries */}
      {detail.inquiries.length > 0 && (
        <section className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-3">
          <h2 className="text-sm font-bold text-white">
            {tDet('inquiriesHeading', { count: detail.inquiries.length })}
          </h2>
          <div className="space-y-3">
            {detail.inquiries.map((inq) => (
              <div
                key={inq.id}
                className="rounded-xl border border-[#1E293B] bg-[#0B131E] p-3.5 space-y-2 text-xs"
              >
                <p className="font-bold text-white">{inq.parentName}</p>
                <p className="text-slate-200">{inq.message}</p>
                {inq.tutorResponse ? (
                  <p className="rounded-lg bg-emerald-500/10 p-2 text-emerald-200">
                    {inq.tutorResponse}
                  </p>
                ) : (
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={inquiryReplies[inq.id] ?? ''}
                      onChange={(e) =>
                        setInquiryReplies((prev) => ({
                          ...prev,
                          [inq.id]: e.target.value,
                        }))
                      }
                      placeholder={tDet('resolveInquiryPlaceholder')}
                      className="h-8 flex-1 rounded-lg border border-[#243244] bg-[#131E2B] px-3 text-xs text-white"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleResolveInquiry(inq.id)}
                      className="h-8 rounded-lg bg-sky-500 px-3 text-[11px] font-bold text-slate-950"
                    >
                      {tDet('resolveInquiryBtn')}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
