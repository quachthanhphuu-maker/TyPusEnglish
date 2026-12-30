'use client';

import * as React from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  Download,
  Loader2,
  Plus,
  Printer,
  QrCode,
  Trash2,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import {
  ABSENCE_BILLING_POLICIES,
  FEE_BILLING_MODELS,
  REVENUE_PERIOD_WINDOWS,
  TUITION_CHARGE_STATUSES,
  TUITION_CURRENCIES,
  type AbsenceBillingPolicy,
  type FeeBillingModel,
  type FeePlanDTO,
  type RevenuePeriodWindow,
  type TuitionChargeSummaryDTO,
  type TuitionCurrencyCode,
  type TuitionErrorCode,
  type TutorBankAccountDTO,
  type TutorFinanceAnalyticsBundleDTO,
} from '@/modules/tuition/contracts/tuition-contract';
import {
  createManualChargeAction,
  deleteTutorBankAccountAction,
  generateCompletedLessonChargesAction,
  upsertFeePlanAction,
  upsertTutorBankAccountAction,
} from '@/modules/tuition/actions';
import type { TutorEnrollmentOption } from '../parents/tutor-parents-client';
import {
  KNOWN_TUITION_ERRORS,
  RevenueGrowthSvgChart,
  formatTuitionMoney,
} from './_components/tuition-utils';
import { ZaloShareButton } from '@/components/shared/zalo-share-button';
import {
  VietQrGreetingCard,
  type VietQrCardPrefill,
} from './_components/vietqr-greeting-card';
import { MonthlySettlementPanel } from './_components/monthly-settlement-panel';
import {
  VnBankLogo,
  VnBankPicker,
  findVnBankByBin,
} from './_components/vn-bank-picker';

interface TutorTuitionClientProps {
  locale: 'vi' | 'en';
  initialCharges: TuitionChargeSummaryDTO[];
  initialFeePlans: FeePlanDTO[];
  initialBankAccounts: TutorBankAccountDTO[];
  initialAnalytics: TutorFinanceAnalyticsBundleDTO;
  enrollments: TutorEnrollmentOption[];
  classes: Array<{ id: string; name: string }>;
  fixedClassId?: string;
  fixedClassName?: string;
}

type TuitionTab =
  | 'BILLING'
  | 'SETTLEMENT'
  | 'PLANS'
  | 'BANK'
  | 'ANALYTICS'
  | 'QR_CARD';

const CHARGE_BADGE_MAP: Record<string, string> = {
  UNPAID: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  PARTIALLY_PAID: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  PAID: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  OVERDUE: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
};

