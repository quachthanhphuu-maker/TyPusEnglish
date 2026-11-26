import { Suspense } from 'react';
import { getTranslations } from 'next-intl/server';
import { BookOpen } from 'lucide-react';
import { SelfStudyVocabularyView } from '@/modules/dashboards/components/self-study-vocabulary-view';
import { selfStudyService } from '@/services/api-client';

export default async function SelfStudyVocabularyPage({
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
          <BookOpen className="h-4 w-4" aria-hidden="true" />
          <span>{t('portalLabel')}</span>
        </div>
        <h1 className="mt-2 text-2xl font-extrabold text-white">{t('mySets')}</h1>
        <p className="mt-1 text-sm text-slate-400">{t('setsDescription')}</p>
      </header>

      <Suspense
        fallback={
          <div className="h-40 animate-pulse rounded-2xl border border-[#1E293B] bg-[#131E2B]" />
        }
      >
        <SelfStudyVocabularyView locale={locale} sets={sets} />
      </Suspense>
    </div>
  );
}
