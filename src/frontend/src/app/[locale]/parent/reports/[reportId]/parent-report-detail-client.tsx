'use client';

import * as React from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import {
  ArrowLeft,
  CheckCircle2,
  Printer,
  ShieldAlert,
  X,
} from 'lucide-react';
import type {
  ParentErrorCode,
  ParentReportDetailViewDTO,
} from '@/modules/parents/contracts/parent-contract';
import type { LanguageSkillCategory } from '@/modules/reports/contracts/report-contract';
import { acknowledgeParentReportAction } from '@/modules/parents/actions';
import { SkillBreakdownBars } from '../../../tutor/analytics/_components/analytics-charts';
import {
  KNOWN_PARENT_ERRORS,
  formatParentDateTime,
  formatParentShortDate,
} from '../../_components/parent-helpers';

export function ParentReportNotFound({ locale }: { locale: 'vi' | 'en' }) {
  const tRepDet = useTranslations('parents.portal.reports.detail');
  return (
    <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-8 text-center">
      <ShieldAlert className="mx-auto h-10 w-10 text-amber-300" />
      <h1 className="mt-4 text-lg font-bold text-white">
        {useTranslations('reports.student.reportDetail')('notFoundTitle')}
      </h1>
      <Link
        href={`/${locale}/parent/reports`}
        className="mt-6 inline-flex h-10 items-center gap-2 rounded-xl border border-[#243244] bg-[#0B131E] px-4 text-xs font-semibold text-slate-200"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>{tRepDet('backToReports')}</span>
      </Link>
    </div>
  );
}

interface ParentReportDetailClientProps {
  locale: 'vi' | 'en';
  parentLinkId: string;
  initialReport: ParentReportDetailViewDTO;
}

