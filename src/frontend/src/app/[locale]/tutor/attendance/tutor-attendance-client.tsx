'use client';

import * as React from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import {
  ArrowLeft,
  Calendar,
  Download,
  Printer,
  Users,
} from 'lucide-react';
import type { TutorCalendarBundleDTO } from '@/modules/lessons/contracts/lesson-contract';
import type { TutorClassSummaryDTO } from '@/types';

interface TutorAttendanceClientProps {
  locale: 'vi' | 'en';
  bundle: TutorCalendarBundleDTO;
  classes: TutorClassSummaryDTO[];
}

export function TutorAttendanceClient({
  locale,
  bundle,
  classes,
}: TutorAttendanceClientProps) {
  const t = useTranslations('lessons');
  const tHub = useTranslations('lessons.attendanceHub');
  const tSched = useTranslations('lessons.schedule');

  const [classFilter, setClassFilter] = React.useState('ALL');

  const filteredRates = React.useMemo(() => {
    if (classFilter === 'ALL') return bundle.stats.studentAttendanceRates;
    return bundle.stats.studentAttendanceRates.filter(
      (r) => r.classId === classFilter,
    );
  }, [bundle.stats.studentAttendanceRates, classFilter]);

  const exportCsvHref =
    classFilter === 'ALL'
      ? '/api/v1/lessons/export?format=csv'
      : `/api/v1/lessons/export?format=csv&classId=${encodeURIComponent(classFilter)}`;

  const stats = bundle.stats;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-400 mb-1 print:hidden">
            <Link
              href={`/${locale}/tutor/schedule`}
              className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300"
            >
              <Calendar className="h-3.5 w-3.5" />
              <span>{tSched('pageTitle')}</span>
            </Link>
            <span>/</span>
            <Link
              href={`/${locale}/tutor/lessons`}
              className="inline-flex items-center gap-1 text-slate-300 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{t('notebook.pageTitle')}</span>
            </Link>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-white font-heading">
            {tHub('pageTitle')}
          </h1>
          <p className="mt-1 text-xs text-slate-400">{tHub('pageSubtitle')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <a
            href={exportCsvHref}
            download
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#243244] bg-[#131E2B] px-3.5 text-xs font-semibold text-slate-200 hover:border-emerald-500/40 hover:text-emerald-300"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{tHub('exportCsvBtn')}</span>
          </a>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-sky-500 px-3.5 text-xs font-bold text-slate-950 hover:bg-sky-400"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>{tHub('exportPdfBtn')}</span>
          </button>
        </div>
      </div>

      {/* Summary Metrics (05-030) */}
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4">
          <p className="text-[11px] font-semibold text-slate-400">
            {tSched('statsCompleted')}
          </p>
          <p className="mt-1 text-2xl font-bold text-white tabular-nums">
            {stats.completedLessonsCount}
          </p>
        </div>
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4">
          <p className="text-[11px] font-semibold text-slate-400">
            {tSched('statsScheduledHours')}
          </p>
          <p className="mt-1 text-2xl font-bold text-sky-300 tabular-nums">
            {t('common.hours', { hours: stats.scheduledHours })}
          </p>
        </div>
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4">
          <p className="text-[11px] font-semibold text-slate-400">
            {tSched('statsTaughtHours')}
          </p>
          <p className="mt-1 text-2xl font-bold text-emerald-300 tabular-nums">
            {t('common.hours', { hours: stats.actualTaughtHours })}
          </p>
        </div>
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4">
          <p className="text-[11px] font-semibold text-slate-400">
            {tSched('statsAttendanceRate')}
          </p>
          <p className="mt-1 text-2xl font-bold text-amber-300 tabular-nums">
            {stats.overallAttendanceRatePercent}%
          </p>
        </div>
      </div>

      {/* Class Filter */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#1E293B] bg-[#131E2B] p-3 print:hidden">
        <label
          htmlFor="attendance-class-filter"
          className="text-xs font-semibold text-slate-300"
        >
          {tHub('filterClassLabel')}
        </label>
        <select
          id="attendance-class-filter"
          value={classFilter}
          onChange={(e) => setClassFilter(e.target.value)}
          className="h-9 rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs text-white"
        >
          <option value="ALL">{tSched('filterAllClasses')}</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      {/* Student Attendance Rate Table (05-029) */}
      {filteredRates.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#243244] bg-[#131E2B] p-10 text-center space-y-2">
          <Users className="mx-auto h-7 w-7 text-slate-500" />
          <p className="text-xs text-slate-400">{tHub('emptyRates')}</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[#1E293B] bg-[#131E2B]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#1E293B] bg-[#0B131E] text-[11px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-3 font-semibold">{tHub('colStudent')}</th>
                <th className="px-4 py-3 font-semibold">{tHub('colClass')}</th>
                <th className="px-4 py-3 font-semibold text-right">
                  {tHub('colCompleted')}
                </th>
                <th className="px-4 py-3 font-semibold text-right">
                  {tHub('colPresent')}
                </th>
                <th className="px-4 py-3 font-semibold text-right">
                  {tHub('colLate')}
                </th>
                <th className="px-4 py-3 font-semibold text-right">
                  {tHub('colAbsent')}
                </th>
                <th className="px-4 py-3 font-semibold text-right">
                  {tHub('colExcused')}
                </th>
                <th className="px-4 py-3 font-semibold text-right">
                  {tHub('colRate')}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E293B]">
              {filteredRates.map((row) => (
                <tr key={row.enrollmentId} className="hover:bg-[#0B131E]/60">
                  <td className="px-4 py-3 font-semibold text-white">
                    {row.studentName}
                  </td>
                  <td className="px-4 py-3 text-slate-300">{row.className}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-slate-200">
                    {row.completedLessonsCount}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-emerald-300 font-semibold">
                    {row.presentCount}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-amber-300">
                    {row.lateCount}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-rose-300">
                    {row.absentCount}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-sky-300">
                    {row.excusedCount}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums font-bold text-white">
                    {row.attendanceRatePercent}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
