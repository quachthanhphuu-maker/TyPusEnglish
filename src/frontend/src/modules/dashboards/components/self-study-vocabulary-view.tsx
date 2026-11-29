'use client';

import * as React from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { BookOpen, Layers, Search } from 'lucide-react';
import type { VocabularySetDTO } from '@/types';
import { formatStudentDateTime } from '../lib/student-helpers';

export function SelfStudyVocabularyView({
  locale,
  sets,
}: {
  locale: 'vi' | 'en';
  sets: VocabularySetDTO[];
}) {
  const t = useTranslations('selfStudy');
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get('q') ?? '';
  const [query, setQuery] = React.useState(initialQuery);

  React.useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);

  const normalized = query.trim().toLowerCase();
  const filtered = normalized
    ? sets.filter((set) => set.title.toLowerCase().includes(normalized))
    : sets;

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4 sm:p-5">
        <div className="relative w-full sm:max-w-md">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
          />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t('searchPlaceholder')}
            aria-label={t('searchPlaceholder')}
            className="h-11 w-full rounded-xl border border-[#243244] bg-[#0E1722] pl-9 pr-3 text-xs text-white placeholder:text-slate-400 outline-none focus:border-[#0EA5E9] focus:ring-1 focus:ring-[#0EA5E9]"
          />
        </div>
      </div>

      {sets.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#334155] bg-[#131E2B] p-8 text-center">
          <BookOpen aria-hidden="true" className="mx-auto h-8 w-8 text-slate-400" />
          <p className="mt-3 text-sm font-semibold text-white">{t('mySets')}</p>
          <p className="mt-1 text-xs text-slate-400">{t('noSets')}</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#334155] bg-[#131E2B] p-8 text-center">
          <BookOpen aria-hidden="true" className="mx-auto h-8 w-8 text-slate-400" />
          <p className="mt-3 text-sm font-semibold text-white">{t('noSetsFiltered')}</p>
        </div>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {filtered.map((set) => (
            <li
              key={set.id}
              className="flex flex-col justify-between rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full border border-[#243244] bg-[#0E1722] px-3 py-1 text-[11px] font-semibold text-slate-300">
                    {t('cardsCount', { count: set.cardCount })}
                  </span>
                  <span className="rounded-full bg-emerald-400/10 px-3 py-1 text-[11px] font-semibold text-emerald-300">
                    {t('mastery', { percent: set.masteryPercentage })}
                  </span>
                </div>
                <h2 className="mt-4 text-base font-bold text-white">{set.title}</h2>
                <p className="mt-1 text-xs text-slate-400">
                  {set.lastReviewedAt
                    ? t('lastReviewed', { date: formatStudentDateTime(set.lastReviewedAt, locale) })
                    : t('neverReviewed')}
                </p>
              </div>

              <div className="mt-5 border-t border-[#1E293B] pt-4">
                <Link
                  href={`/${locale}/self-study/flashcards`}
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
    </div>
  );
}
