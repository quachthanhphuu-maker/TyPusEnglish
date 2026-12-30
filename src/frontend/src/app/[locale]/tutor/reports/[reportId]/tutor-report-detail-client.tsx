'use client';

import * as React from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import {
  Archive,
  ArrowLeft,
  CheckCircle2,
  Download,
  History,
  Link2,
  Printer,
  Save,
  Send,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  LanguageSkillCategory,
  ReportDetailDTO,
  ReportErrorCode,
} from '@/modules/reports/contracts/report-contract';
import {
  archivePeriodicReportAction,
  publishPeriodicReportAction,
  updatePeriodicReportDraftAction,
} from '@/modules/reports/actions';
import {
  KNOWN_REPORT_ERRORS,
  SkillBreakdownBars,
  formatDateTime,
  formatShortDate,
} from '../../analytics/_components/analytics-charts';
import { ZaloReportCard } from '../_components/zalo-report-card';

export function TutorReportNotFound({ locale }: { locale: 'vi' | 'en' }) {
  const tDet = useTranslations('reports.detail');
  return (
    <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-8 text-center">
      <ShieldAlert className="mx-auto h-10 w-10 text-amber-300" />
      <h1 className="mt-4 text-lg font-bold text-white">{tDet('notFoundTitle')}</h1>
      <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
        {tDet('notFoundDescription')}
      </p>
      <Link
        href={`/${locale}/tutor/reports`}
        className="mt-6 inline-flex h-10 items-center gap-2 rounded-xl border border-[#243244] bg-[#0B131E] px-4 text-xs font-semibold text-slate-200 hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>{tDet('backToReports')}</span>
      </Link>
    </div>
  );
}

