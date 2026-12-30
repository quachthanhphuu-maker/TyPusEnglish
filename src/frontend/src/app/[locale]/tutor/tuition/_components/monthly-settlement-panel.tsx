'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import {
  CalendarCheck2,
  CheckCircle2,
  Loader2,
  QrCode,
  RefreshCw,
} from 'lucide-react';
import type {
  TuitionChargeSummaryDTO,
  TuitionCurrencyCode,
} from '@/modules/tuition/contracts/tuition-contract';
import * as tuitionActions from '@/modules/tuition/actions';
import { formatTuitionMoney } from './tuition-utils';
import type { VietQrCardPrefill } from './vietqr-greeting-card';

export interface MonthlySettlementStudentPreviewDTO {
  enrollmentId: string;
  studentProfileId?: string;
  studentName: string;
  classId: string;
  className: string;
  chargeableSessionsCount?: number;
  billableSessionsCount?: number;
  excusedAbsencesCount?: number;
  excusedSessionsCount?: number;
  unitRateMinor: number | null;
  currencyCode?: TuitionCurrencyCode;
  estimatedTotalMinor: number;
  sessionDates?: string[];
  billableSessionDates?: string[];
}

type PreviewActionFn = (input: {
  month: string;
  classId?: string;
}) => Promise<{
  success: boolean;
  data?: {
    month: string;
    items: MonthlySettlementStudentPreviewDTO[];
  };
}>;

function formatCompactSessionDate(raw: string): string {
  const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    return `${match[3]}/${match[2]}`;
  }
  const d = new Date(raw);
  if (!Number.isNaN(d.getTime())) {
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    return `${day}/${month}`;
  }
  return raw;
}

function defaultDueDateForMonth(monthYm: string): string {
  const [yStr, mStr] = monthYm.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (!Number.isFinite(y) || !Number.isFinite(m) || m < 1 || m > 12) {
    return new Date().toISOString().slice(0, 10);
  }
  const lastDay = new Date(Date.UTC(y, m, 0));
  return lastDay.toISOString().slice(0, 10);
}

export interface MonthlySettlementPanelProps {
  locale: 'vi' | 'en';
  classes: Array<{ id: string; name: string }>;
  fixedClassId?: string;
  onChargesGenerated: (newCharges: TuitionChargeSummaryDTO[]) => void;
  onCreateQrCard: (prefill: VietQrCardPrefill) => void;
}

