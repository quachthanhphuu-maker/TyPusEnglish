import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { ArrowRight, BookOpen, Flame, Layers, Target } from 'lucide-react';
import type { StudyStreakDTO, VocabularySetDTO } from '@/types';
import { formatStudentDateTime } from '../lib/student-helpers';

interface SelfStudyDashboardViewProps {
  locale: 'vi' | 'en';
  learnerName: string;
  sets: VocabularySetDTO[];
  streak: StudyStreakDTO;
}

export async function SelfStudyDashboardView({
  locale,
  learnerName,
  sets,
  streak,
}: SelfStudyDashboardViewProps) {
  const t = await getTranslations('selfStudy');
  const basePath = `/${locale}/self-study`;

  const hour = new Date().getHours();
  const greetingTime =
    hour < 12
      ? t('greetingMorning')
      : hour < 18
        ? t('greetingAfternoon')
        : t('greetingEvening');

  const goalPercent = streak.dailyGoalTarget > 0
    ? Math.min(100, Math.round((streak.dailyGoalProgress / streak.dailyGoalTarget) * 100))
    : 0;

  const stats = [
    {
      label: t('streakTitle'),
      value: t('streakDays', { count: streak.currentStreak }),
      hint: t('longestStreak', { count: streak.longestStreak }),
      icon: Flame,
      color: 'bg-amber-400/10 text-amber-300',
    },
    {
      label: t('dailyGoal'),
      value: t('dailyGoalProgress', {
        progress: streak.dailyGoalProgress,
        target: streak.dailyGoalTarget,
      }),
      hint: `${goalPercent}%`,
      icon: Target,
      color: 'bg-violet-400/10 text-violet-300',
    },
    {
      label: t('mySets'),
      value: sets.length,
      hint: t('portalLabel'),
      icon: BookOpen,
      color: 'bg-sky-400/10 text-sky-300',
    },
  ];

  return (
    <div className="space-y-6 sm:space-y-8">
      <header className="rounded-2xl border border-[#1E293B] bg-gradient-to-br from-[#152536] to-[#111A26] p-5 shadow-sm sm:p-7">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-sky-300">
          TyPusEnglish · {t('portalLabel')}
        </p>
        <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
          {t('greeting', { time: greetingTime, name: learnerName })}
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-slate-400">{t('description')}</p>
      </header>

      <section aria-label={t('title')} className="grid gap-3 sm:grid-cols-3">
        {stats.map(({ label, value, hint, icon: Icon, color }) => (
          <div key={label} className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4 sm:p-5">
            <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${color}`}>
              <Icon aria-hidden="true" className="h-5 w-5" />
            </span>
            <p className="mt-4 text-xs font-medium text-slate-400 sm:text-sm">{label}</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-white sm:text-3xl">{value}</p>
            <p className="mt-1 text-xs text-slate-400">{hint}</p>
          </div>
        ))}
      </section>

      <section
        aria-labelledby="self-study-goal-title"
        className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4 sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="self-study-goal-title" className="flex items-center gap-2 text-base font-bold text-white sm:text-lg">
              <Target aria-hidden="true" className="h-5 w-5 text-violet-300" />
              {t('dailyGoal')}
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              {t('dailyGoalProgress', {
                progress: streak.dailyGoalProgress,
                target: streak.dailyGoalTarget,
              })}
            </p>
          </div>
          <Link
            href={`${basePath}/progress`}
            className="inline-flex min-h-[36px] items-center gap-1 text-xs font-semibold text-sky-300 transition-colors hover:text-sky-200"
          >
            <span>{t('viewAll')}</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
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

      <section
        aria-labelledby="self-study-sets-title"
        className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4 sm:p-6"
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2
            id="self-study-sets-title"
            className="flex items-center gap-2 text-base font-bold text-white sm:text-lg"
          >
            <BookOpen aria-hidden="true" className="h-5 w-5 text-sky-300" />
            {t('mySets')}
          </h2>
          <Link
            href={`${basePath}/vocabulary`}
            className="inline-flex min-h-[36px] items-center gap-1 text-xs font-semibold text-sky-300 transition-colors hover:text-sky-200"
          >
            <span>{t('viewAll')}</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        {sets.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[#334155] p-6 text-center text-sm text-slate-400">
            {t('noSets')}
          </p>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {sets.map((set) => (
              <li
                key={set.id}
                className="flex flex-col justify-between rounded-xl border border-[#243244] bg-[#0E1722] p-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full border border-[#1E293B] bg-[#131E2B] px-2.5 py-0.5 text-[11px] font-semibold text-slate-300">
                      {t('cardsCount', { count: set.cardCount })}
                    </span>
                    <span className="rounded-full bg-emerald-400/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                      {t('mastery', { percent: set.masteryPercentage })}
                    </span>
                  </div>
                  <h3 className="mt-3 text-sm font-semibold text-white">{set.title}</h3>
                  <p className="mt-1 text-xs text-slate-400">
                    {set.lastReviewedAt
                      ? t('lastReviewed', { date: formatStudentDateTime(set.lastReviewedAt, locale) })
                      : t('neverReviewed')}
                  </p>
                </div>

                <div className="mt-4">
                  <Link
                    href={`${basePath}/flashcards`}
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#0EA5E9]/30 bg-[#0EA5E9]/10 px-4 py-2 text-xs font-semibold text-[#38BDF8] transition-colors hover:bg-[#0EA5E9]/20"
                  >
                    <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t('startReview')}</span>
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
