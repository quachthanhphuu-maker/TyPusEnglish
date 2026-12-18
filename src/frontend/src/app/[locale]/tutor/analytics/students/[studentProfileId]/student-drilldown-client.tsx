'use client';

import * as React from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import {
  ArrowLeft,
  CheckCircle2,
  Flame,
  Plus,
  ShieldAlert,
  Target,
  X,
} from 'lucide-react';
import {
  LEARNING_GOAL_METRIC_TYPES,
  type LanguageSkillCategory,
  type LearningGoalDTO,
  type LearningGoalMetricType,
  type ReportErrorCode,
  type StudentAnalyticsDetailDTO,
} from '@/modules/reports/contracts/report-contract';
import { createLearningGoalAction } from '@/modules/reports/actions';
import {
  KNOWN_REPORT_ERRORS,
  ScoreTrendSvgChart,
  SkillBreakdownBars,
  formatDateTime,
} from '../../_components/analytics-charts';

export function StudentDrilldownNotFound({ locale }: { locale: 'vi' | 'en' }) {
  const tDrill = useTranslations('reports.analytics.drilldown');
  return (
    <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-8 text-center">
      <ShieldAlert className="mx-auto h-10 w-10 text-amber-300" />
      <h1 className="mt-4 text-lg font-bold text-white">
        {tDrill('notFoundTitle')}
      </h1>
      <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
        {tDrill('notFoundDescription')}
      </p>
      <Link
        href={`/${locale}/tutor/analytics`}
        className="mt-6 inline-flex h-10 items-center gap-2 rounded-xl border border-[#243244] bg-[#0B131E] px-4 text-xs font-semibold text-slate-200 hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>{tDrill('backToAnalytics')}</span>
      </Link>
    </div>
  );
}

