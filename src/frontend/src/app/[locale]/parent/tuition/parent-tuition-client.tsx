'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  MessageSquare,
  Printer,
  QrCode,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import type { ParentLinkedChildSummaryDTO } from '@/modules/parents/contracts/parent-contract';
import type {
  ParentChildTuitionBundleDTO,
  TuitionChargeDetailDTO,
  TuitionErrorCode,
} from '@/modules/tuition/contracts/tuition-contract';
import {
  createTuitionInquiryAction,
  submitParentPaymentProofAction,
} from '@/modules/tuition/actions';
import {
  KNOWN_TUITION_ERRORS,
  formatTuitionMoney,
  newIdempotencyKey,
} from '../../tutor/tuition/_components/tuition-utils';
import { ParentChildSwitcher } from '../_components/parent-child-switcher';
import { ParentEmptyLinkPanel } from '../parent-overview-client';

interface ParentTuitionClientProps {
  locale: 'vi' | 'en';
  bundle: ParentChildTuitionBundleDTO | null;
  allChildren: ParentLinkedChildSummaryDTO[];
}

export function ParentTuitionClient({
  locale,
  bundle,
  allChildren,
}: ParentTuitionClientProps) {
  const t = useTranslations('tuition');
  const tPar = useTranslations('tuition.parent');
  const tDet = useTranslations('tuition.chargeDetail');

  const [charges, setCharges] = React.useState<TuitionChargeDetailDTO[]>(
    bundle?.charges ?? [],
  );
  const [expandedIds, setExpandedIds] = React.useState<Record<string, boolean>>(
    {},
  );
  const [proofAmounts, setProofAmounts] = React.useState<Record<string, number>>(
    {},
  );
  const [proofNotes, setProofNotes] = React.useState<Record<string, string>>(
    {},
  );
  const [proofFiles, setProofFiles] = React.useState<Record<string, File | null>>(
    {},
  );
  const [inquiryTexts, setInquiryTexts] = React.useState<Record<string, string>>(
    {},
  );

  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  if (!bundle) {
    return <ParentEmptyLinkPanel locale={locale} />;
  }

  const cur = bundle.currencyCode;

  const mapErr = (code: TuitionErrorCode) => {
    const safe = KNOWN_TUITION_ERRORS.includes(code) ? code : 'INTERNAL_ERROR';
    return t(`errors.${safe}`);
  };

  const handleUploadProof = async (
    e: React.FormEvent,
    ch: TuitionChargeDetailDTO,
  ) => {
    e.preventDefault();
    const file = proofFiles[ch.id];
    if (!file) return;

    setBusyId(`proof-${ch.id}`);
    setErrorMsg(null);
    setNotice(null);

    const formData = new FormData();
    formData.append('file', file);

    let attachmentId = '';
    try {
      const uploadRes = await fetch('/api/v1/tuition/attachments/upload', {
        method: 'POST',
        body: formData,
      });
      const uploadJson = (await uploadRes.json()) as {
        success?: boolean;
        data?: { id: string };
        errorCode?: TuitionErrorCode;
      };
      if (!uploadRes.ok || !uploadJson.success || !uploadJson.data?.id) {
        setErrorMsg(mapErr(uploadJson.errorCode ?? 'INTERNAL_ERROR'));
        setBusyId(null);
        return;
      }
      attachmentId = uploadJson.data.id;
    } catch {
      setErrorMsg(t('errors.INTERNAL_ERROR'));
      setBusyId(null);
      return;
    }

    const amountMinor =
      proofAmounts[ch.id] ?? ch.outstandingBalanceMinor;

    const res = await submitParentPaymentProofAction(ch.id, {
      idempotencyKey: newIdempotencyKey(),
      parentLinkId: bundle.parentLinkId,
      amountMinor: Number(amountMinor),
      referenceNote: (proofNotes[ch.id] ?? '').trim() || null,
      proofAttachmentId: attachmentId,
    });
    setBusyId(null);

    if (!res.success) {
      setErrorMsg(mapErr(res.errorCode));
      return;
    }

    setCharges((prev) => prev.map((c) => (c.id === ch.id ? res.data : c)));
    setProofFiles((prev) => ({ ...prev, [ch.id]: null }));
    setNotice(tPar('proofSubmittedSuccess'));
  };

  const handleSendInquiry = async (
    e: React.FormEvent,
    ch: TuitionChargeDetailDTO,
  ) => {
    e.preventDefault();
    const msg = (inquiryTexts[ch.id] ?? '').trim();
    if (!msg) return;

    setBusyId(`inq-${ch.id}`);
    setErrorMsg(null);
    setNotice(null);

    const res = await createTuitionInquiryAction({
      parentLinkId: bundle.parentLinkId,
      chargeId: ch.id,
      message: msg,
    });
    setBusyId(null);

    if (!res.success) {
      setErrorMsg(mapErr(res.errorCode));
      return;
    }

    setCharges((prev) =>
      prev.map((c) =>
        c.id === ch.id
          ? { ...c, inquiries: [res.data, ...c.inquiries] }
          : c,
      ),
    );
    setInquiryTexts((prev) => ({ ...prev, [ch.id]: '' }));
    setNotice(tPar('inquirySentSuccess'));
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white font-heading flex items-center gap-2">
          <Wallet className="h-6 w-6 text-amber-400" />
          <span>{tPar('pageTitle')}</span>
        </h1>
        <p className="mt-1 text-xs text-slate-400">{tPar('pageSubtitle')}</p>
      </div>

      {allChildren.length > 0 && (
        <ParentChildSwitcher
          locale={locale}
          childrenList={allChildren}
          selectedLinkId={bundle.parentLinkId}
          baseHref={`/${locale}/parent/tuition`}
        />
      )}

      {/* KPIs */}
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4">
          <p className="text-[11px] text-slate-400">{tPar('kpiTotalCharged')}</p>
          <p className="mt-1 text-xl font-bold text-white tabular-nums">
            {formatTuitionMoney(bundle.totalChargedMinor, cur, locale)}
          </p>
        </div>
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4">
          <p className="text-[11px] text-slate-400">{tPar('kpiTotalPaid')}</p>
          <p className="mt-1 text-xl font-bold text-emerald-300 tabular-nums">
            {formatTuitionMoney(bundle.totalPaidMinor, cur, locale)}
          </p>
        </div>
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4">
          <p className="text-[11px] text-slate-400">{tPar('kpiOutstanding')}</p>
          <p className="mt-1 text-xl font-bold text-amber-300 tabular-nums">
            {formatTuitionMoney(bundle.outstandingBalanceMinor, cur, locale)}
          </p>
        </div>
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4">
          <p className="text-[11px] text-slate-400">{tPar('kpiOverdueCount')}</p>
          <p className="mt-1 text-xl font-bold text-rose-300 tabular-nums">
            {bundle.overdueChargesCount}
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

      {/* Charges */}
      {charges.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#243244] bg-[#131E2B] p-10 text-center text-xs text-slate-400">
          {tPar('emptyCharges')}
        </div>
      ) : (
        <div className="space-y-5">
          {charges.map((ch) => {
            const isExpanded = Boolean(expandedIds[ch.id]);
            const confirmedPayments = ch.payments.filter(
              (p) =>
                p.confirmationStatus === 'CONFIRMED' &&
                p.kind === 'PAYMENT' &&
                !p.isReversed,
            );

            return (
              <article
                key={ch.id}
                className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-sky-300">
                        {ch.chargeCode}
                      </span>
                      <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-[10px] font-bold text-amber-300">
                        {t(`chargeStatuses.${ch.status}`)}
                      </span>
                    </div>
                    <h2 className="mt-1 text-base font-bold text-white">
                      {ch.title}
                    </h2>
                    <p className="text-xs text-slate-400">
                      {tPar('dueLabel', { date: ch.dueDate })}
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="text-xs text-slate-400">
                      {tPar('kpiOutstanding')}
                    </p>
                    <p className="text-xl font-extrabold text-amber-300 tabular-nums">
                      {formatTuitionMoney(
                        ch.outstandingBalanceMinor,
                        ch.currencyCode,
                        locale,
                      )}
                    </p>
                  </div>
                </div>

                {/* Calculation Breakdown Toggle (08-028) */}
                <div>
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedIds((prev) => ({
                        ...prev,
                        [ch.id]: !prev[ch.id],
                      }))
                    }
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-400 hover:text-sky-300"
                  >
                    {isExpanded ? (
                      <ChevronUp className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                    <span>{tPar('breakdownToggle')}</span>
                  </button>

                  {isExpanded && (
                    <div className="mt-2 rounded-xl border border-[#1E293B] bg-[#0B131E] p-3.5 space-y-1.5 text-xs">
                      <div className="flex justify-between">
                        <span className="text-slate-400">
                          {tDet('billableSessions')}
                        </span>
                        <span className="font-semibold text-white">
                          {ch.breakdown.billableSessionsCount}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">
                          {tDet('subtotalLabel')}
                        </span>
                        <span className="font-semibold text-white tabular-nums">
                          {formatTuitionMoney(
                            ch.breakdown.subtotalMinor,
                            ch.currencyCode,
                            locale,
                          )}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">
                          {tDet('discountLabel')}
                        </span>
                        <span className="text-emerald-300 tabular-nums">
                          -{formatTuitionMoney(
                            ch.breakdown.discountMinor,
                            ch.currencyCode,
                            locale,
                          )}
                        </span>
                      </div>
                      <div className="flex justify-between font-bold border-t border-[#1E293B] pt-1.5">
                        <span className="text-white">
                          {tDet('finalAmountLabel')}
                        </span>
                        <span className="text-sky-300 tabular-nums">
                          {formatTuitionMoney(
                            ch.breakdown.finalAmountMinor,
                            ch.currencyCode,
                            locale,
                          )}
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {/* VietQR & Proof Upload when balance > 0 */}
                {ch.outstandingBalanceMinor > 0 && (
                  <div className="grid gap-4 lg:grid-cols-2">
                    {ch.vietQr && (
                      <div className="rounded-xl border border-[#1E293B] bg-[#0B131E] p-4 space-y-2.5">
                        <p className="text-xs font-bold text-white flex items-center gap-1.5">
                          <QrCode className="h-4 w-4 text-sky-400" />
                          <span>{tPar('vietQrTitle')}</span>
                        </p>
                        <div className="flex items-center gap-4">
                          <div className="rounded-lg bg-white p-2 shrink-0">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={ch.vietQr.qrImageUrl}
                              alt={tPar('vietQrTitle')}
                              className="h-28 w-28 object-contain"
                            />
                          </div>
                          <div className="text-xs space-y-1 text-slate-300">
                            <p className="font-bold text-white">
                              {ch.vietQr.bankShortName} • {ch.vietQr.accountNumber}
                            </p>
                            <p>{ch.vietQr.accountHolderName}</p>
                            <p className="text-[11px] text-sky-300">
                              {tDet('transferMemoLabel')}{' '}
                              {ch.vietQr.transferContent}
                            </p>
                          </div>
                        </div>
                      </div>
                    )}

                    <form
                      onSubmit={(e) => handleUploadProof(e, ch)}
                      className="rounded-xl border border-[#1E293B] bg-[#0B131E] p-4 space-y-3"
                    >
                      <p className="text-xs font-bold text-white flex items-center gap-1.5">
                        <Upload className="h-4 w-4 text-emerald-400" />
                        <span>{tPar('uploadProofTitle')}</span>
                      </p>
                      <input
                        type="file"
                        required
                        accept="image/png,image/jpeg,image/webp,application/pdf"
                        aria-label={tPar('proofFileLabel')}
                        onChange={(e) =>
                          setProofFiles((prev) => ({
                            ...prev,
                            [ch.id]: e.target.files?.[0] ?? null,
                          }))
                        }
                        className="block w-full text-[11px] text-slate-300 file:mr-2 file:rounded-lg file:border-0 file:bg-sky-500/20 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-sky-300"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="number"
                          min={1}
                          required
                          aria-label={tPar('proofAmountLabel')}
                          value={
                            proofAmounts[ch.id] ?? ch.outstandingBalanceMinor
                          }
                          onChange={(e) =>
                            setProofAmounts((prev) => ({
                              ...prev,
                              [ch.id]: Number(e.target.value),
                            }))
                          }
                          className="h-9 rounded-lg border border-[#243244] bg-[#131E2B] px-2.5 text-xs text-white"
                        />
                        <input
                          type="text"
                          value={proofNotes[ch.id] ?? ''}
                          onChange={(e) =>
                            setProofNotes((prev) => ({
                              ...prev,
                              [ch.id]: e.target.value,
                            }))
                          }
                          placeholder={tPar('proofNoteLabel')}
                          className="h-9 rounded-lg border border-[#243244] bg-[#131E2B] px-2.5 text-xs text-white"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={busyId === `proof-${ch.id}`}
                        className="h-9 w-full rounded-lg bg-emerald-500 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                      >
                        {tPar('submitProofBtn')}
                      </button>
                    </form>
                  </div>
                )}

                {/* Confirmed Receipts (08-032) */}
                {confirmedPayments.length > 0 && (
                  <div className="rounded-xl border border-[#1E293B] bg-[#0B131E] p-3.5 space-y-2 text-xs">
                    <p className="font-bold text-emerald-300">
                      {tPar('receiptsTitle', { count: confirmedPayments.length })}
                    </p>
                    {confirmedPayments.map((pm) => (
                      <div
                        key={pm.id}
                        className="flex flex-wrap items-center justify-between gap-2 border-t border-[#1E293B] pt-2"
                      >
                        <div>
                          <span className="font-mono font-bold text-sky-300">
                            {pm.receiptNumber}
                          </span>{' '}
                          <span className="text-white font-semibold">
                            {formatTuitionMoney(
                              pm.amountMinor,
                              pm.currencyCode,
                              locale,
                            )}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => window.print()}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#243244] bg-[#131E2B] px-2.5 py-1 text-[11px] font-semibold text-slate-200 print:hidden"
                        >
                          <Printer className="h-3 w-3" />
                          <span>{t('common.print')}</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Fee Inquiry Form (08-033) */}
                <form
                  onSubmit={(e) => handleSendInquiry(e, ch)}
                  className="rounded-xl border border-[#1E293B] bg-[#0B131E] p-3.5 space-y-2.5 print:hidden"
                >
                  <p className="text-xs font-bold text-white flex items-center gap-1.5">
                    <MessageSquare className="h-3.5 w-3.5 text-violet-400" />
                    <span>{tPar('inquiryTitle')}</span>
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={inquiryTexts[ch.id] ?? ''}
                      onChange={(e) =>
                        setInquiryTexts((prev) => ({
                          ...prev,
                          [ch.id]: e.target.value,
                        }))
                      }
                      placeholder={tPar('inquiryPlaceholder')}
                      className="h-9 flex-1 rounded-lg border border-[#243244] bg-[#131E2B] px-3 text-xs text-white"
                    />
                    <button
                      type="submit"
                      disabled={busyId === `inq-${ch.id}`}
                      className="h-9 rounded-lg bg-sky-500 px-3.5 text-xs font-bold text-slate-950"
                    >
                      {tPar('submitInquiryBtn')}
                    </button>
                  </div>
                </form>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