export function TutorTuitionClient({
  locale,
  initialCharges,
  initialFeePlans,
  initialBankAccounts,
  initialAnalytics,
  enrollments,
  classes,
  fixedClassId,
  fixedClassName,
}: TutorTuitionClientProps) {
  const t = useTranslations('tuition');
  const tHub = useTranslations('tuition.hub');
  const tBankForm = useTranslations('tuition.bankForm');
  const tZalo = useTranslations('zalo');

  const [tab, setTab] = React.useState<TuitionTab>('BILLING');
  const [qrCardPrefill, setQrCardPrefill] =
    React.useState<VietQrCardPrefill | null>(null);
  const [charges, setCharges] =
    React.useState<TuitionChargeSummaryDTO[]>(initialCharges);
  const [feePlans, setFeePlans] = React.useState<FeePlanDTO[]>(initialFeePlans);
  const [bankAccounts, setBankAccounts] =
    React.useState<TutorBankAccountDTO[]>(initialBankAccounts);
  const [analyticsWindow, setAnalyticsWindow] =
    React.useState<RevenuePeriodWindow>(initialAnalytics.window);

  // Filters
  const [classFilter, setClassFilter] = React.useState(fixedClassId ?? 'ALL');
  const [statusFilter, setStatusFilter] = React.useState('ALL');
  const [monthFilter, setMonthFilter] = React.useState('ALL');

  // Modals
  const [genOpen, setGenOpen] = React.useState(false);
  const [genClassId, setGenClassId] = React.useState(
    fixedClassId ?? classes[0]?.id ?? '',
  );
  const [genMonth, setGenMonth] = React.useState(
    new Date().toISOString().slice(0, 7),
  );
  const [genDueDate, setGenDueDate] = React.useState(
    new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10),
  );

  const [manualOpen, setManualOpen] = React.useState(false);
  const [manualEnrollmentId, setManualEnrollmentId] = React.useState(
    enrollments[0]?.enrollmentId ?? '',
  );
  const [manualTitle, setManualTitle] = React.useState('');
  const [manualMonth, setManualMonth] = React.useState(
    new Date().toISOString().slice(0, 7),
  );
  const [manualAmount, setManualAmount] = React.useState(500000);
  const [manualDueDate, setManualDueDate] = React.useState(
    new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10),
  );

  const [planOpen, setPlanOpen] = React.useState(false);
  const [planClassId, setPlanClassId] = React.useState(
    fixedClassId ?? classes[0]?.id ?? '',
  );
  const [planModel, setPlanModel] =
    React.useState<FeeBillingModel>('PER_SESSION');
  const [planCurrency, setPlanCurrency] =
    React.useState<TuitionCurrencyCode>('VND');
  const [planRate, setPlanRate] = React.useState(250000);
  const [planPackageSessions, setPlanPackageSessions] = React.useState(12);
  const [planDiscountPct, setPlanDiscountPct] = React.useState(0);
  const [planAbsence, setPlanAbsence] = React.useState<AbsenceBillingPolicy>(
    'WAIVE_EXCUSED_AND_MAKEUP',
  );

  // Bank form
  const [bankBin, setBankBin] = React.useState('970436');
  const [bankShortName, setBankShortName] = React.useState('Vietcombank');
  const [accountNumber, setAccountNumber] = React.useState('');
  const [accountHolderName, setAccountHolderName] = React.useState('');
  const [lookupStatus, setLookupStatus] = React.useState<
    'idle' | 'loading' | 'verified' | 'not_configured' | 'invalid'
  >('idle');
  const accountNumberInputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    const trimmed = accountNumber.trim();
    if (!bankBin || trimmed.length < 6) {
      setLookupStatus('idle');
      setAccountHolderName('');
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLookupStatus('loading');
      try {
        const res = await fetch('/api/v1/tuition/vietqr/lookup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ bankBin, accountNumber: trimmed }),
          signal: controller.signal,
        });
        const json = (await res.json().catch(() => ({}))) as {
          data?: { accountName?: string | null; configured?: boolean };
          accountName?: string | null;
          configured?: boolean;
        };
        if (controller.signal.aborted) return;

        const payload = json?.data ?? json;
        const resolvedName =
          typeof payload?.accountName === 'string'
            ? payload.accountName.trim()
            : '';

        if (res.ok && resolvedName) {
          setAccountHolderName(resolvedName);
          setLookupStatus('verified');
        } else if (payload?.configured === false) {
          setLookupStatus('not_configured');
        } else {
          setAccountHolderName('');
          setLookupStatus('invalid');
          accountNumberInputRef.current?.focus();
        }
      } catch {
        if (!controller.signal.aborted) {
          setAccountHolderName('');
          setLookupStatus('invalid');
          accountNumberInputRef.current?.focus();
        }
      }
    }, 450);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [bankBin, accountNumber]);

  const [busy, setBusy] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const mapErr = (code: TuitionErrorCode) => {
    const safe = KNOWN_TUITION_ERRORS.includes(code) ? code : 'INTERNAL_ERROR';
    return t(`errors.${safe}`);
  };

  const monthOptions = React.useMemo(() => {
    const set = new Set<string>();
    for (const c of charges) {
      if (c.billingMonth) set.add(c.billingMonth);
    }
    return Array.from(set).sort().reverse();
  }, [charges]);

  const filteredCharges = React.useMemo(() => {
    return charges.filter((c) => {
      if (classFilter !== 'ALL' && c.classId !== classFilter) return false;
      if (statusFilter !== 'ALL' && c.status !== statusFilter) return false;
      if (monthFilter !== 'ALL' && c.billingMonth !== monthFilter) return false;
      return true;
    });
  }, [charges, classFilter, statusFilter, monthFilter]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    const res = await generateCompletedLessonChargesAction({
      classId: genClassId,
      billingMonth: genMonth,
      dueDate: genDueDate,
    });
    setBusy(false);
    if (!res.success) {
      setErrorMsg(mapErr(res.errorCode));
      return;
    }
    setCharges((prev) => [...res.data.charges, ...prev]);
    setGenOpen(false);
    setNotice(tHub('generateModal.success', { count: res.data.charges.length }));
  };

  const handleCreateManual = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    const res = await createManualChargeAction({
      enrollmentId: manualEnrollmentId,
      title: manualTitle.trim(),
      billingMonth: manualMonth.trim() || null,
      currencyCode: 'VND',
      amountDueMinor: Number(manualAmount),
      dueDate: manualDueDate,
    });
    setBusy(false);
    if (!res.success) {
      setErrorMsg(mapErr(res.errorCode));
      return;
    }
    setCharges((prev) => [res.data, ...prev]);
    setManualOpen(false);
    setManualTitle('');
    setNotice(tHub('manualModal.success'));
  };

  const handleUpsertPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    const res = await upsertFeePlanAction({
      classId: planClassId,
      billingModel: planModel,
      currencyCode: planCurrency,
      unitRateMinor: Number(planRate),
      packageSessionsCount:
        planModel === 'PREPAID_PACKAGE' ? Number(planPackageSessions) : null,
      discountPercent: Number(planDiscountPct),
      absencePolicy: planAbsence,
    });
    setBusy(false);
    if (!res.success) {
      setErrorMsg(mapErr(res.errorCode));
      return;
    }
    setFeePlans((prev) => {
      const idx = prev.findIndex((p) => p.id === res.data.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = res.data;
        return next;
      }
      return [res.data, ...prev];
    });
    setPlanOpen(false);
    setNotice(tHub('feePlanModal.success'));
  };

  const handleSaveBank = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accountHolderName.trim()) {
      if (lookupStatus !== 'not_configured') {
        setLookupStatus('invalid');
      }
      accountNumberInputRef.current?.focus();
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    const res = await upsertTutorBankAccountAction({
      bankBin: bankBin.trim(),
      bankShortName: bankShortName.trim(),
      accountNumber: accountNumber.trim(),
      accountHolderName: accountHolderName.trim(),
      isDefault: true,
    });
    setBusy(false);
    if (!res.success) {
      setErrorMsg(mapErr(res.errorCode));
      return;
    }
    setBankAccounts((prev) => [
      res.data,
      ...prev.filter((b) => b.id !== res.data.id),
    ]);
    setAccountNumber('');
    setAccountHolderName('');
    setNotice(tHub('bankSavedSuccess'));
  };

  const handleDeleteBank = async (bankId: string) => {
    setBusy(true);
    const res = await deleteTutorBankAccountAction(bankId);
    setBusy(false);
    if (!res.success) {
      setErrorMsg(mapErr(res.errorCode));
      return;
    }
    setBankAccounts((prev) => prev.filter((b) => b.id !== bankId));
    setNotice(tHub('bankDeletedSuccess'));
  };

  const cur = initialAnalytics.currencyCode;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          {fixedClassId && (
            <Link
              href={`/${locale}/tutor/classes/${fixedClassId}`}
              className="inline-flex items-center gap-1 text-xs font-semibold text-sky-400 hover:text-sky-300 mb-1"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{fixedClassName ?? t('common.cancel')}</span>
            </Link>
          )}
          <h1 className="text-2xl font-bold tracking-tight text-white font-heading flex items-center gap-2">
            <Wallet className="h-6 w-6 text-amber-400" />
            <span>
              {fixedClassName
                ? `${fixedClassName} — ${tHub('pageTitle')}`
                : tHub('pageTitle')}
            </span>
          </h1>
          <p className="mt-1 text-xs text-slate-400 max-w-2xl">
            {tHub('pageSubtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <a
            href="/api/v1/tuition/export"
            download
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#243244] bg-[#131E2B] px-3.5 text-xs font-semibold text-slate-200 hover:border-emerald-500/40"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{t('common.exportCsv')}</span>
          </a>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#243244] bg-[#131E2B] px-3.5 text-xs font-semibold text-slate-200 hover:text-white"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>{t('common.print')}</span>
          </button>
          <button
            type="button"
            disabled={classes.length === 0}
            onClick={() => setGenOpen(true)}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-sky-500/30 bg-sky-500/15 px-3.5 text-xs font-bold text-sky-300 hover:bg-sky-500/25 disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{tHub('generateBtn')}</span>
          </button>
          <button
            type="button"
            disabled={enrollments.length === 0}
            onClick={() => setManualOpen(true)}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#0EA5E9] to-[#0284C7] px-4 text-xs font-bold text-white shadow-lg shadow-[#0EA5E9]/20 hover:opacity-95 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            <span>{tHub('manualChargeBtn')}</span>
          </button>
        </div>
      </div>

      {/* Top KPI Cards */}
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-5">
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4">
          <p className="text-[11px] text-slate-400">{tHub('kpiCollected')}</p>
          <p className="mt-1 text-xl font-bold text-emerald-300 tabular-nums">
            {formatTuitionMoney(initialAnalytics.totalCollectedMinor, cur, locale)}
          </p>
        </div>
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4">
          <p className="text-[11px] text-slate-400">{tHub('kpiOutstanding')}</p>
          <p className="mt-1 text-xl font-bold text-amber-300 tabular-nums">
            {formatTuitionMoney(
              initialAnalytics.totalOutstandingMinor,
              cur,
              locale,
            )}
          </p>
        </div>
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4">
          <p className="text-[11px] text-slate-400">{tHub('kpiOverdue')}</p>
          <p className="mt-1 text-xl font-bold text-rose-300 tabular-nums">
            {formatTuitionMoney(initialAnalytics.totalOverdueMinor, cur, locale)}
          </p>
        </div>
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4">
          <p className="text-[11px] text-slate-400">{tHub('kpiPendingProofs')}</p>
          <p className="mt-1 text-xl font-bold text-sky-300 tabular-nums">
            {initialAnalytics.pendingConfirmationCount}
          </p>
        </div>
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4 col-span-2 lg:col-span-1">
          <p className="text-[11px] text-slate-400">{tHub('kpiOpenInquiries')}</p>
          <p className="mt-1 text-xl font-bold text-violet-300 tabular-nums">
            {initialAnalytics.openInquiriesCount}
          </p>
        </div>
      </div>

      {notice && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-300 print:hidden">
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
          className="flex items-center justify-between rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-300 print:hidden"
        >
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)} aria-label={t('common.dismiss')}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 rounded-2xl border border-[#1E293B] bg-[#131E2B] p-2.5 print:hidden">
        {(
          [
            ['BILLING', tHub('tabBilling', { count: filteredCharges.length })],
            ['SETTLEMENT', t('settlement.tabLabel')],
            ['PLANS', tHub('tabFeePlans', { count: feePlans.length })],
            ['BANK', tHub('tabBank', { count: bankAccounts.length })],
            ['QR_CARD', t('qrCard.tabLabel')],
            ['ANALYTICS', tHub('tabAnalytics')],
          ] as Array<[TuitionTab, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              tab === key
                ? 'bg-sky-500 text-slate-950'
                : 'bg-[#0B131E] text-slate-300 hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: Monthly Billing Sheet */}
      {tab === 'BILLING' && (
        <section className="space-y-4">
          <div className="flex flex-wrap gap-3 print:hidden">
            {!fixedClassId && (
              <select
                value={classFilter}
                onChange={(e) => setClassFilter(e.target.value)}
                className="h-9 rounded-xl border border-[#243244] bg-[#131E2B] px-3 text-xs text-white"
              >
                <option value="ALL">{t('common.allClasses')}</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            )}
            <select
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              className="h-9 rounded-xl border border-[#243244] bg-[#131E2B] px-3 text-xs text-white"
            >
              <option value="ALL">{t('common.allMonths')}</option>
              {monthOptions.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-9 rounded-xl border border-[#243244] bg-[#131E2B] px-3 text-xs text-white"
            >
              <option value="ALL">{t('common.allStatuses')}</option>
              {TUITION_CHARGE_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {t(`chargeStatuses.${s}`)}
                </option>
              ))}
            </select>
          </div>

          {filteredCharges.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#243244] bg-[#131E2B] p-10 text-center text-xs text-slate-400">
              {tHub('billingEmpty')}
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-[#1E293B] bg-[#131E2B]">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#0B131E] text-[11px] uppercase tracking-wider text-slate-400 border-b border-[#1E293B]">
                  <tr>
                    <th className="px-4 py-3">{tHub('colStudent')}</th>
                    <th className="px-4 py-3">{tHub('colClass')}</th>
                    <th className="px-4 py-3">{tHub('colMonth')}</th>
                    <th className="px-4 py-3">{tHub('colDueDate')}</th>
                    <th className="px-4 py-3 text-right">{tHub('colAmountDue')}</th>
                    <th className="px-4 py-3 text-right">{tHub('colPaid')}</th>
                    <th className="px-4 py-3 text-right">{tHub('colBalance')}</th>
                    <th className="px-4 py-3">{tHub('colStatus')}</th>
                    <th className="px-4 py-3 text-right print:hidden" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E293B]">
                  {filteredCharges.map((ch) => (
                    <tr key={ch.id} className="hover:bg-[#0B131E]/60">
                      <td className="px-4 py-3 font-semibold text-white">
                        {ch.studentName}
                      </td>
                      <td className="px-4 py-3 text-slate-300">{ch.className}</td>
                      <td className="px-4 py-3 text-slate-400">
                        {ch.billingMonth ?? '--'}
                      </td>
                      <td className="px-4 py-3 text-slate-300">{ch.dueDate}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-white">
                        {formatTuitionMoney(
                          ch.amountDueMinor,
                          ch.currencyCode,
                          locale,
                        )}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-emerald-300">
                        {formatTuitionMoney(
                          ch.confirmedPaidMinor,
                          ch.currencyCode,
                          locale,
                        )}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums font-bold text-amber-300">
                        {formatTuitionMoney(
                          ch.outstandingBalanceMinor,
                          ch.currencyCode,
                          locale,
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${CHARGE_BADGE_MAP[ch.status] ?? 'bg-slate-800 text-slate-300'}`}
                        >
                          {t(`chargeStatuses.${ch.status}`)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right print:hidden">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {(ch.status === 'UNPAID' ||
                            ch.status === 'OVERDUE' ||
                            ch.status === 'PARTIALLY_PAID') && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setQrCardPrefill({
                                    key: `${ch.id}-${Date.now()}`,
                                    amountVnd: ch.outstandingBalanceMinor,
                                    memo: `Hoc phi - ${ch.studentName} - ${ch.title}`,
                                    greeting:
                                      locale === 'en'
                                        ? `Dear Parent, here is the tuition QR card for ${ch.studentName} (${ch.title}). Thank you for your continued support!`
                                        : `Kính gửi Quý phụ huynh thông tin học phí của em ${ch.studentName} (${ch.title}). Cảm ơn gia đình đã luôn đồng hành cùng lớp!`,
                                  });
                                  setTab('QR_CARD');
                                }}
                                className="inline-flex h-7 items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 text-[11px] font-semibold text-emerald-300 transition-colors hover:bg-emerald-500/25 hover:text-white"
                              >
                                <QrCode className="h-3 w-3" aria-hidden="true" />
                                <span>{t('charges.openQrCard')}</span>
                              </button>
                              <ZaloShareButton
                                compact
                                label={tZalo('remindTuition')}
                                copiedLabel={tZalo('copiedHint')}
                                message={
                                  locale === 'en'
                                    ? `[TyPusEnglish] Tuition reminder for ${ch.studentName} (${ch.className})\nAmount due: ${formatTuitionMoney(ch.outstandingBalanceMinor, ch.currencyCode, locale)}\nDue date: ${ch.dueDate}\nTransfer memo: TP-${ch.id.slice(0, 8).toUpperCase()}`
                                    : `[TyPusEnglish] Nhắc học phí em ${ch.studentName} (lớp ${ch.className})\nSố tiền cần thanh toán: ${formatTuitionMoney(ch.outstandingBalanceMinor, ch.currencyCode, locale)}\nHạn đóng: ${ch.dueDate}\nNội dung CK: TP-${ch.id.slice(0, 8).toUpperCase()}`
                                }
                              />
                            </>
                          )}
                          <Link
                            href={`/${locale}/tutor/tuition/charges/${ch.id}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#243244] bg-[#0B131E] px-2.5 py-1 text-[11px] font-semibold text-sky-300 hover:border-sky-500/40"
                          >
                            <span>{tHub('openChargeBtn')}</span>
                            <ArrowRight className="h-3 w-3" />
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* TAB 2: Fee Plans */}
      {tab === 'PLANS' && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-white">
              {tHub('feePlansHeading')}
            </h2>
            <button
              type="button"
              onClick={() => setPlanOpen(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-sky-500 px-3.5 text-xs font-bold text-slate-950 hover:bg-sky-400"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{tHub('addFeePlanBtn')}</span>
            </button>
          </div>

          {feePlans.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#243244] bg-[#131E2B] p-10 text-center text-xs text-slate-400">
              {tHub('feePlansEmpty')}
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {feePlans.map((fp) => (
                <div
                  key={fp.id}
                  className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded bg-sky-500/15 px-2 py-0.5 text-[10px] font-bold text-sky-300">
                      {t(`billingModels.${fp.billingModel}`)}
                    </span>
                    <span className="text-sm font-bold text-emerald-300 tabular-nums">
                      {formatTuitionMoney(fp.unitRateMinor, fp.currencyCode, locale)}
                    </span>
                  </div>
                  <p className="text-sm font-bold text-white">
                    {fp.className}
                    {fp.studentName ? ` — ${fp.studentName}` : ''}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {t(`absencePolicies.${fp.absencePolicy}`)}
                  </p>
                  {(fp.discountPercent > 0 || fp.discountFixedMinor > 0) && (
                    <span className="inline-block rounded bg-violet-500/15 px-2 py-0.5 text-[10px] font-semibold text-violet-300">
                      {tHub('discountBadge', {
                        percent: fp.discountPercent,
                        fixed: formatTuitionMoney(
                          fp.discountFixedMinor,
                          fp.currencyCode,
                          locale,
                        ),
                      })}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB 3: Bank & VietQR */}
      {tab === 'BANK' && (
        <section className="grid gap-5 lg:grid-cols-2">
          <form
            onSubmit={handleSaveBank}
            className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-3"
          >
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Building2 className="h-4 w-4 text-sky-400" />
              <span>{tHub('bankHeading')}</span>
            </h2>
            <VnBankPicker
              selectedBin={bankBin}
              onSelect={(bank) => {
                setBankBin(bank.bin);
                setBankShortName(bank.shortName);
              }}
              label={tHub('bankShortLabel')}
              searchPlaceholder={tHub('bankSearchPlaceholder')}
              emptyText={tHub('bankEmptySearch')}
            />
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                {tHub('accountNumberLabel')}
              </label>
              <input
                ref={accountNumberInputRef}
                type="text"
                required
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value)}
                className={`h-9 w-full rounded-xl border bg-[#0B131E] px-3 text-xs text-white outline-none ${
                  lookupStatus === 'invalid'
                    ? 'border-rose-500/70 focus:border-rose-400'
                    : 'border-[#243244] focus:border-sky-500'
                }`}
              />
              {lookupStatus === 'loading' && (
                <div className="mt-2 flex items-center gap-2 rounded-xl border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-xs text-sky-300">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  <span>{tBankForm('lookingUp')}</span>
                </div>
              )}
              {lookupStatus === 'invalid' && (
                <p role="alert" className="mt-1.5 text-xs font-medium text-rose-400">
                  {tBankForm('invalidAccountNumber')}
                </p>
              )}
            </div>

            {lookupStatus === 'verified' && accountHolderName.trim() && (
              <div className="flex items-center gap-2.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5">
                <CheckCircle2
                  className="h-4 w-4 shrink-0 text-emerald-400"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-emerald-200">
                    ✓ {accountHolderName}
                  </p>
                  <p className="text-[10px] text-emerald-300/80">
                    {tBankForm('verifiedBadge')}
                  </p>
                </div>
              </div>
            )}

            {lookupStatus === 'not_configured' && (
              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  {tHub('accountHolderLabel')}
                </label>
                <input
                  type="text"
                  required
                  value={accountHolderName}
                  onChange={(e) => setAccountHolderName(e.target.value)}
                  className="h-9 w-full rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs text-white"
                />
                <p className="mt-1 text-[11px] text-slate-400">
                  {tBankForm('lookupNotConfiguredHint')}
                </p>
              </div>
            )}

            <button
              type="submit"
              disabled={busy || !accountHolderName.trim()}
              className="h-9 rounded-xl bg-sky-500 px-4 text-xs font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
            >
              {tHub('addBankBtn')}
            </button>
          </form>

          <div className="space-y-3">
            {bankAccounts.map((b) => {
              const matchedBank = findVnBankByBin(b.bankBin);
              return (
                <div
                  key={b.id}
                  className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4 flex items-center justify-between gap-3"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <VnBankLogo
                      logoCode={matchedBank?.logoCode}
                      shortName={b.bankShortName}
                      size="md"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-bold text-white">
                          {b.bankShortName}
                        </p>
                        {b.isDefault && (
                          <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                            {tHub('defaultBankBadge')}
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-mono text-sky-300 mt-0.5">
                        {b.accountNumber}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {b.accountHolderName}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleDeleteBank(b.id)}
                    aria-label="Delete bank account"
                    className="rounded-lg bg-rose-500/10 p-2 text-rose-300 hover:bg-rose-500/20"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* TAB 1B: 1-Click Monthly Settlement */}
      {tab === 'SETTLEMENT' && (
        <div className="space-y-6">
          <MonthlySettlementPanel
            locale={locale}
            classes={classes}
            fixedClassId={fixedClassId}
            onChargesGenerated={(created) =>
              setCharges((prev) => [...created, ...prev])
            }
            onCreateQrCard={(prefill) => {
              setQrCardPrefill(prefill);
            }}
          />
          {qrCardPrefill && (
            <div className="border-t border-[#1E293B] pt-6">
              <VietQrGreetingCard
                bankAccounts={bankAccounts}
                locale={locale}
                onGoToBankTab={() => setTab('BANK')}
                prefill={qrCardPrefill}
              />
            </div>
          )}
        </div>
      )}

      {/* TAB 4: Revenue & Growth Analytics (08-034..040) */}
      {tab === 'QR_CARD' && (
        <VietQrGreetingCard
          bankAccounts={bankAccounts}
          locale={locale}
          onGoToBankTab={() => setTab('BANK')}
          prefill={qrCardPrefill}
        />
      )}

      {tab === 'ANALYTICS' && (
        <section className="space-y-5">
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="lg:col-span-2 rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-white flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 text-emerald-400" />
                  <span>{tHub('analytics.growthTitle')}</span>
                </h2>
                <div className="inline-flex rounded-xl border border-[#243244] bg-[#0B131E] p-1">
                  {REVENUE_PERIOD_WINDOWS.map((win) => (
                    <button
                      key={win}
                      type="button"
                      onClick={() => setAnalyticsWindow(win)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                        analyticsWindow === win
                          ? 'bg-sky-500 text-slate-950'
                          : 'text-slate-300'
                      }`}
                    >
                      {t(`windows.${win}`)}
                    </button>
                  ))}
                </div>
              </div>

              <RevenueGrowthSvgChart
                points={initialAnalytics.growthSeries}
                currencyCode={cur}
                locale={locale}
                title={tHub('analytics.growthTitle')}
                emptyText={tHub('analytics.growthEmpty')}
              />
            </div>

            <div className="space-y-4">
              <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5">
                <p className="text-[11px] text-slate-400">
                  {tHub('analytics.hourlyTitle')}
                </p>
                <p className="mt-1 text-2xl font-bold text-sky-300 tabular-nums">
                  {initialAnalytics.effectiveHourlyRevenueMinor !== null
                    ? formatTuitionMoney(
                        initialAnalytics.effectiveHourlyRevenueMinor,
                        cur,
                        locale,
                      )
                    : '--'}
                </p>
                <p className="text-[11px] text-slate-400 mt-1">
                  {tHub('analytics.hourlySub', {
                    hours: initialAnalytics.totalTaughtHours,
                  })}
                </p>
              </div>

              <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5">
                <p className="text-[11px] text-slate-400">
                  {tHub('analytics.projectedTitle')}
                </p>
                <p className="mt-1 text-2xl font-bold text-emerald-300 tabular-nums">
                  {formatTuitionMoney(
                    initialAnalytics.projectedNextMonthRevenueMinor,
                    cur,
                    locale,
                  )}
                </p>
              </div>
            </div>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-3">
              <h3 className="text-sm font-bold text-white">
                {tHub('analytics.byClassTitle')}
              </h3>
              <div className="space-y-2 text-xs">
                {initialAnalytics.byClass.map((row) => (
                  <div
                    key={row.classId}
                    className="flex items-center justify-between rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 py-2.5"
                  >
                    <span className="font-semibold text-white">
                      {row.className}
                    </span>
                    <span className="font-bold text-emerald-300 tabular-nums">
                      {formatTuitionMoney(
                        row.collectedMinor,
                        row.currencyCode,
                        locale,
                      )}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-3">
              <h3 className="text-sm font-bold text-white">
                {tHub('analytics.byStudentDebtTitle')}
              </h3>
              <div className="space-y-2 text-xs">
                {initialAnalytics.byStudent.map((row) => (
                  <div
                    key={row.enrollmentId}
                    className="flex items-center justify-between rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 py-2.5"
                  >
                    <div>
                      <p className="font-semibold text-white">
                        {row.studentName}
                      </p>
                      <p className="text-[10px] text-slate-400">
                        {row.className}
                      </p>
                    </div>
                    <span className="font-bold text-amber-300 tabular-nums">
                      {formatTuitionMoney(
                        row.outstandingBalanceMinor,
                        row.currencyCode,
                        locale,
                      )}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Auto-Generate Modal */}
      {genOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md rounded-2xl border border-[#1E293B] bg-[#0B131E] p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#1E293B] pb-3">
              <h2 className="text-sm font-bold text-white">
                {tHub('generateModal.title')}
              </h2>
              <button type="button" onClick={() => setGenOpen(false)} aria-label={t('common.close')}>
                <X className="h-4 w-4 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleGenerate} className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  {tHub('generateModal.classLabel')}
                </label>
                <select
                  value={genClassId}
                  onChange={(e) => setGenClassId(e.target.value)}
                  className="h-9 w-full rounded-xl border border-[#243244] bg-[#131E2B] px-3 text-xs text-white"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    {tHub('generateModal.monthLabel')}
                  </label>
                  <input
                    type="month"
                    required
                    value={genMonth}
                    onChange={(e) => setGenMonth(e.target.value)}
                    className="h-9 w-full rounded-xl border border-[#243244] bg-[#131E2B] px-3 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    {tHub('generateModal.dueDateLabel')}
                  </label>
                  <input
                    type="date"
                    required
                    value={genDueDate}
                    onChange={(e) => setGenDueDate(e.target.value)}
                    className="h-9 w-full rounded-xl border border-[#243244] bg-[#131E2B] px-3 text-xs text-white"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setGenOpen(false)}
                  className="h-9 rounded-xl border border-[#243244] bg-[#131E2B] px-4 text-xs text-slate-300"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="h-9 rounded-xl bg-sky-500 px-4 text-xs font-bold text-slate-950"
                >
                  {tHub('generateModal.submitBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manual Charge Modal */}
      {manualOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md rounded-2xl border border-[#1E293B] bg-[#0B131E] p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#1E293B] pb-3">
              <h2 className="text-sm font-bold text-white">
                {tHub('manualModal.title')}
              </h2>
              <button type="button" onClick={() => setManualOpen(false)} aria-label={t('common.close')}>
                <X className="h-4 w-4 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleCreateManual} className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  {tHub('manualModal.enrollmentLabel')}
                </label>
                <select
                  value={manualEnrollmentId}
                  onChange={(e) => setManualEnrollmentId(e.target.value)}
                  className="h-9 w-full rounded-xl border border-[#243244] bg-[#131E2B] px-3 text-xs text-white"
                >
                  {enrollments.map((enr) => (
                    <option key={enr.enrollmentId} value={enr.enrollmentId}>
                      {enr.studentName} — {enr.className}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  {tHub('manualModal.chargeTitleLabel')}
                </label>
                <input
                  type="text"
                  required
                  value={manualTitle}
                  onChange={(e) => setManualTitle(e.target.value)}
                  placeholder={tHub('manualModal.chargeTitlePlaceholder')}
                  className="h-9 w-full rounded-xl border border-[#243244] bg-[#131E2B] px-3 text-xs text-white"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    {tHub('manualModal.monthLabel')}
                  </label>
                  <input
                    type="month"
                    value={manualMonth}
                    onChange={(e) => setManualMonth(e.target.value)}
                    className="h-9 w-full rounded-xl border border-[#243244] bg-[#131E2B] px-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    {tHub('manualModal.amountLabel')}
                  </label>
                  <input
                    type="number"
                    min={1000}
                    required
                    value={manualAmount}
                    onChange={(e) => setManualAmount(Number(e.target.value))}
                    className="h-9 w-full rounded-xl border border-[#243244] bg-[#131E2B] px-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    {tHub('manualModal.dueDateLabel')}
                  </label>
                  <input
                    type="date"
                    required
                    value={manualDueDate}
                    onChange={(e) => setManualDueDate(e.target.value)}
                    className="h-9 w-full rounded-xl border border-[#243244] bg-[#131E2B] px-2 text-xs text-white"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setManualOpen(false)}
                  className="h-9 rounded-xl border border-[#243244] bg-[#131E2B] px-4 text-xs text-slate-300"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="h-9 rounded-xl bg-sky-500 px-4 text-xs font-bold text-slate-950"
                >
                  {tHub('manualModal.submitBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Fee Plan Modal */}
      {planOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md rounded-2xl border border-[#1E293B] bg-[#0B131E] p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#1E293B] pb-3">
              <h2 className="text-sm font-bold text-white">
                {tHub('feePlanModal.title')}
              </h2>
              <button type="button" onClick={() => setPlanOpen(false)} aria-label={t('common.close')}>
                <X className="h-4 w-4 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleUpsertPlan} className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  {tHub('feePlanModal.classLabel')}
                </label>
                <select
                  value={planClassId}
                  onChange={(e) => setPlanClassId(e.target.value)}
                  className="h-9 w-full rounded-xl border border-[#243244] bg-[#131E2B] px-3 text-xs text-white"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    {tHub('feePlanModal.modelLabel')}
                  </label>
                  <select
                    value={planModel}
                    onChange={(e) =>
                      setPlanModel(e.target.value as FeeBillingModel)
                    }
                    className="h-9 w-full rounded-xl border border-[#243244] bg-[#131E2B] px-3 text-xs text-white"
                  >
                    {FEE_BILLING_MODELS.map((m) => (
                      <option key={m} value={m}>
                        {t(`billingModels.${m}`)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    {tHub('feePlanModal.currencyLabel')}
                  </label>
                  <select
                    value={planCurrency}
                    onChange={(e) =>
                      setPlanCurrency(e.target.value as TuitionCurrencyCode)
                    }
                    className="h-9 w-full rounded-xl border border-[#243244] bg-[#131E2B] px-3 text-xs text-white"
                  >
                    {TUITION_CURRENCIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    {tHub('feePlanModal.rateLabel')}
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={planRate}
                    onChange={(e) => setPlanRate(Number(e.target.value))}
                    className="h-9 w-full rounded-xl border border-[#243244] bg-[#131E2B] px-3 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    {tHub('feePlanModal.discountPercentLabel')}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={planDiscountPct}
                    onChange={(e) => setPlanDiscountPct(Number(e.target.value))}
                    className="h-9 w-full rounded-xl border border-[#243244] bg-[#131E2B] px-3 text-xs text-white"
                  />
                </div>
              </div>
              {planModel === 'PREPAID_PACKAGE' && (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    {tHub('feePlanModal.packageSessionsLabel')}
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={planPackageSessions}
                    onChange={(e) =>
                      setPlanPackageSessions(Number(e.target.value))
                    }
                    className="h-9 w-full rounded-xl border border-[#243244] bg-[#131E2B] px-3 text-xs text-white"
                  />
                </div>
              )}
              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  {tHub('feePlanModal.absencePolicyLabel')}
                </label>
                <select
                  value={planAbsence}
                  onChange={(e) =>
                    setPlanAbsence(e.target.value as AbsenceBillingPolicy)
                  }
                  className="h-9 w-full rounded-xl border border-[#243244] bg-[#131E2B] px-3 text-xs text-white"
                >
                  {ABSENCE_BILLING_POLICIES.map((p) => (
                    <option key={p} value={p}>
                      {t(`absencePolicies.${p}`)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPlanOpen(false)}
                  className="h-9 rounded-xl border border-[#243244] bg-[#131E2B] px-4 text-xs text-slate-300"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="h-9 rounded-xl bg-sky-500 px-4 text-xs font-bold text-slate-950"
                >
                  {tHub('feePlanModal.submitBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
