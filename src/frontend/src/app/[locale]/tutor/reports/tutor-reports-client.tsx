'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  FileText,
  Loader2,
  Plus,
  Sparkles,
  X,
} from 'lucide-react';
import {
  REPORT_PERIOD_TYPES,
  REPORT_STATUSES,
  type ReportErrorCode,
  type ReportPeriodType,
  type ReportSummaryDTO,
  type StudentAnalyticsRowDTO,
} from '@/modules/reports/contracts/report-contract';
import * as reportActions from '@/modules/reports/actions';
import { KNOWN_REPORT_ERRORS, formatShortDate } from '../analytics/_components/analytics-charts';
import {
  ZaloReportCard,
  type ZaloReportCardData,
} from './_components/zalo-report-card';

type GenerateZaloDraftFn = (input: {
  enrollmentId: string;
  periodType: ReportPeriodType;
  periodStart: string;
  periodEnd: string;
  locale: 'vi' | 'en';
}) => Promise<{
  success: boolean;
  data?: Partial<ZaloReportCardData>;
}>;

function buildFallbackZaloDraft(
  student: StudentAnalyticsRowDTO,
  periodType: ReportPeriodType,
  periodLabel: string,
  locale: 'vi' | 'en',
): ZaloReportCardData {
  const scoreText =
    student.averagePublishedScorePercent !== null
      ? `${student.averagePublishedScorePercent}%`
      : locale === 'en'
        ? 'N/A'
        : 'Chưa có';
  const isWeekly = periodType === 'WEEKLY';

  const tutorComments =
    locale === 'en'
      ? `In this ${isWeekly ? 'week' : 'month'}, ${student.studentName} achieved ${student.attendanceRatePercent}% attendance and ${student.homeworkCompletionRatePercent}% homework completion (average score: ${scoreText}). Keep up the steady effort!`
      : `Trong ${isWeekly ? 'tuần' : 'tháng'} vừa qua, em ${student.studentName} đạt chuyên cần ${student.attendanceRatePercent}% và hoàn thành ${student.homeworkCompletionRatePercent}% bài tập về nhà (điểm TB: ${scoreText}). Gia sư ghi nhận tinh thần cố gắng của em!`;

  const strengths =
    student.attendanceRatePercent >= 90 && student.homeworkCompletionRatePercent >= 80
      ? locale === 'en'
        ? 'Punctual attendance and consistent homework completion.'
        : 'Đi học chuyên cần và hoàn thành bài tập đầy đủ, đúng hạn.'
      : locale === 'en'
        ? `Actively learned ${student.vocabularyLearnedCount} vocabulary items.`
        : `Đã tích luỹ ${student.vocabularyLearnedCount} từ vựng mới trong lớp.`;

  const nextGoals =
    student.missingHomeworkCount > 0
      ? [
          locale === 'en'
            ? 'Complete all assigned homework before class.'
            : 'Hoàn thành đầy đủ bài tập về nhà trước mỗi buổi học.',
        ]
      : [
          locale === 'en'
            ? 'Maintain strong momentum and practice speaking daily.'
            : 'Duy trì phong độ tốt và luyện phản xạ giao tiếp hàng ngày.',
        ];

  return {
    studentName: student.studentName,
    className: student.className,
    periodLabel,
    attendanceRatePercent: student.attendanceRatePercent,
    averageScorePercent: student.averagePublishedScorePercent,
    homeworkCompletionRatePercent: student.homeworkCompletionRatePercent,
    tutorComments,
    strengths,
    nextGoals,
  };
}

interface TutorReportsClientProps {
  locale: 'vi' | 'en';
  initialReports: ReportSummaryDTO[];
  enrollments: StudentAnalyticsRowDTO[];
  fixedClassId?: string;
  fixedClassName?: string;
}

const STATUS_STYLE_MAP: Record<string, string> = {
  DRAFT: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  PUBLISHED: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  ARCHIVED: 'bg-slate-700/40 text-slate-300 border-slate-600/40',
};

function defaultDateRange(): { start: string; end: string } {
  const end = new Date();
  const start = new Date(end.getTime() - 6 * 86_400_000);
  return {
    start: start.toISOString().slice(0, 10),
    end: end.toISOString().slice(0, 10),
  };
}