export function MonthlySettlementPanel({
  locale,
  classes,
  fixedClassId,
  onChargesGenerated,
  onCreateQrCard,
}: MonthlySettlementPanelProps) {
  const t = useTranslations('tuition.settlement');

  const [month, setMonth] = React.useState(() =>
    new Date().toISOString().slice(0, 7),
  );
  const [classId, setClassId] = React.useState(fixedClassId ?? 'ALL');
  const [items, setItems] = React.useState<MonthlySettlementStudentPreviewDTO[]>(
    [],
  );
  const [loading, setLoading] = React.useState(false);
  const [settling, setSettling] = React.useState(false);
  const [actionPending, setActionPending] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const loadPreview = React.useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    setActionPending(false);

    try {
      const previewFn = (tuitionActions as Record<string, unknown>)
        .getMonthlyTuitionSettlementPreviewAction as PreviewActionFn | undefined;

      if (typeof previewFn !== 'function') {
        setItems([]);
        setActionPending(true);
        setLoading(false);
        return;
      }

      const res = await previewFn({
        month,
        classId: classId === 'ALL' ? undefined : classId,
      });

      if (res?.success && res.data) {
        setItems(res.data.items ?? []);
      } else {
        setItems([]);
      }
    } catch {
      setItems([]);
      setActionPending(true);
    } finally {
      setLoading(false);
    }
  }, [month, classId]);

  React.useEffect(() => {
    void loadPreview();
  }, [loadPreview]);

  const handleFinalizeCharges = async () => {
    if (settling || classes.length === 0) return;

    const targetClassIds =
      classId !== 'ALL'
        ? [classId]
        : classes.length === 1
          ? [classes[0].id]
          : [];

    if (targetClassIds.length === 0) {
      setNotice(t('settleSelectClassHint'));
      return;
    }

    setSettling(true);
    setNotice(null);
    setErrorMsg(null);

    try {
      const dueDate = defaultDueDateForMonth(month);
      const res = await tuitionActions.generateCompletedLessonChargesAction({
        classId: targetClassIds[0],
        billingMonth: month,
        dueDate,
      });
      if (!res.success) {
        setErrorMsg(res.errorCode);
        return;
      }
      onChargesGenerated(res.data.charges);
      setNotice(
        t('settleSuccess', {
          count: res.data.charges.length,
          month,
        }),
      );
      void loadPreview();
    } finally {
      setSettling(false);
    }
  };

  return (
    <section className="space-y-4">
      <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-white">
              <CalendarCheck2 className="h-4 w-4 text-sky-400" aria-hidden="true" />
              <span>{t('title')}</span>
            </h2>
            <p className="mt-1 text-xs text-slate-400">{t('subtitle')}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={loading}
              onClick={() => void loadPreview()}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs font-semibold text-slate-200 hover:text-white disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{t('refreshBtn')}</span>
            </button>

            <button
              type="button"
              disabled={settling || classes.length === 0}
              onClick={handleFinalizeCharges}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-sky-500 px-4 text-xs font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
            >
              {settling ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{settling ? t('settling') : t('settleBtn')}</span>
            </button>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:max-w-xl">
          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              {t('monthLabel')}
            </label>
            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="h-9 w-full rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs text-white outline-none focus:border-sky-500"
            />
          </div>

          {!fixedClassId && (
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                {t('classFilterLabel')}
              </label>
              <select
                value={classId}
                onChange={(e) => setClassId(e.target.value)}
                className="h-9 w-full rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs text-white outline-none focus:border-sky-500"
              >
                <option value="ALL">{t('allClasses')}</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {notice && (
          <p
            role="status"
            className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200"
          >
            {notice}
          </p>
        )}

        {errorMsg && (
          <p
            role="alert"
            className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
          >
            {errorMsg}
          </p>
        )}

        {actionPending && (
          <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
            {t('actionPendingNotice')}
          </p>
        )}
      </div>

      {loading ? (
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-10 text-center text-xs text-slate-400">
          <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin text-sky-400" />
          <span>{t('loading')}</span>
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#243244] bg-[#131E2B] p-10 text-center text-xs text-slate-400">
          {t('empty')}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[#1E293B] bg-[#131E2B]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#1E293B] bg-[#0B131E] text-[11px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-3">{t('colStudent')}</th>
                <th className="px-4 py-3 text-right">{t('colChargeable')}</th>
                <th className="px-4 py-3 text-right">{t('colExcused')}</th>
                <th className="px-4 py-3 text-right">{t('colUnitRate')}</th>
                <th className="px-4 py-3 text-right">{t('colEstimated')}</th>
                <th className="px-4 py-3">{t('colDates')}</th>
                <th className="px-4 py-3 text-right">{t('colAction')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E293B]">
              {items.map((item) => {
                const chargeable =
                  item.chargeableSessionsCount ?? item.billableSessionsCount ?? 0;
                const excused =
                  item.excusedAbsencesCount ?? item.excusedSessionsCount ?? 0;
                const cur: TuitionCurrencyCode = item.currencyCode ?? 'VND';
                const unitRateMinor = item.unitRateMinor ?? 0;
                const rawDates =
                  item.sessionDates ?? item.billableSessionDates ?? [];
                const formattedDates = rawDates.map(formatCompactSessionDate);

                const rateText =
                  unitRateMinor > 0
                    ? formatTuitionMoney(unitRateMinor, cur, locale)
                    : t('noRateConfigured');
                const sessionSummary = t('sessionsCountText', {
                  count: chargeable,
                  rate: rateText,
                });

                return (
                  <tr key={item.enrollmentId} className="hover:bg-[#0B131E]/60">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-white">
                        {item.studentName}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {item.className}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-right font-bold tabular-nums text-sky-300">
                      {chargeable}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-300">
                      {excused}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-300">
                      {rateText}
                    </td>
                    <td className="px-4 py-3 text-right font-bold tabular-nums text-emerald-300">
                      {formatTuitionMoney(item.estimatedTotalMinor, cur, locale)}
                    </td>
                    <td className="px-4 py-3">
                      {formattedDates.length === 0 ? (
                        <span className="text-slate-500">--</span>
                      ) : (
                        <div className="flex max-w-xs flex-wrap gap-1">
                          {formattedDates.map((d, idx) => (
                            <span
                              key={`${idx}-${d}`}
                              className="rounded border border-[#243244] bg-[#0B131E] px-1.5 py-0.5 text-[10px] text-slate-200"
                            >
                              {d}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          onCreateQrCard({
                            key: `settlement-${item.enrollmentId}-${month}-${Date.now()}`,
                            amountVnd: item.estimatedTotalMinor,
                            memo: `Hoc phi ${month} - ${item.studentName}`,
                            studentName: item.studentName,
                            sessionSummary,
                            sessionDates: formattedDates,
                            greeting:
                              locale === 'en'
                                ? `Dear Parent, here is ${item.studentName}'s tuition breakdown for ${month} (${item.className}). Thank you for supporting your child's learning!`
                                : `Kính gửi Quý phụ huynh bảng kê học phí tháng ${month} của em ${item.studentName} (${item.className}). Cảm ơn gia đình đã luôn đồng hành cùng lớp!`,
                          })
                        }
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/25 hover:text-white"
                      >
                        <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t('createQrWithBreakdownBtn')}</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