export function StudentDrilldownClient({
  locale,
  initialDetail,
}: {
  locale: 'vi' | 'en';
  initialDetail: StudentAnalyticsDetailDTO;
}) {
  const t = useTranslations('reports');
  const tAna = useTranslations('reports.analytics');
  const tDrill = useTranslations('reports.analytics.drilldown');

  const [goals, setGoals] = React.useState<LearningGoalDTO[]>(
    initialDetail.goals,
  );
  const [goalTitle, setGoalTitle] = React.useState('');
  const [metricType, setMetricType] =
    React.useState<LearningGoalMetricType>('AVERAGE_SCORE');
  const [targetValue, setTargetValue] = React.useState(85);
  const [targetDate, setTargetDate] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const summary = initialDetail.studentSummary;

  const handleAssignGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    setNotice(null);

    const res = await createLearningGoalAction({
      studentProfileId: summary.studentProfileId,
      title: goalTitle.trim(),
      metricType,
      targetValue: Number(targetValue),
      targetDate: targetDate ? new Date(`${targetDate}T23:59:59`).toISOString() : null,
    });
    setSaving(false);

    if (!res.success) {
      const code: ReportErrorCode = KNOWN_REPORT_ERRORS.includes(res.errorCode)
        ? res.errorCode
        : 'INTERNAL_ERROR';
      setErrorMsg(t(`errors.${code}`));
      return;
    }

    setGoals((prev) => [res.data, ...prev]);
    setGoalTitle('');
    setNotice(tDrill('goalCreatedSuccess'));
  };

  return (
    <div className="space-y-6">
      <div>
        <Link
          href={`/${locale}/tutor/analytics`}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-400 hover:text-sky-300 mb-2"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>{tDrill('backToAnalytics')}</span>
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white font-heading">
              {summary.studentName}
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">{summary.className}</p>
          </div>
          <div className="inline-flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-bold text-amber-300">
            <Flame className="h-4 w-4" />
            <span>
              {t('student.streakDays', {
                count: initialDetail.streak.currentStreakDays,
              })}
            </span>
          </div>
        </div>
      </div>

      {/* Summary Stats */}
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4">
          <p className="text-[11px] font-semibold text-slate-400">
            {tAna('kpiAverageScore')}
          </p>
          <p className="mt-1 text-2xl font-bold text-white tabular-nums">
            {summary.averagePublishedScorePercent !== null
              ? `${summary.averagePublishedScorePercent}%`
              : t('common.noScore')}
          </p>
        </div>
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4">
          <p className="text-[11px] font-semibold text-slate-400">
            {tAna('kpiHomeworkRate')}
          </p>
          <p className="mt-1 text-2xl font-bold text-emerald-300 tabular-nums">
            {summary.homeworkCompletionRatePercent}%
          </p>
        </div>
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4">
          <p className="text-[11px] font-semibold text-slate-400">
            {tAna('kpiAttendanceRate')}
          </p>
          <p className="mt-1 text-2xl font-bold text-sky-300 tabular-nums">
            {summary.attendanceRatePercent}%
          </p>
        </div>
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4">
          <p className="text-[11px] font-semibold text-slate-400">
            {tAna('colVocab')}
          </p>
          <p className="mt-1 text-2xl font-bold text-violet-300 tabular-nums">
            {summary.vocabularyLearnedCount}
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
          className="flex items-center justify-between rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-300"
        >
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)} aria-label={t('common.dismiss')}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Score Trend & 4-Skill Breakdown */}
      <div className="grid gap-5 lg:grid-cols-2">
        <ScoreTrendSvgChart
          points={initialDetail.scoreTrend}
          title={tAna('scoreTrendTitle')}
          subtitle={tAna('scoreTrendSubtitle', {
            count: initialDetail.scoreTrend.length,
          })}
          emptyText={tAna('scoreTrendEmpty')}
          locale={locale}
        />

        <section className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-4">
          <h2 className="text-sm font-bold text-white">
            {tDrill('skillBreakdownTitle')}
          </h2>
          <SkillBreakdownBars
            items={initialDetail.skillBreakdown}
            emptyText={tDrill('skillEmpty')}
            formatSkillLabel={(skill: LanguageSkillCategory) =>
              t(`skills.${skill}`)
            }
            formatQuestionMeta={(count) =>
              tDrill('skillQuestionsMeta', { questions: count })
            }
            noScoreLabel={t('common.noScore')}
          />
        </section>
      </div>

      {/* Assign Learning Goal & Existing Goals (06-012 / 06-013) */}
      <div className="grid gap-5 lg:grid-cols-2">
        <form
          onSubmit={handleAssignGoal}
          className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-4"
        >
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <Target className="h-4 w-4 text-sky-400" />
            <span>{tDrill('assignGoalTitle')}</span>
          </h2>

          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              {tDrill('goalTitleLabel')}
            </label>
            <input
              type="text"
              required
              value={goalTitle}
              onChange={(e) => setGoalTitle(e.target.value)}
              placeholder={tDrill('goalTitlePlaceholder')}
              className="h-10 w-full rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs text-white"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                {tDrill('goalMetricLabel')}
              </label>
              <select
                value={metricType}
                onChange={(e) =>
                  setMetricType(e.target.value as LearningGoalMetricType)
                }
                className="h-10 w-full rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs text-white"
              >
                {LEARNING_GOAL_METRIC_TYPES.map((m) => (
                  <option key={m} value={m}>
                    {t(`goalMetrics.${m}`)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                {tDrill('goalTargetLabel')}
              </label>
              <input
                type="number"
                min={1}
                required
                value={targetValue}
                onChange={(e) => setTargetValue(Number(e.target.value))}
                className="h-10 w-full rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              {tDrill('goalDateLabel')}
            </label>
            <input
              type="date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs text-white"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-sky-500 px-4 text-xs font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            <span>{saving ? t('common.saving') : tDrill('assignGoalBtn')}</span>
          </button>
        </form>

        <section className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-3">
          <h2 className="text-sm font-bold text-white">
            {tDrill('goalsListTitle', { count: goals.length })}
          </h2>
          {goals.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#243244] bg-[#0B131E] p-6 text-center text-xs text-slate-400">
              {tDrill('goalsEmpty')}
            </div>
          ) : (
            <div className="space-y-2.5">
              {goals.map((g) => (
                <div
                  key={g.id}
                  className="rounded-xl border border-[#1E293B] bg-[#0B131E] p-3 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-white">{g.title}</p>
                    <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-sky-300">
                      {t(`goalStatuses.${g.status}`)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>{t(`goalMetrics.${g.metricType}`)}</span>
                    <span className="tabular-nums font-semibold text-slate-200">
                      {g.currentValue} / {g.targetValue} ({g.progressPercent}%)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-900">
                    <div
                      className="h-full rounded-full bg-emerald-400"
                      style={{
                        width: `${Math.max(0, Math.min(100, g.progressPercent))}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Published Grade & Feedback History */}
      <section className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-3">
        <h2 className="text-sm font-bold text-white">
          {tDrill('gradeHistoryTitle', {
            count: initialDetail.publishedGradeHistory.length,
          })}
        </h2>
        {initialDetail.publishedGradeHistory.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#243244] bg-[#0B131E] p-6 text-center text-xs text-slate-400">
            {tDrill('gradeHistoryEmpty')}
          </div>
        ) : (
          <div className="space-y-2.5">
            {initialDetail.publishedGradeHistory.map((item) => (
              <div
                key={item.submissionId}
                className="rounded-xl border border-[#1E293B] bg-[#0B131E] p-3 flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="text-xs font-bold text-white">
                    {item.assignmentTitle}
                  </p>
                  {item.overallFeedback && (
                    <p className="text-xs text-slate-300 mt-0.5">
                      {item.overallFeedback}
                    </p>
                  )}
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {formatDateTime(item.publishedAt, locale)}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <span className="rounded-lg bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-1 text-xs font-bold text-emerald-300 tabular-nums">
                    {item.score} / {item.maxPoints} ({item.percentage}%)
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