export function TutorReportDetailClient({
  locale,
  initialDetail,
}: {
  locale: 'vi' | 'en';
  initialDetail: ReportDetailDTO;
}) {
  const t = useTranslations('reports');
  const tDet = useTranslations('reports.detail');
  const tZaloCard = useTranslations('reports.zaloCard');

  const [detail, setDetail] = React.useState<ReportDetailDTO>(initialDetail);
  const [strengths, setStrengths] = React.useState(initialDetail.strengths ?? '');
  const [improvements, setImprovements] = React.useState(
    initialDetail.areasForImprovement ?? '',
  );
  const [tutorComments, setTutorComments] = React.useState(
    initialDetail.tutorComments,
  );
  const [nextGoalsText, setNextGoalsText] = React.useState(
    initialDetail.recommendedNextGoals.join('\n'),
  );
  const [refreshMetrics, setRefreshMetrics] = React.useState(false);

  const [publishModalOpen, setPublishModalOpen] = React.useState(false);
  const [shareWithStudent, setShareWithStudent] = React.useState(
    initialDetail.hasStudentAccount,
  );
  const [busy, setBusy] = React.useState<
    'save' | 'publish' | 'archive' | null
  >(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const isArchived = detail.status === 'ARCHIVED';
  const metrics = detail.draftMetrics;
  const latestParentRecipients =
    detail.versions[0]?.recipients.filter(
      (rec) => rec.recipientRole === 'PARENT',
    ) ?? [];

  const mapError = (code: ReportErrorCode) => {
    const safe = KNOWN_REPORT_ERRORS.includes(code) ? code : 'INTERNAL_ERROR';
    return t(`errors.${safe}`);
  };

  const handleSaveDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy('save');
    setErrorMsg(null);
    setNotice(null);

    const goals = nextGoalsText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

    const res = await updatePeriodicReportDraftAction(detail.id, {
      strengths: strengths.trim() || null,
      areasForImprovement: improvements.trim() || null,
      tutorComments: tutorComments.trim(),
      recommendedNextGoals: goals,
      refreshAggregatedMetrics: refreshMetrics,
    });
    setBusy(null);

    if (!res.success) {
      setErrorMsg(mapError(res.errorCode));
      return;
    }

    setDetail(res.data);
    setNotice(tDet('savedDraftSuccess'));
  };

  const handlePublish = async () => {
    setBusy('publish');
    setErrorMsg(null);
    setNotice(null);

    const res = await publishPeriodicReportAction(detail.id, {
      shareWithLinkedStudent: shareWithStudent,
    });
    setBusy(null);

    if (!res.success) {
      setErrorMsg(mapError(res.errorCode));
      return;
    }

    setDetail(res.data);
    setPublishModalOpen(false);
    setNotice(tDet('publishedSuccess'));
  };

  const handleArchive = async () => {
    setBusy('archive');
    setErrorMsg(null);
    const res = await archivePeriodicReportAction(detail.id);
    setBusy(null);

    if (!res.success) {
      setErrorMsg(mapError(res.errorCode));
      return;
    }
    setDetail((prev) => ({ ...prev, status: 'ARCHIVED' }));
    setNotice(tDet('archivedSuccess'));
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <Link
            href={`/${locale}/tutor/reports`}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-400 hover:text-sky-300 mb-2 print:hidden"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{tDet('backToReports')}</span>
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-bold text-sky-300">
              {t(`periodTypes.${detail.periodType}`)}
            </span>
            <span className="rounded-md border border-[#243244] bg-[#131E2B] px-2.5 py-0.5 text-[11px] font-bold text-slate-200">
              {t(`statuses.${detail.status}`)}
            </span>
            {detail.currentVersionNumber > 0 && (
              <span className="rounded-md bg-violet-500/15 px-2.5 py-0.5 text-[11px] font-bold text-violet-300">
                {t('hub.versionBadge', {
                  version: detail.currentVersionNumber,
                })}
              </span>
            )}
          </div>

          <h1 className="mt-2 text-2xl font-bold tracking-tight text-white font-heading">
            {detail.studentName} — {detail.className}
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            {formatShortDate(detail.periodStart, locale)} –{' '}
            {formatShortDate(detail.periodEnd, locale)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <a
            href={`/api/v1/reports/export?scope=report&reportId=${encodeURIComponent(detail.id)}`}
            download
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#243244] bg-[#131E2B] px-3.5 text-xs font-semibold text-slate-200 hover:border-emerald-500/40"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{tDet('exportCsvBtn')}</span>
          </a>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#243244] bg-[#131E2B] px-3.5 text-xs font-semibold text-slate-200 hover:text-white"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>{tDet('printBtn')}</span>
          </button>
          {!isArchived && (
            <>
              <button
                type="button"
                disabled={busy !== null}
                onClick={handleArchive}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#243244] bg-[#131E2B] px-3.5 text-xs font-semibold text-slate-300 hover:text-rose-300 disabled:opacity-50"
              >
                <Archive className="h-3.5 w-3.5" />
                <span>{tDet('archiveBtn')}</span>
              </button>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => setPublishModalOpen(true)}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#0EA5E9] to-[#0284C7] px-4 text-xs font-bold text-white shadow-lg shadow-[#0EA5E9]/20 hover:opacity-95 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{tDet('publishBtn')}</span>
              </button>
            </>
          )}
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

      {/* Auto-Aggregated Metrics (06-020) */}
      <section className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-4">
        <h2 className="text-sm font-bold text-white">{tDet('metricsHeading')}</h2>
        <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-[#1E293B] bg-[#0B131E] p-3.5">
            <p className="text-[11px] text-slate-400">{tDet('metricAttendance')}</p>
            <p className="mt-1 text-2xl font-bold text-sky-300 tabular-nums">
              {metrics.attendance.attendanceRatePercent}%
            </p>
            <p className="mt-1 text-[10px] text-slate-400">
              {tDet('metricAttendanceDetail', {
                present: metrics.attendance.presentCount,
                late: metrics.attendance.lateCount,
                absent: metrics.attendance.absentCount,
                excused: metrics.attendance.excusedCount,
              })}
            </p>
          </div>

          <div className="rounded-xl border border-[#1E293B] bg-[#0B131E] p-3.5">
            <p className="text-[11px] text-slate-400">{tDet('metricHomework')}</p>
            <p className="mt-1 text-2xl font-bold text-emerald-300 tabular-nums">
              {metrics.homework.completionRatePercent}%
            </p>
            <p className="mt-1 text-[10px] text-slate-400">
              {tDet('metricHomeworkDetail', {
                onTime: metrics.homework.submittedOnTimeCount,
                late: metrics.homework.submittedLateCount,
                missing: metrics.homework.missingCount,
                total: metrics.homework.assignedCount,
              })}
            </p>
          </div>

          <div className="rounded-xl border border-[#1E293B] bg-[#0B131E] p-3.5">
            <p className="text-[11px] text-slate-400">{tDet('metricAvgScore')}</p>
            <p className="mt-1 text-2xl font-bold text-white tabular-nums">
              {metrics.grades.averageScorePercent !== null
                ? `${metrics.grades.averageScorePercent}%`
                : t('common.noScore')}
            </p>
            <p className="mt-1 text-[10px] text-slate-400">
              {tDet('metricGradedCount', {
                count: metrics.grades.gradedPublishedCount,
              })}
            </p>
          </div>

          <div className="rounded-xl border border-[#1E293B] bg-[#0B131E] p-3.5">
            <p className="text-[11px] text-slate-400">{tDet('metricVocab')}</p>
            <p className="mt-1 text-2xl font-bold text-violet-300 tabular-nums">
              {metrics.vocabularyLearnedCount}
            </p>
            <p className="mt-1 text-[10px] text-slate-400">
              {tDet('vocabWords', { count: metrics.vocabularyLearnedCount })}
            </p>
          </div>
        </div>

        <div className="grid gap-5 lg:grid-cols-2 pt-2">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
              {tDet('skillHeading')}
            </h3>
            <SkillBreakdownBars
              items={metrics.skillBreakdown}
              emptyText={t('analytics.drilldown.skillEmpty')}
              formatSkillLabel={(skill: LanguageSkillCategory) =>
                t(`skills.${skill}`)
              }
              formatQuestionMeta={(count) =>
                t('analytics.drilldown.skillQuestionsMeta', {
                  questions: count,
                })
              }
              noScoreLabel={t('common.noScore')}
            />
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
              {tDet('lessonHighlightsHeading', {
                count: metrics.lessonFeedbackHighlights.length,
              })}
            </h3>
            {metrics.lessonFeedbackHighlights.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#243244] bg-[#0B131E] p-4 text-xs text-slate-400">
                {tDet('emptyHighlights')}
              </div>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {metrics.lessonFeedbackHighlights.map((hl) => (
                  <div
                    key={hl.lessonId}
                    className="rounded-xl border border-[#1E293B] bg-[#0B131E] p-3 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <p className="font-bold text-white">{hl.lessonTitle}</p>
                      <span className="text-[10px] text-slate-400">
                        {formatShortDate(hl.lessonDate, locale)}
                      </span>
                    </div>
                    {hl.parentSummaryNote && (
                      <p className="text-slate-300">{hl.parentSummaryNote}</p>
                    )}
                    {hl.taughtSummary && !hl.parentSummaryNote && (
                      <p className="text-slate-300">{hl.taughtSummary}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Tutor Narrative Draft Editor (06-021, 06-022) & Sharing Status (06-023) */}
      <div className="grid gap-5 lg:grid-cols-3">
        <form
          onSubmit={handleSaveDraft}
          className="lg:col-span-2 rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-4"
        >
          <h2 className="text-sm font-bold text-white">{tDet('editorHeading')}</h2>

          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              {tDet('strengthsLabel')}
            </label>
            <textarea
              rows={2}
              disabled={isArchived}
              value={strengths}
              onChange={(e) => setStrengths(e.target.value)}
              className="w-full rounded-xl border border-[#243244] bg-[#0B131E] p-3 text-xs text-white disabled:opacity-60"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              {tDet('improvementsLabel')}
            </label>
            <textarea
              rows={2}
              disabled={isArchived}
              value={improvements}
              onChange={(e) => setImprovements(e.target.value)}
              className="w-full rounded-xl border border-[#243244] bg-[#0B131E] p-3 text-xs text-white disabled:opacity-60"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              {tDet('tutorCommentsLabel')}
            </label>
            <textarea
              rows={3}
              required
              disabled={isArchived}
              value={tutorComments}
              onChange={(e) => setTutorComments(e.target.value)}
              className="w-full rounded-xl border border-[#243244] bg-[#0B131E] p-3 text-xs text-white disabled:opacity-60"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              {tDet('nextGoalsLabel')}
            </label>
            <textarea
              rows={3}
              disabled={isArchived}
              value={nextGoalsText}
              onChange={(e) => setNextGoalsText(e.target.value)}
              className="w-full rounded-xl border border-[#243244] bg-[#0B131E] p-3 text-xs text-white disabled:opacity-60"
            />
          </div>

          {!isArchived && (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 print:hidden">
              <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={refreshMetrics}
                  onChange={(e) => setRefreshMetrics(e.target.checked)}
                  className="rounded border-slate-600"
                />
                <span>{tDet('refreshMetricsLabel')}</span>
              </label>

              <button
                type="submit"
                disabled={busy !== null}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-sky-500 px-4 text-xs font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                <span>
                  {busy === 'save' ? t('common.saving') : tDet('saveDraftBtn')}
                </span>
              </button>
            </div>
          )}
        </form>

        {/* Recipient & Module 07 ParentLink Guard Notice (06-023) & Version History (06-024) */}
        <div className="space-y-5">
          <section className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-3">
            <h2 className="text-sm font-bold text-white">{tDet('sharingTitle')}</h2>
            <div
              className={`rounded-xl border p-3 text-xs ${
                detail.hasStudentAccount
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                  : 'border-[#243244] bg-[#0B131E] text-slate-300'
              }`}
            >
              {detail.hasStudentAccount
                ? tDet('linkedStudentReady', { name: detail.studentName })
                : tDet('unlinkedStudentNotice')}
            </div>

            {latestParentRecipients.length > 0 ? (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 space-y-1.5 text-xs">
                <p className="font-bold text-emerald-300">
                  {tDet('parentRecipientsActive', {
                    count: latestParentRecipients.length,
                  })}
                </p>
                {latestParentRecipients.map((rec) => (
                  <div
                    key={rec.id}
                    className="flex items-center justify-between text-[11px] text-emerald-100"
                  >
                    <span>{rec.recipientName}</span>
                    <span>
                      {rec.firstOpenedAt
                        ? tDet('recipientOpened', {
                            date: formatShortDate(rec.firstOpenedAt, locale),
                          })
                        : tDet('recipientUnopened')}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex items-start gap-2 rounded-xl border border-sky-500/30 bg-sky-500/10 p-3 text-xs text-sky-200">
                <Link2 className="h-4 w-4 shrink-0 mt-0.5 text-sky-300" />
                <span>{tDet('parentPortalUnlockedNotice')}</span>
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-3">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <History className="h-4 w-4 text-violet-400" />
              <span>
                {tDet('versionsHeading', { count: detail.versions.length })}
              </span>
            </h2>

            {detail.versions.length === 0 ? (
              <p className="text-xs text-slate-400">{tDet('versionsEmpty')}</p>
            ) : (
              <div className="space-y-2.5">
                {detail.versions.map((ver) => (
                  <div
                    key={ver.id}
                    className="rounded-xl border border-[#1E293B] bg-[#0B131E] p-3 space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-violet-300">
                        {tDet('versionTitle', { version: ver.versionNumber })}
                      </span>
                      <span className="text-[10px] text-slate-400">
                        {formatDateTime(ver.publishedAt, locale)}
                      </span>
                    </div>
                    {ver.recipients.map((rec) => (
                      <div
                        key={rec.id}
                        className="flex items-center justify-between text-[11px] text-slate-300"
                      >
                        <span>{rec.recipientName}</span>
                        <span
                          className={
                            rec.firstOpenedAt
                              ? 'text-emerald-300 font-semibold'
                              : 'text-slate-400'
                          }
                        >
                          {rec.firstOpenedAt
                            ? tDet('recipientOpened', {
                                date: formatShortDate(
                                  rec.firstOpenedAt,
                                  locale,
                                ),
                              })
                            : tDet('recipientUnopened')}
                        </span>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* 1-Click Zalo Learning Report Card */}
      <section className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 sm:p-6 space-y-4 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E293B] pb-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-white">
              <Sparkles className="h-4 w-4 text-sky-400" aria-hidden="true" />
              <span>{tZaloCard('sectionTitle')}</span>
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              {tZaloCard('sectionSubtitle')}
            </p>
          </div>
        </div>

        <ZaloReportCard
          locale={locale}
          data={{
            studentName: detail.studentName,
            className: detail.className,
            periodLabel: `${t(`periodTypes.${detail.periodType}`)} (${formatShortDate(detail.periodStart, locale)} – ${formatShortDate(detail.periodEnd, locale)})`,
            attendanceRatePercent: metrics.attendance.attendanceRatePercent,
            averageScorePercent: metrics.grades.averageScorePercent,
            homeworkCompletionRatePercent: metrics.homework.completionRatePercent,
            tutorComments,
            strengths: strengths.trim() || null,
            nextGoals: nextGoalsText
              .split('\n')
              .map((line) => line.trim())
              .filter(Boolean),
          }}
        />
      </section>

      {/* Publish Snapshot Modal */}
      {publishModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md rounded-2xl border border-[#1E293B] bg-[#0B131E] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#1E293B] pb-3">
              <h2 className="text-sm font-bold text-white">
                {tDet('publishModalTitle')}
              </h2>
              <button
                type="button"
                onClick={() => setPublishModalOpen(false)}
                aria-label={t('common.close')}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              {tDet('publishModalDesc')}
            </p>

            {detail.hasStudentAccount && (
              <label className="flex items-center gap-2 rounded-xl border border-[#1E293B] bg-[#131E2B] p-3 text-xs text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={shareWithStudent}
                  onChange={(e) => setShareWithStudent(e.target.checked)}
                  className="rounded border-slate-600"
                />
                <span>{tDet('shareWithStudentCheckbox')}</span>
              </label>
            )}

            <div className="flex items-start gap-2 rounded-xl border border-sky-500/30 bg-sky-500/10 p-3 text-[11px] text-sky-200">
              <Link2 className="h-4 w-4 shrink-0 text-sky-300" />
              <span>{tDet('parentPortalUnlockedNotice')}</span>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPublishModalOpen(false)}
                className="h-9 rounded-xl border border-[#243244] bg-[#131E2B] px-4 text-xs font-semibold text-slate-300"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                disabled={busy === 'publish'}
                onClick={handlePublish}
                className="h-9 rounded-xl bg-sky-500 px-4 text-xs font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
              >
                {busy === 'publish'
                  ? t('common.saving')
                  : tDet('confirmPublishBtn')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