export function ParentReportDetailClient({
  locale,
  parentLinkId,
  initialReport,
}: ParentReportDetailClientProps) {
  const t = useTranslations('parents');
  const tDet = useTranslations('parents.portal.reports.detail');
  const tRep = useTranslations('reports');

  const [report, setReport] =
    React.useState<ParentReportDetailViewDTO>(initialReport);
  const [comment, setComment] = React.useState(
    initialReport.acknowledgmentComment ?? '',
  );
  const [saving, setSaving] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const snap = report.version.snapshot;

  const handleConfirmRead = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    setNotice(null);

    const res = await acknowledgeParentReportAction(
      parentLinkId,
      report.version.id,
      comment.trim() || null,
    );
    setSaving(false);

    if (!res.success) {
      const safe: ParentErrorCode = KNOWN_PARENT_ERRORS.includes(res.errorCode)
        ? res.errorCode
        : 'INTERNAL_ERROR';
      setErrorMsg(t(`errors.${safe}`));
      return;
    }

    setReport((prev) => ({
      ...prev,
      acknowledgedAt: res.data.acknowledgedAt,
      acknowledgmentComment: comment.trim() || null,
    }));
    setNotice(tDet('confirmSuccess'));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href={`/${locale}/parent/reports?linkId=${encodeURIComponent(parentLinkId)}`}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-400 hover:text-sky-300 mb-2 print:hidden"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{tDet('backToReports')}</span>
          </Link>
          <div className="flex items-center gap-2">
            <span className="rounded bg-violet-500/15 px-2.5 py-0.5 text-[11px] font-bold text-violet-300">
              {tRep('student.reportDetail.versionBadge', {
                version: report.version.versionNumber,
              })}
            </span>
            <span className="text-xs text-slate-400">
              {formatParentShortDate(snap.periodStart, locale)} –{' '}
              {formatParentShortDate(snap.periodEnd, locale)}
            </span>
          </div>
          <h1 className="mt-2 text-2xl font-bold text-white font-heading">
            {report.studentName} — {report.className}
          </h1>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#243244] bg-[#131E2B] px-3.5 text-xs font-semibold text-slate-200 hover:text-white print:hidden"
        >
          <Printer className="h-3.5 w-3.5" />
          <span>{tDet('printBtn')}</span>
        </button>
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
          className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-300 print:hidden"
        >
          {errorMsg}
        </div>
      )}

      {/* Metrics */}
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4">
          <p className="text-[11px] text-slate-400">
            {tRep('detail.metricAttendance')}
          </p>
          <p className="mt-1 text-2xl font-bold text-sky-300 tabular-nums">
            {snap.attendance.attendanceRatePercent}%
          </p>
        </div>
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4">
          <p className="text-[11px] text-slate-400">
            {tRep('detail.metricHomework')}
          </p>
          <p className="mt-1 text-2xl font-bold text-emerald-300 tabular-nums">
            {snap.homework.completionRatePercent}%
          </p>
        </div>
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4">
          <p className="text-[11px] text-slate-400">
            {tRep('detail.metricAvgScore')}
          </p>
          <p className="mt-1 text-2xl font-bold text-white tabular-nums">
            {snap.grades.averageScorePercent !== null
              ? `${snap.grades.averageScorePercent}%`
              : tRep('common.noScore')}
          </p>
        </div>
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4">
          <p className="text-[11px] text-slate-400">
            {tRep('detail.metricVocab')}
          </p>
          <p className="mt-1 text-2xl font-bold text-violet-300 tabular-nums">
            {snap.vocabularyLearnedCount}
          </p>
        </div>
      </div>

      {/* Narrative */}
      <section className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-4 text-xs">
        {snap.narrative.strengths && (
          <div>
            <h2 className="font-bold text-emerald-300 mb-1">
              {tRep('student.reportDetail.strengthsHeading')}
            </h2>
            <p className="text-slate-200 whitespace-pre-line">
              {snap.narrative.strengths}
            </p>
          </div>
        )}
        {snap.narrative.areasForImprovement && (
          <div>
            <h2 className="font-bold text-amber-300 mb-1">
              {tRep('student.reportDetail.improvementsHeading')}
            </h2>
            <p className="text-slate-200 whitespace-pre-line">
              {snap.narrative.areasForImprovement}
            </p>
          </div>
        )}
        <div>
          <h2 className="font-bold text-sky-300 mb-1">
            {tRep('student.reportDetail.commentsHeading')}
          </h2>
          <p className="text-slate-100 whitespace-pre-line leading-relaxed">
            {snap.narrative.tutorComments}
          </p>
        </div>
        {snap.narrative.recommendedNextGoals.length > 0 && (
          <div>
            <h2 className="font-bold text-violet-300 mb-1.5">
              {tRep('student.reportDetail.nextGoalsHeading')}
            </h2>
            <ul className="list-disc pl-5 space-y-1 text-slate-200">
              {snap.narrative.recommendedNextGoals.map((goal, idx) => (
                <li key={idx}>{goal}</li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-3">
        <h2 className="text-sm font-bold text-white">
          {tRep('detail.skillHeading')}
        </h2>
        <SkillBreakdownBars
          items={snap.skillBreakdown}
          emptyText={tRep('student.skillsEmpty')}
          formatSkillLabel={(skill: LanguageSkillCategory) =>
            tRep(`skills.${skill}`)
          }
          formatQuestionMeta={(count) =>
            tRep('analytics.drilldown.skillQuestionsMeta', { questions: count })
          }
          noScoreLabel={tRep('common.noScore')}
        />
      </section>

      {/* Parent Read Confirmation (07-023) */}
      <section className="rounded-2xl border border-sky-500/30 bg-[#131E2B] p-5 space-y-3 print:hidden">
        <h2 className="text-sm font-bold text-white">{tDet('confirmHeading')}</h2>

        {report.acknowledgedAt ? (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs space-y-1 text-emerald-200">
            <p className="font-bold flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-300" />
              <span>
                {tDet('confirmedBanner', {
                  date: formatParentDateTime(report.acknowledgedAt, locale),
                })}
              </span>
            </p>
            {report.acknowledgmentComment && (
              <p className="text-slate-200 pt-1">
                {report.acknowledgmentComment}
              </p>
            )}
          </div>
        ) : (
          <form onSubmit={handleConfirmRead} className="space-y-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                {tDet('commentLabel')}
              </label>
              <textarea
                rows={2}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder={tDet('commentPlaceholder')}
                className="w-full rounded-xl border border-[#243244] bg-[#0B131E] p-2.5 text-xs text-white"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-emerald-500 px-5 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>{saving ? t('common.saving') : tDet('confirmBtn')}</span>
            </button>
          </form>
        )}
      </section>
    </div>
  );
}
