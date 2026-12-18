'use client';

import * as React from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileSpreadsheet,
  ImageDown,
  Printer,
  Search,
  Users,
} from 'lucide-react';
import type { TutorAnalyticsOverviewDTO } from '@/modules/reports/contracts/report-contract';
import { ZaloShareButton } from '@/components/shared/zalo-share-button';
import { ScoreTrendSvgChart } from './_components/analytics-charts';
import { ProgressReportCardGenerator } from './_components/progress-report-card-generator';

interface TutorAnalyticsClientProps {
  locale: 'vi' | 'en';
  overview: TutorAnalyticsOverviewDTO;
}

export function TutorAnalyticsClient({
  locale,
  overview,
}: TutorAnalyticsClientProps) {
  const t = useTranslations('reports');
  const tAna = useTranslations('reports.analytics');
  const tZalo = useTranslations('zalo');

  const [classFilter, setClassFilter] = React.useState('ALL');
  const [search, setSearch] = React.useState('');
  const [showReportCardStudio, setShowReportCardStudio] = React.useState(false);
  const [cardEnrollmentId, setCardEnrollmentId] = React.useState<string | null>(
    () => overview.students[0]?.enrollmentId ?? null,
  );

  const filteredClasses = React.useMemo(() => {
    if (classFilter === 'ALL') return overview.classes;
    return overview.classes.filter((c) => c.classId === classFilter);
  }, [overview.classes, classFilter]);

  const filteredStudents = React.useMemo(() => {
    return overview.students.filter((s) => {
      if (classFilter !== 'ALL' && s.classId !== classFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        if (
          !s.studentName.toLowerCase().includes(q) &&
          !s.className.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [overview.students, classFilter, search]);

  const filteredAlerts = React.useMemo(() => {
    if (classFilter === 'ALL') return overview.atRiskAlerts;
    return overview.atRiskAlerts.filter((a) => a.classId === classFilter);
  }, [overview.atRiskAlerts, classFilter]);

  const exportCsvHref =
    classFilter === 'ALL'
      ? '/api/v1/reports/export?scope=analytics'
      : `/api/v1/reports/export?scope=analytics&classId=${encodeURIComponent(classFilter)}`;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white font-heading">
            {tAna('pageTitle')}
          </h1>
          <p className="mt-1 text-xs text-slate-400 max-w-2xl">
            {tAna('pageSubtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <button
            type="button"
            onClick={() => setShowReportCardStudio((prev) => !prev)}
            aria-expanded={showReportCardStudio}
            className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold transition ${
              showReportCardStudio
                ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200 shadow-lg shadow-emerald-500/10'
                : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
            }`}
          >
            <ImageDown className="h-4 w-4" />
            <span>
              {locale === 'en' ? 'Zalo Report Card' : 'Thiệp Báo Cáo Gửi Zalo'}
            </span>
          </button>
          <Link
            href={`/${locale}/tutor/reports`}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#0EA5E9] to-[#0284C7] px-4 text-xs font-bold text-white shadow-lg shadow-[#0EA5E9]/20 hover:opacity-95"
          >
            <FileSpreadsheet className="h-4 w-4" />
            <span>{tAna('openReportsHubBtn')}</span>
          </Link>
          <a
            href={exportCsvHref}
            download
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#243244] bg-[#131E2B] px-3.5 text-xs font-semibold text-slate-200 hover:border-emerald-500/40 hover:text-emerald-300"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{tAna('exportCsvBtn')}</span>
          </a>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#243244] bg-[#131E2B] px-3.5 text-xs font-semibold text-slate-200 hover:border-sky-500/40 hover:text-sky-300"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>{tAna('exportPdfBtn')}</span>
          </button>
        </div>
      </div>

      {/* Top KPI Cards (06-001, 06-002, 06-006, 06-007) */}
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-5">
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4">
          <p className="text-[11px] font-semibold text-slate-400 flex items-center gap-1.5">
            <Users className="h-3.5 w-3.5 text-sky-400" />
            <span>{tAna('kpiActiveClassesStudents')}</span>
          </p>
          <p className="mt-1.5 text-xl font-bold text-white tabular-nums">
            {tAna('kpiActiveSub', {
              classes: overview.totalActiveClasses,
              students: overview.totalActiveStudents,
            })}
          </p>
        </div>

        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4">
          <p className="text-[11px] font-semibold text-slate-400 flex items-center gap-1.5">
            <ClipboardCheck className="h-3.5 w-3.5 text-amber-400" />
            <span>{tAna('kpiAssignedPending')}</span>
          </p>
          <p className="mt-1.5 text-xl font-bold text-amber-300 tabular-nums">
            {tAna('kpiAssignedSub', {
              assigned: overview.totalAssignedHomework,
              pending: overview.totalPendingGrading,
            })}
          </p>
        </div>

        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4">
          <p className="text-[11px] font-semibold text-slate-400">
            {tAna('kpiHomeworkRate')}
          </p>
          <p className="mt-1.5 text-2xl font-bold text-emerald-300 tabular-nums">
            {overview.overallHomeworkCompletionPercent}%
          </p>
        </div>

        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4">
          <p className="text-[11px] font-semibold text-slate-400">
            {tAna('kpiAttendanceRate')}
          </p>
          <p className="mt-1.5 text-2xl font-bold text-sky-300 tabular-nums">
            {overview.overallAttendanceRatePercent}%
          </p>
        </div>

        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4 col-span-2 lg:col-span-1">
          <p className="text-[11px] font-semibold text-slate-400 flex items-center gap-1.5">
            <Award className="h-3.5 w-3.5 text-violet-400" />
            <span>{tAna('kpiAverageScore')}</span>
          </p>
          <p className="mt-1.5 text-2xl font-bold text-white tabular-nums">
            {overview.overallAverageScorePercent !== null
              ? `${overview.overallAverageScorePercent}%`
              : t('common.noScore')}
          </p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#1E293B] bg-[#131E2B] p-3 print:hidden">
        <label
          htmlFor="analytics-class-filter"
          className="text-xs font-semibold text-slate-300"
        >
          {tAna('filterClassLabel')}
        </label>
        <select
          id="analytics-class-filter"
          value={classFilter}
          onChange={(e) => setClassFilter(e.target.value)}
          className="h-9 rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs text-white"
        >
          <option value="ALL">{tAna('allClasses')}</option>
          {overview.classes.map((c) => (
            <option key={c.classId} value={c.classId}>
              {c.className}
            </option>
          ))}
        </select>

        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tAna('searchStudentPlaceholder')}
            className="h-9 w-full rounded-xl border border-[#243244] bg-[#0B131E] pl-9 pr-3 text-xs text-white placeholder:text-slate-500"
          />
        </div>
      </div>

      {showReportCardStudio && (
        <ProgressReportCardGenerator
          locale={locale}
          students={filteredStudents.length > 0 ? filteredStudents : overview.students}
          selectedEnrollmentId={cardEnrollmentId}
          onSelectEnrollmentId={setCardEnrollmentId}
        />
      )}

      {/* Score Trend Over Time & At-Risk Students Panel (06-005 & 06-008) */}
      <div className="grid gap-5 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <ScoreTrendSvgChart
            points={overview.scoreTrend}
            title={tAna('scoreTrendTitle')}
            subtitle={tAna('scoreTrendSubtitle', {
              count: overview.scoreTrend.length,
            })}
            emptyText={tAna('scoreTrendEmpty')}
            locale={locale}
          />
        </div>

        <section className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-white flex items-center gap-1.5">
                <AlertTriangle className="h-4 w-4 text-rose-400" />
                <span>{tAna('atRiskTitle')}</span>
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {tAna('atRiskSubtitle', { count: filteredAlerts.length })}
              </p>
            </div>
          </div>

          {filteredAlerts.length === 0 ? (
            <div className="rounded-xl border border-dashed border-emerald-500/30 bg-[#0B131E] p-6 text-center space-y-1.5">
              <CheckCircle2 className="mx-auto h-5 w-5 text-emerald-400" />
              <p className="text-xs text-slate-300">{tAna('atRiskEmpty')}</p>
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[300px] overflow-y-auto pr-1">
              {filteredAlerts.map((alert) => (
                <div
                  key={alert.enrollmentId}
                  className="rounded-xl border border-rose-500/30 bg-rose-500/5 p-3 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-white">
                        {alert.studentName}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {alert.className}
                      </p>
                    </div>
                    <Link
                      href={`/${locale}/tutor/analytics/students/${alert.studentProfileId}?classId=${alert.classId}`}
                      className="inline-flex items-center gap-1 rounded-lg bg-rose-500/15 px-2.5 py-1 text-[10px] font-bold text-rose-200 hover:bg-rose-500/25"
                    >
                      <span>{tAna('viewStudentBtn')}</span>
                      <ArrowRight className="h-3 w-3" />
                    </Link>
                  </div>

                  <p className="text-[11px] text-slate-300">
                    {tAna('atRiskMissedMeta', {
                      missed: alert.missedAssignmentsCount,
                      hwRate: alert.homeworkCompletionRatePercent,
                      absences: alert.unexcusedAbsencesCount,
                      attRate: alert.attendanceRatePercent,
                    })}
                  </p>

                  <div className="flex flex-wrap gap-1.5">
                    {alert.riskReasons.map((reason) => (
                      <span
                        key={reason}
                        className="rounded-full bg-rose-500/15 border border-rose-500/30 px-2 py-0.5 text-[10px] font-semibold text-rose-300"
                      >
                        {t(`riskReasons.${reason}`)}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Per-Class Summary Table (06-004) */}
      <section className="rounded-2xl border border-[#1E293B] bg-[#131E2B] overflow-hidden">
        <div className="border-b border-[#1E293B] px-5 py-3.5">
          <h2 className="text-sm font-bold text-white">
            {tAna('classesTableTitle')}
          </h2>
        </div>

        {filteredClasses.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            {tAna('emptyClasses')}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#0B131E] text-[11px] uppercase tracking-wider text-slate-400 border-b border-[#1E293B]">
                <tr>
                  <th className="px-4 py-3">{tAna('colClass')}</th>
                  <th className="px-4 py-3 text-right">{tAna('colStudents')}</th>
                  <th className="px-4 py-3 text-right">{tAna('colPending')}</th>
                  <th className="px-4 py-3 text-right">{tAna('colHwRate')}</th>
                  <th className="px-4 py-3 text-right">{tAna('colAttRate')}</th>
                  <th className="px-4 py-3 text-right">{tAna('colAvgScore')}</th>
                  <th className="px-4 py-3 text-right">{tAna('colAtRisk')}</th>
                  <th className="px-4 py-3 text-right print:hidden">
                    {tAna('colActions')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E293B]">
                {filteredClasses.map((cls) => (
                  <tr key={cls.classId} className="hover:bg-[#0B131E]/60">
                    <td className="px-4 py-3 font-semibold text-white">
                      {cls.className}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-200">
                      {cls.activeStudentsCount}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-amber-300 font-semibold">
                      {cls.pendingGradingCount}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-emerald-300">
                      {cls.homeworkCompletionRatePercent}%
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-sky-300">
                      {cls.attendanceRatePercent}%
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums font-bold text-white">
                      {cls.averagePublishedScorePercent !== null
                        ? `${cls.averagePublishedScorePercent}%`
                        : t('common.noScore')}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {cls.atRiskStudentsCount > 0 ? (
                        <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-[11px] font-bold text-rose-300">
                          {cls.atRiskStudentsCount}
                        </span>
                      ) : (
                        <span className="text-slate-500">0</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right print:hidden">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <ZaloShareButton
                          compact
                          label={tZalo('sendReport')}
                          copiedLabel={tZalo('copiedHint')}
                          message={
                            locale === 'en'
                              ? `[TyPusEnglish] Class Report: ${cls.className}\nHomework: ${cls.homeworkCompletionRatePercent}% | Attendance: ${cls.attendanceRatePercent}%\nView: ${typeof window !== 'undefined' ? window.location.origin : ''}/${locale}/tutor/classes/${cls.classId}/reports`
                              : `[TyPusEnglish] Báo cáo lớp ${cls.className}\nChuyên cần: ${cls.attendanceRatePercent}% | Bài tập: ${cls.homeworkCompletionRatePercent}%\nXem tại: ${typeof window !== 'undefined' ? window.location.origin : ''}/${locale}/tutor/classes/${cls.classId}/reports`
                          }
                        />
                        <Link
                          href={`/${locale}/tutor/classes/${cls.classId}/reports`}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#243244] bg-[#0B131E] px-2.5 py-1 text-[11px] font-semibold text-sky-300 hover:border-sky-500/40"
                        >
                          <span>{tAna('openClassReports')}</span>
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

      {/* Per-Student Breakdown Table (06-003) */}
      <section className="rounded-2xl border border-[#1E293B] bg-[#131E2B] overflow-hidden">
        <div className="border-b border-[#1E293B] px-5 py-3.5">
          <h2 className="text-sm font-bold text-white">
            {tAna('studentsTableTitle')}
          </h2>
        </div>

        {filteredStudents.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            {tAna('emptyStudents')}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#0B131E] text-[11px] uppercase tracking-wider text-slate-400 border-b border-[#1E293B]">
                <tr>
                  <th className="px-4 py-3">{tAna('colStudent')}</th>
                  <th className="px-4 py-3">{tAna('colClass')}</th>
                  <th className="px-4 py-3 text-right">{tAna('colMissing')}</th>
                  <th className="px-4 py-3 text-right">{tAna('colHwRate')}</th>
                  <th className="px-4 py-3 text-right">{tAna('colAttRate')}</th>
                  <th className="px-4 py-3 text-right">{tAna('colAvgScore')}</th>
                  <th className="px-4 py-3 text-right">{tAna('colVocab')}</th>
                  <th className="px-4 py-3 text-right print:hidden">
                    {tAna('colActions')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E293B]">
                {filteredStudents.map((stu) => (
                  <tr key={stu.enrollmentId} className="hover:bg-[#0B131E]/60">
                    <td className="px-4 py-3 font-semibold text-white">
                      <div className="flex items-center gap-2">
                        <span>{stu.studentName}</span>
                        {stu.isAtRisk && (
                          <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-bold text-rose-300">
                            !
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-300">{stu.className}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-amber-300">
                      {stu.missingHomeworkCount} / {stu.submittedLateCount}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-emerald-300">
                      {stu.homeworkCompletionRatePercent}%
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-sky-300">
                      {stu.attendanceRatePercent}%
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums font-bold text-white">
                      {stu.averagePublishedScorePercent !== null
                        ? `${stu.averagePublishedScorePercent}%`
                        : t('common.noScore')}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-violet-300">
                      {stu.vocabularyLearnedCount}
                    </td>
                    <td className="px-4 py-3 text-right print:hidden">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <ZaloShareButton
                          compact
                          label={tZalo('sendReport')}
                          copiedLabel={tZalo('copiedHint')}
                          message={
                            locale === 'en'
                              ? `[TyPusEnglish] Progress Report: ${stu.studentName} (${stu.className})\nAttendance: ${stu.attendanceRatePercent}% | Homework: ${stu.homeworkCompletionRatePercent}%\nView: ${typeof window !== 'undefined' ? window.location.origin : ''}/${locale}/student/classes/${stu.classId}`
                              : `[TyPusEnglish] Báo cáo học tập em ${stu.studentName} (lớp ${stu.className})\nChuyên cần: ${stu.attendanceRatePercent}% | Bài tập: ${stu.homeworkCompletionRatePercent}%\nXem tại: ${typeof window !== 'undefined' ? window.location.origin : ''}/${locale}/student/classes/${stu.classId}`
                          }
                        />
                        <Link
                          href={`/${locale}/tutor/analytics/students/${stu.studentProfileId}?classId=${stu.classId}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#243244] bg-[#0B131E] px-2.5 py-1 text-[11px] font-semibold text-sky-300 hover:border-sky-500/40"
                        >
                          <span>{tAna('viewStudentBtn')}</span>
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
    </div>
  );
}
