import { getTranslations } from 'next-intl/server';
import { Flame, Target, Trophy } from 'lucide-react';
import { selfStudyService } from '@/services/api-client';

export default async function SelfStudyProgressPage() {
  const t = await getTranslations('selfStudy');
  const streak = await selfStudyService.getStreak().catch(() => ({
    currentStreak: 0,
    longestStreak: 0,
    dailyGoalProgress: 0,
    dailyGoalTarget: 20,
  }));

  const goalPercent = streak.dailyGoalTarget > 0
    ? Math.min(100, Math.round((streak.dailyGoalProgress / streak.dailyGoalTarget) * 100))
    : 0;

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 sm:p-6">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-300">
          <Flame className="h-4 w-4" aria-hidden="true" />
          <span>{t('portalLabel')}</span>
        </div>
        <h1 className="mt-2 text-2xl font-extrabold text-white">{t('progressTitle')}</h1>
        <p className="mt-1 text-sm text-slate-400">{t('progressDescription')}</p>
      </header>

      <div className="grid gap-4 sm:grid-cols-2">
        <section className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 sm:p-6">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-400/10 text-amber-300">
            <Flame className="h-5 w-5" aria-hidden="true" />
          </span>
          <p className="mt-4 text-sm font-medium text-slate-400">{t('streakTitle')}</p>
          <p className="mt-1 text-3xl font-extrabold tabular-nums text-white">
            {t('streakDays', { count: streak.currentStreak })}
          </p>
          <p className="mt-3 flex items-center gap-1.5 text-xs text-slate-300">
            <Trophy className="h-4 w-4 text-amber-300" aria-hidden="true" />
            <span>{t('longestStreak', { count: streak.longestStreak })}</span>
          </p>
        </section>

        <section className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 sm:p-6">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-400/10 text-violet-300">
            <Target className="h-5 w-5" aria-hidden="true" />
          </span>
          <p className="mt-4 text-sm font-medium text-slate-400">{t('dailyGoal')}</p>
          <p className="mt-1 text-3xl font-extrabold tabular-nums text-white">
            {t('dailyGoalProgress', {
              progress: streak.dailyGoalProgress,
              target: streak.dailyGoalTarget,
            })}
          </p>
          <div
            className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-[#0E1722]"
            role="progressbar"
            aria-label={t('dailyGoal')}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={goalPercent}
          >
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#0EA5E9] to-violet-400 transition-all"
              style={{ width: `${goalPercent}%` }}
            />
          </div>
        </section>
      </div>
    </div>
  );
}
