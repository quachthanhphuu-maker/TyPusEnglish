import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { BookOpen, Layers } from 'lucide-react';
import { selfStudyService } from '@/services/api-client';

export default async function SelfStudyFlashcardsPage({
  params,
}: {
  params: { locale: string };
}) {
  const locale = params.locale === 'en' ? 'en' : 'vi';
  const t = await getTranslations('selfStudy');
  const sets = await selfStudyService.getVocabularySets().catch(() => []);

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 sm:p-6">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-sky-300">
          <Layers className="h-4 w-4" aria-hidden="true" />
          <span>{t('portalLabel')}</span>
        </div>
        <h1 className="mt-2 text-2xl font-extrabold text-white">{t('flashcardsTitle')}</h1>
        <p className="mt-1 text-sm text-slate-400">{t('flashcardsDescription')}</p>
      </header>

      {sets.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#334155] bg-[#131E2B] p-8 text-center">
          <BookOpen aria-hidden="true" className="mx-auto h-8 w-8 text-slate-400" />
          <p className="mt-3 text-sm font-semibold text-white">{t('mySets')}</p>
          <p className="mt-1 text-xs text-slate-400">{t('noSets')}</p>
        </div>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {sets.map((set) => (
            <li
              key={set.id}
              className="flex items-center justify-between gap-4 rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5"
            >
              <div className="min-w-0">
                <h2 className="truncate text-base font-bold text-white">{set.title}</h2>
                <p className="mt-1 text-xs text-slate-400">
                  {t('cardsCount', { count: set.cardCount })} ·{' '}
                  {t('mastery', { percent: set.masteryPercentage })}
                </p>
              </div>
              <Link
                href={`/${locale}/self-study/vocabulary`}
                className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl border border-[#0EA5E9]/30 bg-[#0EA5E9]/10 px-4 py-2 text-xs font-semibold text-[#38BDF8] transition-colors hover:bg-[#0EA5E9]/20"
              >
                <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('startReview')}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
