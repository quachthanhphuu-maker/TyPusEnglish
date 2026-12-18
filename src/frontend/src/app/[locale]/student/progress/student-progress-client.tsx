'use client';

import * as React from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import {
  ArrowRight,
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  FileText,
  Flame,
  Plus,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import {
  LEARNING_GOAL_METRIC_TYPES,
  PROGRESS_COMPARISON_WINDOWS,
  type LanguageSkillCategory,
  type LearningGoalDTO,
  type LearningGoalMetricType,
  type ProgressComparisonWindow,
  type ReportErrorCode,
  type StudentPersonalProgressBundleDTO,
} from '@/modules/reports/contracts/report-contract';
import {
  createLearningGoalAction,
  deleteLearningGoalAction,
  updateLearningGoalAction,
} from '@/modules/reports/actions';
import {
  KNOWN_REPORT_ERRORS,
  SkillBreakdownBars,
  formatDateTime,
  formatShortDate,
} from '../../tutor/analytics/_components/analytics-charts';

interface StudentProgressClientProps {
  locale: 'vi' | 'en';
  bundle: StudentPersonalProgressBundleDTO;
}

function buildRecent30DaysKeys(activeSet: Set<string>): Array<{ key: string; active: boolean }> {
  const days: Array<{ key: string; active: boolean }> = [];
  const today = new Date();
  for (let i = 29; i >= 0; i--) {
    const d = new Date(today.getTime() - i * 86_400_000);
    const key = d.toISOString().slice(0, 10);
    days.push({ key, active: activeSet.has(key) });
  }
  return days;
}

export function StudentProgressClient({
  locale,
  bundle,
}: StudentProgressClientProps) {
  const t = useTranslations('reports');
  const tStud = useTranslations('reports.student');

  const [windowTab, setWindowTab] =
    React.useState<ProgressComparisonWindow>('WEEK');
  const [goals, setGoals] = React.useState<LearningGoalDTO[]>(bundle.goals);
  const [showGoalForm, setShowGoalForm] = React.useState(false);
  const [goalTitle, setGoalTitle] = React.useState('');
  const [goalMetric, setGoalMetric] =
    React.useState<LearningGoalMetricType>('AVERAGE_SCORE');
  const [goalTarget, setGoalTarget] = React.useState(85);
  const [goalDate, setGoalDate] = React.useState('');
  const [savingGoal, setSavingGoal] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const activeDateSet = React.useMemo(
    () => new Set(bundle.streak.recentActiveLocalDates),
    [bundle.streak.recentActiveLocalDates],
  );
  const streakStrip = React.useMemo(
    () => buildRecent30DaysKeys(activeDateSet),
    [activeDateSet],
  );

  const comparison = bundle.periodComparisons[windowTab];

  const handleErr = (code: ReportErrorCode) => {
    const safe = KNOWN_REPORT_ERRORS.includes(code) ? code : 'INTERNAL_ERROR';
    setErrorMsg(t(`errors.${safe}`));
  };

  const handleCreateGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingGoal(true);
    setErrorMsg(null);
    setNotice(null);

    const res = await createLearningGoalAction({
      title: goalTitle.trim(),
      metricType: goalMetric,
      targetValue: Number(goalTarget),
      targetDate: goalDate ? new Date(`${goalDate}T23:59:59`).toISOString() : null,
    });
    setSavingGoal(false);

    if (!res.success) {
      handleErr(res.errorCode);
      return;
    }

    setGoals((prev) => [res.data, ...prev]);
    setGoalTitle('');
    setShowGoalForm(false);
    setNotice(tStud('goalCreatedSuccess'));
  };

  const handleCompleteGoal = async (goalId: string) => {
    const res = await updateLearningGoalAction(goalId, { status: 'COMPLETED' });
    if (!res.success) {
      handleErr(res.errorCode);
      return;
    }
    setGoals((prev) => prev.map((g) => (g.id === goalId ? res.data : g)));
    setNotice(tStud('goalUpdatedSuccess'));
  };

  const handleDeleteGoal = async (goalId: string) => {
    const res = await deleteLearningGoalAction(goalId);
    if (!res.success) {
      handleErr(res.errorCode);
      return;
    }
    setGoals((prev) => prev.filter((g) => g.id !== goalId));
    setNotice(tStud('goalDeletedSuccess'));
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white font-heading">
          {tStud('pageTitle')}
        </h1>
        <p className="mt-1 text-xs text-slate-400 max-w-2xl">
          {tStud('pageSubtitle')}
        </p>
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

      {/* Streak Hero + Top KPIs (06-014, 06-016) */}
      <div className="grid gap-4 lg:grid-cols-3">
        <section className="rounded-2xl border border-amber-500/30 bg-gradient-to-br from-amber-500/10 via-[#131E2B] to-[#0B131E] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
              <Flame className="h-4 w-4" />
              <span>{tStud('streakTitle')}</span>
            </h2>
            {bundle.streak.todayActive && (
              <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-300">
                {tStud('streakActiveToday')}
              </span>
            )}
          </div>

          <p className="text-3xl font-extrabold text-white tabular-nums">
            {tStud('streakDays', { count: bundle.streak.currentStreakDays })}
          </p>
          <p className="text-[11px] text-slate-300">
            {tStud('streakBest', {
              best: bundle.streak.longestStreakDays,
              total: bundle.streak.totalActiveDays,
            })}
          </p>

          {/* 30-day activity strip */}
          <div className="grid grid-cols-15 gap-1 pt-1" style={{ gridTemplateColumns: 'repeat(15, minmax(0, 1fr))' }}>
            {streakStrip.map((cell) => (
              <span
                key={cell.key}
                title={cell.key}
                className={`h-3 rounded-sm ${
                  cell.active
                    ? 'bg-amber-400'
                    : 'bg-[#0B131E] border border-[#1E293B]'
                }`}
              />
            ))}
          </div>

          <p className="text-[10px] text-slate-400">
            {tStud('streakTimezone', { timezone: bundle.streak.timezone })}
          </p>
        </section>

        <div className="lg:col-span-2 grid gap-3 grid-cols-2">
          <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4 flex flex-col justify-between">
            <p className="text-[11px] font-semibold text-slate-400 flex items-center gap-1.5">
              <BookOpen className="h-3.5 w-3.5 text-violet-400" />
              <span>{tStud('vocabTitle')}</span>
            </p>
            <p className="mt-2 text-2xl font-bold text-violet-300 tabular-nums">
              {tStud('vocabCount', { count: bundle.vocabularyLearnedCount })}
            </p>
          </div>

          <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4 flex flex-col justify-between">
            <p className="text-[11px] font-semibold text-slate-400 flex items-center gap-1.5">
              <Award className="h-3.5 w-3.5 text-sky-400" />
              <span>{tStud('avgScoreTitle')}</span>
            </p>
            <p className="mt-2 text-2xl font-bold text-white tabular-nums">
              {bundle.averagePublishedScorePercent !== null
                ? `${bundle.averagePublishedScorePercent}%`
                : t('common.noScore')}
            </p>
          </div>

          <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4 flex flex-col justify-between">
            <p className="text-[11px] font-semibold text-slate-400">
              {tStud('homeworkRateTitle')}
            </p>
            <p className="mt-2 text-2xl font-bold text-emerald-300 tabular-nums">
              {bundle.homeworkCompletionRatePercent}%
            </p>
          </div>

          <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4 flex flex-col justify-between">
            <p className="text-[11px] font-semibold text-slate-400">
              {tStud('attendanceRateTitle')}
            </p>
            <p className="mt-2 text-2xl font-bold text-sky-300 tabular-nums">
              {bundle.attendanceRatePercent}%
            </p>
          </div>
        </div>
      </div>

      {/* 4-Skill Breakdown (06-015) & Week/Month/Year Progress Comparison (06-011) */}
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-4">
          <h2 className="text-sm font-bold text-white">{tStud('skillsTitle')}</h2>
          <SkillBreakdownBars
            items={bundle.skillBreakdown}
            emptyText={tStud('skillsEmpty')}
            formatSkillLabel={(skill: LanguageSkillCategory) =>
              t(`skills.${skill}`)
            }
            formatQuestionMeta={(count) =>
              t('analytics.drilldown.skillQuestionsMeta', { questions: count })
            }
            noScoreLabel={t('common.noScore')}
          />
        </section>

        <section className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-white">
              {tStud('comparisonTitle')}
            </h2>
            <div className="inline-flex rounded-xl border border-[#243244] bg-[#0B131E] p-1">
              {PROGRESS_COMPARISON_WINDOWS.map((win) => (
                <button
                  key={win}
                  type="button"
                  onClick={() => setWindowTab(win)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                    windowTab === win
                      ? 'bg-sky-500 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {t(`windows.${win}`)}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-[#1E293B] bg-[#0B131E] overflow-hidden text-xs">
            <div className="grid grid-cols-3 border-b border-[#1E293B] bg-[#0D1622] px-3 py-2 text-[11px] font-semibold text-slate-400">
              <span />
              <span className="text-right text-sky-300">
                {tStud('currentPeriod', {
                  label: comparison.currentPeriodLabel,
                })}
              </span>
              <span className="text-right">
                {tStud('previousPeriod', {
                  label: comparison.previousPeriodLabel,
                })}
              </span>
            </div>

            <div className="divide-y divide-[#1E293B]">
              <div className="grid grid-cols-3 px-3 py-2.5">
                <span className="text-slate-300">{tStud('avgScoreRow')}</span>
                <span className="text-right font-bold text-white tabular-nums">
                  {comparison.currentAveragePercent !== null
                    ? `${comparison.currentAveragePercent}%`
                    : t('common.noScore')}
                </span>
                <span className="text-right text-slate-400 tabular-nums">
                  {comparison.previousAveragePercent !== null
                    ? `${comparison.previousAveragePercent}%`
                    : t('common.noScore')}
                </span>
              </div>

              <div className="grid grid-cols-3 px-3 py-2.5">
                <span className="text-slate-300">{tStud('completionRow')}</span>
                <span className="text-right font-bold text-emerald-300 tabular-nums">
                  {comparison.currentCompletionPercent}%
                </span>
                <span className="text-right text-slate-400 tabular-nums">
                  {comparison.previousCompletionPercent}%
                </span>
              </div>

              <div className="grid grid-cols-3 px-3 py-2.5">
                <span className="text-slate-300">{tStud('attendanceRow')}</span>
                <span className="text-right font-bold text-sky-300 tabular-nums">
                  {comparison.currentAttendancePercent}%
                </span>
                <span className="text-right text-slate-400 tabular-nums">
                  {comparison.previousAttendancePercent}%
                </span>
              </div>

              <div className="grid grid-cols-3 px-3 py-2.5">
                <span className="text-slate-300">
                  {tStud('lessonsCompletedRow')}
                </span>
                <span className="text-right font-bold text-white tabular-nums">
                  {comparison.completedLessonsCount}
                </span>
                <span className="text-right text-violet-300 tabular-nums">
                  +{comparison.vocabularyLearnedDelta}
                </span>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Personal Learning Goals (06-012 / 06-013) */}
      <section className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <Target className="h-4 w-4 text-sky-400" />
            <span>{tStud('goalsTitle', { count: goals.length })}</span>
          </h2>
          <button
            type="button"
            onClick={() => setShowGoalForm((v) => !v)}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-sky-500 px-3 text-xs font-bold text-slate-950 hover:bg-sky-400"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{tStud('newGoalBtn')}</span>
          </button>
        </div>

        {showGoalForm && (
          <form
            onSubmit={handleCreateGoal}
            className="rounded-xl border border-sky-500/30 bg-[#0B131E] p-4 space-y-3"
          >
            <p className="text-xs font-bold text-white">
              {tStud('goalFormTitle')}
            </p>
            <div className="grid gap-3 md:grid-cols-4">
              <div className="md:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  {t('analytics.drilldown.goalTitleLabel')}
                </label>
                <input
                  type="text"
                  required
                  value={goalTitle}
                  onChange={(e) => setGoalTitle(e.target.value)}
                  className="h-9 w-full rounded-xl border border-[#243244] bg-[#131E2B] px-3 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  {t('analytics.drilldown.goalMetricLabel')}
                </label>
                <select
                  value={goalMetric}
                  onChange={(e) =>
                    setGoalMetric(e.target.value as LearningGoalMetricType)
                  }
                  className="h-9 w-full rounded-xl border border-[#243244] bg-[#131E2B] px-3 text-xs text-white"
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
                  {t('analytics.drilldown.goalTargetLabel')}
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={goalTarget}
                  onChange={(e) => setGoalTarget(Number(e.target.value))}
                  className="h-9 w-full rounded-xl border border-[#243244] bg-[#131E2B] px-3 text-xs text-white"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <input
                type="date"
                aria-label={t('analytics.drilldown.goalDateLabel')}
                value={goalDate}
                onChange={(e) => setGoalDate(e.target.value)}
                className="h-9 rounded-xl border border-[#243244] bg-[#131E2B] px-3 text-xs text-white"
              />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowGoalForm(false)}
                  className="h-9 rounded-xl border border-[#243244] bg-[#131E2B] px-3 text-xs text-slate-300"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={savingGoal}
                  className="h-9 rounded-xl bg-sky-500 px-4 text-xs font-bold text-slate-950 disabled:opacity-50"
                >
                  {savingGoal ? t('common.saving') : t('common.create')}
                </button>
              </div>
            </div>
          </form>
        )}

        {goals.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#243244] bg-[#0B131E] p-6 text-center text-xs text-slate-400">
            {tStud('goalsEmpty')}
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {goals.map((g) => (
              <div
                key={g.id}
                className="rounded-xl border border-[#1E293B] bg-[#0B131E] p-3.5 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-white">{g.title}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-sky-300">
                        {t(`goalMetrics.${g.metricType}`)}
                      </span>
                      <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                        {t(`goalStatuses.${g.status}`)}
                      </span>
                      {g.createdByRole === 'TUTOR' && (
                        <span className="rounded bg-violet-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-violet-300">
                          {tStud('goalCreatedByTutor')}
                        </span>
                      )}
                    </div>
                  </div>

                  {g.createdByRole === 'STUDENT' && (
                    <div className="flex items-center gap-1">
                      {g.status === 'ACTIVE' && (
                        <button
                          type="button"
                          onClick={() => handleCompleteGoal(g.id)}
                          title={tStud('markGoalCompletedBtn')}
                          className="rounded-lg bg-emerald-500/15 p-1.5 text-emerald-300 hover:bg-emerald-500/25"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteGoal(g.id)}
                        aria-label={t('common.delete')}
                        className="rounded-lg bg-rose-500/10 p-1.5 text-rose-300 hover:bg-rose-500/20"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] text-slate-400">
                    <span>
                      {tStud('goalProgressText', {
                        current: g.currentValue,
                        target: g.targetValue,
                        percent: g.progressPercent,
                      })}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-900">
                    <div
                      className="h-full rounded-full bg-sky-400"
                      style={{
                        width: `${Math.max(0, Math.min(100, g.progressPercent))}%`,
                      }}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Published Periodic Reports (06-023) */}
      <section className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-3">
        <h2 className="text-sm font-bold text-white flex items-center gap-2">
          <FileText className="h-4 w-4 text-emerald-400" />
          <span>
            {tStud('reportsTitle', { count: bundle.publishedReports.length })}
          </span>
        </h2>

        {bundle.publishedReports.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#243244] bg-[#0B131E] p-6 text-center text-xs text-slate-400">
            {tStud('reportsEmpty')}
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {bundle.publishedReports.map((rep) => (
              <div
                key={rep.id}
                className="rounded-xl border border-[#1E293B] bg-[#0B131E] p-4 space-y-2.5 flex flex-col justify-between"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded bg-sky-500/15 px-2 py-0.5 text-[10px] font-bold text-sky-300">
                      {t(`periodTypes.${rep.periodType}`)}
                    </span>
                    <span className="text-[10px] text-slate-400">
                      {formatShortDate(rep.periodStart, locale)} –{' '}
                      {formatShortDate(rep.periodEnd, locale)}
                    </span>
                  </div>
                  <p className="text-xs font-bold text-white">{rep.className}</p>
                  {rep.tutorCommentsPreview && (
                    <p className="text-xs text-slate-300 line-clamp-2">
                      {rep.tutorCommentsPreview}
                    </p>
                  )}
                </div>

                <Link
                  href={`/${locale}/student/progress/reports/${rep.id}`}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-400 hover:text-sky-300 pt-1"
                >
                  <span>{tStud('openReportReader')}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Published Grade History (06-010) & Personal Learning Timeline (06-009) */}
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-3">
          <h2 className="text-sm font-bold text-white">
            {tStud('gradesTitle', { count: bundle.gradeHistory.length })}
          </h2>
          {bundle.gradeHistory.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#243244] bg-[#0B131E] p-6 text-center text-xs text-slate-400">
              {tStud('gradesEmpty')}
            </div>
          ) : (
            <div className="space-y-2.5">
              {bundle.gradeHistory.map((item) => (
                <div
                  key={item.submissionId}
                  className="rounded-xl border border-[#1E293B] bg-[#0B131E] p-3 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-white">
                      {item.assignmentTitle}
                    </p>
                    <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-[11px] font-bold text-emerald-300 tabular-nums">
                      {item.score}/{item.maxPoints} ({item.percentage}%)
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400">{item.className}</p>
                  {item.overallFeedback && (
                    <p className="text-xs text-slate-300">
                      {item.overallFeedback}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-3">
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <Clock className="h-4 w-4 text-sky-400" />
            <span>
              {tStud('timelineTitle', { count: bundle.timeline.length })}
            </span>
          </h2>
          {bundle.timeline.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#243244] bg-[#0B131E] p-6 text-center text-xs text-slate-400">
              {tStud('timelineEmpty')}
            </div>
          ) : (
            <ol className="space-y-2.5">
              {bundle.timeline.map((ev) => (
                <li
                  key={ev.id}
                  className="rounded-xl border border-[#1E293B] bg-[#0B131E] p-3 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded bg-sky-500/15 px-2 py-0.5 text-[10px] font-semibold text-sky-300">
                      {t(`timelineKinds.${ev.kind}`)}
                    </span>
                    <span className="text-[10px] text-slate-400">
                      {formatDateTime(ev.occurredAt, locale)}
                    </span>
                  </div>
                  <p className="text-xs font-bold text-white">{ev.title}</p>
                  <p className="text-[11px] text-slate-400">{ev.className}</p>
                  {ev.summary && (
                    <p className="text-xs text-slate-300">{ev.summary}</p>
                  )}
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </div>
  );
}
