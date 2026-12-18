'use client';

import * as React from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { ArrowLeft, Printer, ShieldAlert } from 'lucide-react';
import type {
  LanguageSkillCategory,
  ReportVersionDTO,
} from '@/modules/reports/contracts/report-contract';
import { markStudentReportOpenedAction } from '@/modules/reports/actions';
import {
  SkillBreakdownBars,
  formatDateTime,
  formatShortDate,
} from '../../../../tutor/analytics/_components/analytics-charts';

export function StudentReportNotFound({ locale }: { locale: 'vi' | 'en' }) {
  const tReader = useTranslations('reports.student.reportDetail');
  return (
    <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-8 text-center">
      <ShieldAlert className="mx-auto h-10 w-10 text-amber-300" />
      <h1 className="mt-4 text-lg font-bold text-white">
        {tReader('notFoundTitle')}
      </h1>
      <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
        {tReader('notFoundDescription')}
      </p>
      <Link
        href={`/${locale}/student/progress`}
        className="mt-6 inline-flex h-10 items-center gap-2 rounded-xl border border-[#243244] bg-[#0B131E] px-4 text-xs font-semibold text-slate-200 hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>{tReader('backToProgress')}</span>
      </Link>
    </div>
  );
}

export function StudentReportReaderClient({
  locale,
  version,
}: {
  locale: 'vi' | 'en';
  version: ReportVersionDTO;
}) {
  const t = useTranslations('reports');
  const tDet = useTranslations('reports.detail');
  const tReader = useTranslations('reports.student.reportDetail');

  // Record firstOpenedAt on the client side ONLY — never mutate during RSC render.
  React.useEffect(() => {
    void markStudentReportOpenedAction(version.id).catch(() => undefined);
  }, [version.id]);

  const snap = version.snapshot;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href={`/${locale}/student/progress`}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-400 hover:text-sky-300 mb-2 print:hidden"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{tReader('backToProgress')}</span>
          </Link>
          <div className="flex items-center gap-2">
            <span className="rounded-md bg-violet-500/15 px-2.5 py-0.5 text-[11px] font-bold text-violet-300">
              {tReader('versionBadge', { version: version.versionNumber })}
            </span>
            <span className="text-xs text-slate-400">
              {formatShortDate(snap.periodStart, locale)} –{' '}
              {formatShortDate(snap.periodEnd, locale)}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            {tDet('publishedAtLabel', {
              date: formatDateTime(version.publishedAt, locale),
            })}
          </p>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#243244] bg-[#131E2B] px-3.5 text-xs font-semibold text-slate-200 hover:text-white print:hidden"
        >
          <Printer className="h-3.5 w-3.5" />
          <span>{tReader('printBtn')}</span>
        </button>
      </div>

      {/* Period Summary KPIs */}
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4">
          <p className="text-[11px] text-slate-400">{tDet('metricAttendance')}</p>
          <p className="mt-1 text-2xl font-bold text-sky-300 tabular-nums">
            {snap.attendance.attendanceRatePercent}%
          </p>
        </div>
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4">
          <p className="text-[11px] text-slate-400">{tDet('metricHomework')}</p>
          <p className="mt-1 text-2xl font-bold text-emerald-300 tabular-nums">
            {snap.homework.completionRatePercent}%
          </p>
        </div>
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4">
          <p className="text-[11px] text-slate-400">{tDet('metricAvgScore')}</p>
          <p className="mt-1 text-2xl font-bold text-white tabular-nums">
            {snap.grades.averageScorePercent !== null
              ? `${snap.grades.averageScorePercent}%`
              : t('common.noScore')}
          </p>
        </div>
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4">
          <p className="text-[11px] text-slate-400">{tDet('metricVocab')}</p>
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
              {tReader('strengthsHeading')}
            </h2>
            <p className="text-slate-200 whitespace-pre-line">
              {snap.narrative.strengths}
            </p>
          </div>
        )}

        {snap.narrative.areasForImprovement && (
          <div>
            <h2 className="font-bold text-amber-300 mb-1">
              {tReader('improvementsHeading')}
            </h2>
            <p className="text-slate-200 whitespace-pre-line">
              {snap.narrative.areasForImprovement}
            </p>
          </div>
        )}

        <div>
          <h2 className="font-bold text-sky-300 mb-1">
            {tReader('commentsHeading')}
          </h2>
          <p className="text-slate-100 whitespace-pre-line leading-relaxed">
            {snap.narrative.tutorComments}
          </p>
        </div>

        {snap.narrative.recommendedNextGoals.length > 0 && (
          <div>
            <h2 className="font-bold text-violet-300 mb-1.5">
              {tReader('nextGoalsHeading')}
            </h2>
            <ul className="list-disc pl-5 space-y-1 text-slate-200">
              {snap.narrative.recommendedNextGoals.map((goal, idx) => (
                <li key={idx}>{goal}</li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Skills & Graded Items */}
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-3">
          <h2 className="text-sm font-bold text-white">{tDet('skillHeading')}</h2>
          <SkillBreakdownBars
            items={snap.skillBreakdown}
            emptyText={t('student.skillsEmpty')}
            formatSkillLabel={(skill: LanguageSkillCategory) =>
              t(`skills.${skill}`)
            }
            formatQuestionMeta={(count) =>
              t('analytics.drilldown.skillQuestionsMeta', { questions: count })
            }
            noScoreLabel={t('common.noScore')}
          />
        </section>

        <section className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-3">
          <h2 className="text-sm font-bold text-white">
            {tReader('gradedItemsHeading', { count: snap.grades.items.length })}
          </h2>
          {snap.grades.items.length === 0 ? (
            <p className="text-xs text-slate-400">{t('student.gradesEmpty')}</p>
          ) : (
            <div className="space-y-2">
              {snap.grades.items.map((it) => (
                <div
                  key={it.assignmentId}
                  className="flex items-center justify-between rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 py-2 text-xs"
                >
                  <span className="font-semibold text-white">{it.title}</span>
                  <span className="font-bold text-emerald-300 tabular-nums">
                    {it.score}/{it.maxPoints} ({it.percentage}%)
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