export function TutorReportsClient({
  locale,
  initialReports,
  enrollments,
  fixedClassId,
  fixedClassName,
}: TutorReportsClientProps) {
  const router = useRouter();
  const t = useTranslations('reports');
  const tHub = useTranslations('reports.hub');
  const tModal = useTranslations('reports.hub.createModal');
  const tZaloCard = useTranslations('reports.zaloCard');

  const [reports, setReports] = React.useState<ReportSummaryDTO[]>(initialReports);
  const [classFilter, setClassFilter] = React.useState(fixedClassId ?? 'ALL');
  const [periodFilter, setPeriodFilter] = React.useState('ALL');
  const [statusFilter, setStatusFilter] = React.useState('ALL');

  const [createOpen, setCreateOpen] = React.useState(false);
  const initialRange = React.useMemo(() => defaultDateRange(), []);
  const [enrollmentId, setEnrollmentId] = React.useState(
    enrollments[0]?.enrollmentId ?? '',
  );
  const [periodType, setPeriodType] =
    React.useState<ReportPeriodType>('WEEKLY');
  const [periodStart, setPeriodStart] = React.useState(initialRange.start);
  const [periodEnd, setPeriodEnd] = React.useState(initialRange.end);
  const [strengths, setStrengths] = React.useState('');
  const [areasForImprovement, setAreasForImprovement] = React.useState('');
  const [tutorComments, setTutorComments] = React.useState('');
  const [nextGoalsText, setNextGoalsText] = React.useState('');
  const [publishNow, setPublishNow] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  // AI Zalo Report Card Modal state
  const [zaloModalOpen, setZaloModalOpen] = React.useState(false);
  const [zaloEnrollmentId, setZaloEnrollmentId] = React.useState(
    enrollments[0]?.enrollmentId ?? '',
  );
  const [zaloPeriodType, setZaloPeriodType] =
    React.useState<ReportPeriodType>('WEEKLY');
  const [zaloGenerating, setZaloGenerating] = React.useState(false);
  const [zaloNotice, setZaloNotice] = React.useState<string | null>(null);
  const [zaloDraft, setZaloDraft] = React.useState<ZaloReportCardData | null>(() => {
    const first = enrollments[0];
    if (!first) return null;
    return buildFallbackZaloDraft(
      first,
      'WEEKLY',
      locale === 'en' ? 'Weekly Report' : 'Báo cáo tuần',
      locale,
    );
  });

  const handleGenerateAiZaloDraft = async (
    targetEnrollmentId = zaloEnrollmentId,
    targetPeriodType = zaloPeriodType,
  ) => {
    const student =
      enrollments.find((e) => e.enrollmentId === targetEnrollmentId) ?? enrollments[0];
    if (!student) return;

    setZaloGenerating(true);
    setZaloNotice(null);

    const end = new Date();
    const days = targetPeriodType === 'MONTHLY' ? 29 : 6;
    const start = new Date(end.getTime() - days * 86_400_000);
    const periodLabel = `${t(`periodTypes.${targetPeriodType}`)} (${formatShortDate(start.toISOString(), locale)} – ${formatShortDate(end.toISOString(), locale)})`;

    try {
      const fn = (reportActions as Record<string, unknown>)
        .generateZaloReportDraftAction as GenerateZaloDraftFn | undefined;
      if (typeof fn === 'function') {
        const res = await fn({
          enrollmentId: student.enrollmentId,
          periodType: targetPeriodType,
          periodStart: start.toISOString(),
          periodEnd: end.toISOString(),
          locale,
        });
        if (res?.success && res.data) {
          const fallback = buildFallbackZaloDraft(
            student,
            targetPeriodType,
            periodLabel,
            locale,
          );
          setZaloDraft({
            ...fallback,
            ...res.data,
            studentName: res.data.studentName ?? fallback.studentName,
            className: res.data.className ?? fallback.className,
            periodLabel: res.data.periodLabel ?? periodLabel,
            tutorComments: res.data.tutorComments ?? fallback.tutorComments,
          });
          setZaloGenerating(false);
          return;
        }
      }
    } catch {
      // Fall back gracefully below
    }

    setZaloDraft(
      buildFallbackZaloDraft(student, targetPeriodType, periodLabel, locale),
    );
    setZaloNotice(tZaloCard('aiFallbackNotice'));
    setZaloGenerating(false);
  };

  const classOptions = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const r of reports) map.set(r.classId, r.className);
    for (const e of enrollments) map.set(e.classId, e.className);
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [reports, enrollments]);

  const filteredReports = React.useMemo(() => {
    return reports.filter((r) => {
      if (classFilter !== 'ALL' && r.classId !== classFilter) return false;
      if (periodFilter !== 'ALL' && r.periodType !== periodFilter) return false;
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      return true;
    });
  }, [reports, classFilter, periodFilter, statusFilter]);

  const exportCsvHref =
    classFilter === 'ALL'
      ? '/api/v1/reports/export?scope=reports'
      : `/api/v1/reports/export?scope=reports&classId=${encodeURIComponent(classFilter)}`;

  const handleCreateReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!enrollmentId) return;
    setSaving(true);
    setErrorMsg(null);

    const goals = nextGoalsText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

    const res = await reportActions.createPeriodicReportAction({
      enrollmentId,
      periodType,
      periodStart: new Date(`${periodStart}T00:00:00`).toISOString(),
      periodEnd: new Date(`${periodEnd}T23:59:59`).toISOString(),
      strengths: strengths.trim() || null,
      areasForImprovement: areasForImprovement.trim() || null,
      tutorComments: tutorComments.trim(),
      recommendedNextGoals: goals,
      publishNow,
    });
    setSaving(false);

    if (!res.success) {
      const code: ReportErrorCode = KNOWN_REPORT_ERRORS.includes(res.errorCode)
        ? res.errorCode
        : 'INTERNAL_ERROR';
      setErrorMsg(t(`errors.${code}`));
      return;
    }

    setReports((prev) => [res.data, ...prev]);
    setCreateOpen(false);
    router.push(`/${locale}/tutor/reports/${res.data.id}`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-3 mb-1">
            {fixedClassId ? (
              <Link
                href={`/${locale}/tutor/classes/${fixedClassId}`}
                className="inline-flex items-center gap-1 text-xs font-semibold text-sky-400 hover:text-sky-300"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>{fixedClassName ?? tHub('backToClass')}</span>
              </Link>
            ) : (
              <Link
                href={`/${locale}/tutor/analytics`}
                className="inline-flex items-center gap-1 text-xs font-semibold text-sky-400 hover:text-sky-300"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>{tHub('backToAnalytics')}</span>
              </Link>
            )}
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-white font-heading">
            {fixedClassName ? `${fixedClassName} — ${tHub('pageTitle')}` : tHub('pageTitle')}
          </h1>
          <p className="mt-1 text-xs text-slate-400 max-w-2xl">
            {fixedClassId ? tHub('classPageSubtitle') : tHub('pageSubtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
            disabled={enrollments.length === 0}
            onClick={() => {
              const targetId = zaloEnrollmentId || enrollments[0]?.enrollmentId || '';
              if (targetId && targetId !== zaloEnrollmentId) {
                setZaloEnrollmentId(targetId);
              }
              setZaloModalOpen(true);
              if (targetId) {
                void handleGenerateAiZaloDraft(targetId, zaloPeriodType);
              }
            }}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#0068FF]/40 bg-[#0068FF]/15 px-3.5 text-xs font-bold text-sky-300 hover:bg-[#0068FF]/25 hover:text-white disabled:opacity-50"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{tZaloCard('openModalBtn')}</span>
          </button>
          <button
            type="button"
            disabled={enrollments.length === 0}
            onClick={() => {
              setErrorMsg(null);
              setCreateOpen(true);
            }}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#0EA5E9] to-[#0284C7] px-4 text-xs font-bold text-white shadow-lg shadow-[#0EA5E9]/20 hover:opacity-95 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            <span>{tHub('createReportBtn')}</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#1E293B] bg-[#131E2B] p-3">
        {!fixedClassId && (
          <select
            aria-label={tHub('filterClass')}
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="h-9 rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs text-white"
          >
            <option value="ALL">{tHub('filterAllClasses')}</option>
            {classOptions.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        )}

        <select
          aria-label={tHub('filterPeriod')}
          value={periodFilter}
          onChange={(e) => setPeriodFilter(e.target.value)}
          className="h-9 rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs text-white"
        >
          <option value="ALL">{tHub('filterAllPeriods')}</option>
          {REPORT_PERIOD_TYPES.map((p) => (
            <option key={p} value={p}>
              {t(`periodTypes.${p}`)}
            </option>
          ))}
        </select>

        <select
          aria-label={tHub('filterStatus')}
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-9 rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs text-white"
        >
          <option value="ALL">{tHub('filterAllStatuses')}</option>
          {REPORT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {t(`statuses.${s}`)}
            </option>
          ))}
        </select>
      </div>

      {/* Report List */}
      {filteredReports.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#243244] bg-[#131E2B] p-12 text-center space-y-2">
          <FileText className="mx-auto h-8 w-8 text-slate-500" />
          <p className="text-sm font-bold text-white">{tHub('emptyTitle')}</p>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            {tHub('emptyDescription')}
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filteredReports.map((rep) => (
            <article
              key={rep.id}
              className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-3 flex flex-col justify-between"
            >
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-md bg-sky-500/15 px-2 py-0.5 text-[10px] font-bold text-sky-300">
                      {t(`periodTypes.${rep.periodType}`)}
                    </span>
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${STATUS_STYLE_MAP[rep.status] ?? 'bg-slate-800 text-slate-300'}`}
                    >
                      {t(`statuses.${rep.status}`)}
                    </span>
                    {rep.currentVersionNumber > 0 && (
                      <span className="rounded-md bg-violet-500/15 px-2 py-0.5 text-[10px] font-bold text-violet-300">
                        {tHub('versionBadge', {
                          version: rep.currentVersionNumber,
                        })}
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-slate-400">
                    {formatShortDate(rep.periodStart, locale)} –{' '}
                    {formatShortDate(rep.periodEnd, locale)}
                  </span>
                </div>

                <div>
                  <h2 className="text-sm font-bold text-white">
                    {rep.studentName}
                  </h2>
                  <p className="text-[11px] text-slate-400">{rep.className}</p>
                </div>

                <div className="grid grid-cols-3 gap-2 rounded-xl border border-[#1E293B] bg-[#0B131E] p-2.5 text-center">
                  <div>
                    <p className="text-[10px] text-slate-400">
                      {t('detail.metricAttendance')}
                    </p>
                    <p className="text-xs font-bold text-sky-300 tabular-nums">
                      {rep.attendanceRatePercent}%
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-400">
                      {t('detail.metricHomework')}
                    </p>
                    <p className="text-xs font-bold text-emerald-300 tabular-nums">
                      {rep.homeworkCompletionRatePercent}%
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-400">
                      {t('detail.metricAvgScore')}
                    </p>
                    <p className="text-xs font-bold text-white tabular-nums">
                      {rep.averageScorePercent !== null
                        ? `${rep.averageScorePercent}%`
                        : t('common.noScore')}
                    </p>
                  </div>
                </div>

                {rep.tutorCommentsPreview && (
                  <p className="text-xs text-slate-300 line-clamp-2">
                    {rep.tutorCommentsPreview}
                  </p>
                )}
              </div>

              <div className="pt-2 border-t border-[#1E293B] flex items-center justify-between">
                <span className="text-[10px] text-slate-400 flex items-center gap-1">
                  {rep.hasStudentAccount && (
                    <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                  )}
                </span>
                <Link
                  href={`/${locale}/tutor/reports/${rep.id}`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B131E] border border-[#243244] px-3 py-1.5 text-xs font-semibold text-sky-300 hover:border-sky-500/40"
                >
                  <span>{tHub('openReportBtn')}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Create Periodic Report Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-xl rounded-2xl border border-[#1E293B] bg-[#0B131E] p-6 space-y-4 shadow-2xl max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-[#1E293B] pb-3">
              <h2 className="text-sm font-bold text-white">
                {tModal('title')}
              </h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label={t('common.close')}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300"
              >
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleCreateReport} className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  {tModal('enrollmentLabel')}
                </label>
                <select
                  required
                  value={enrollmentId}
                  onChange={(e) => setEnrollmentId(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[#243244] bg-[#131E2B] px-3 text-xs text-white"
                >
                  {enrollments.map((enr) => (
                    <option key={enr.enrollmentId} value={enr.enrollmentId}>
                      {enr.studentName} — {enr.className}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    {tModal('periodTypeLabel')}
                  </label>
                  <select
                    value={periodType}
                    onChange={(e) =>
                      setPeriodType(e.target.value as ReportPeriodType)
                    }
                    className="h-10 w-full rounded-xl border border-[#243244] bg-[#131E2B] px-3 text-xs text-white"
                  >
                    {REPORT_PERIOD_TYPES.map((p) => (
                      <option key={p} value={p}>
                        {t(`periodTypes.${p}`)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    {tModal('periodStartLabel')}
                  </label>
                  <input
                    type="date"
                    required
                    value={periodStart}
                    onChange={(e) => setPeriodStart(e.target.value)}
                    className="h-10 w-full rounded-xl border border-[#243244] bg-[#131E2B] px-3 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    {tModal('periodEndLabel')}
                  </label>
                  <input
                    type="date"
                    required
                    value={periodEnd}
                    onChange={(e) => setPeriodEnd(e.target.value)}
                    className="h-10 w-full rounded-xl border border-[#243244] bg-[#131E2B] px-3 text-xs text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  {tModal('strengthsLabel')}
                </label>
                <textarea
                  rows={2}
                  value={strengths}
                  onChange={(e) => setStrengths(e.target.value)}
                  className="w-full rounded-xl border border-[#243244] bg-[#131E2B] p-2.5 text-xs text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  {tModal('improvementsLabel')}
                </label>
                <textarea
                  rows={2}
                  value={areasForImprovement}
                  onChange={(e) => setAreasForImprovement(e.target.value)}
                  className="w-full rounded-xl border border-[#243244] bg-[#131E2B] p-2.5 text-xs text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  {tModal('commentsLabel')}
                </label>
                <textarea
                  rows={3}
                  required
                  value={tutorComments}
                  onChange={(e) => setTutorComments(e.target.value)}
                  placeholder={tModal('commentsPlaceholder')}
                  className="w-full rounded-xl border border-[#243244] bg-[#131E2B] p-2.5 text-xs text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  {tModal('nextGoalsLabel')}
                </label>
                <textarea
                  rows={2}
                  value={nextGoalsText}
                  onChange={(e) => setNextGoalsText(e.target.value)}
                  className="w-full rounded-xl border border-[#243244] bg-[#131E2B] p-2.5 text-xs text-white"
                />
              </div>

              <label className="flex items-start gap-2 rounded-xl border border-[#1E293B] bg-[#131E2B] p-3 text-xs text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={publishNow}
                  onChange={(e) => setPublishNow(e.target.checked)}
                  className="mt-0.5 rounded border-slate-600"
                />
                <span>{tModal('publishNowLabel')}</span>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="h-9 rounded-xl border border-[#243244] bg-[#131E2B] px-4 text-xs font-semibold text-slate-300 hover:text-white"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-9 rounded-xl bg-sky-500 px-4 text-xs font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
                >
                  {saving ? t('common.saving') : tModal('submitBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* AI Zalo Report Card Modal */}
      {zaloModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            className="max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-2xl border border-[#1E293B] bg-[#131E2B] p-6 space-y-5 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#1E293B] pb-3">
              <div>
                <h2 className="flex items-center gap-2 text-base font-bold text-white">
                  <Sparkles className="h-4 w-4 text-sky-400" />
                  <span>{tZaloCard('modalTitle')}</span>
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  {tZaloCard('modalSubtitle')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setZaloModalOpen(false)}
                aria-label={t('common.close')}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-[#1E293B] bg-[#0B131E] p-3.5">
              <div className="min-w-[220px] flex-1">
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  {tZaloCard('studentLabel')}
                </label>
                <select
                  value={zaloEnrollmentId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setZaloEnrollmentId(nextId);
                    void handleGenerateAiZaloDraft(nextId, zaloPeriodType);
                  }}
                  className="h-9 w-full rounded-xl border border-[#243244] bg-[#131E2B] px-3 text-xs text-white"
                >
                  {enrollments.map((enr) => (
                    <option key={enr.enrollmentId} value={enr.enrollmentId}>
                      {enr.studentName} — {enr.className}
                    </option>
                  ))}
                </select>
              </div>

              <div className="w-44">
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  {tZaloCard('periodLabel')}
                </label>
                <select
                  value={zaloPeriodType}
                  onChange={(e) => {
                    const nextPeriod = e.target.value as ReportPeriodType;
                    setZaloPeriodType(nextPeriod);
                    void handleGenerateAiZaloDraft(zaloEnrollmentId, nextPeriod);
                  }}
                  className="h-9 w-full rounded-xl border border-[#243244] bg-[#131E2B] px-3 text-xs text-white"
                >
                  {(['WEEKLY', 'MONTHLY'] as ReportPeriodType[]).map((pt) => (
                    <option key={pt} value={pt}>
                      {t(`periodTypes.${pt}`)}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                disabled={zaloGenerating}
                onClick={() => void handleGenerateAiZaloDraft()}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-sky-500 px-4 text-xs font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
              >
                {zaloGenerating ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                <span>
                  {zaloGenerating
                    ? tZaloCard('aiGenerating')
                    : tZaloCard('aiGenerateBtn')}
                </span>
              </button>
            </div>

            {zaloNotice && (
              <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                {zaloNotice}
              </p>
            )}

            {zaloDraft && <ZaloReportCard locale={locale} data={zaloDraft} />}
          </div>
        </div>
      )}
    </div>
  );
}
