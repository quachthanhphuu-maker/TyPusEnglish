import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  GraduationCap,
  PlusCircle,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import type { StudentClassSummaryDTO } from '@/modules/classes/contracts/class-contract';
import { formatStudentDateTime } from '../lib/student-helpers';

export async function StudentClassesView({
  locale,
  basePath,
  classes,
}: {
  locale: 'vi' | 'en';
  basePath: string;
  classes: StudentClassSummaryDTO[];
}) {
  const isEn = locale === 'en';
  const [t, tClasses] = await Promise.all([
    getTranslations('student'),
    getTranslations('classes'),
  ]);

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-sky-300">
            <BookOpen className="h-4 w-4" aria-hidden="true" />
            <span>{t('portalLabel')}</span>
          </div>
          <h1 className="mt-2 text-2xl font-extrabold text-white">{t('myClasses')}</h1>
          <p className="mt-1 text-sm text-slate-400">{t('classesDescription')}</p>
        </div>

        <Link
          href={`/${locale}/invite`}
          className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#0EA5E9] px-5 py-2.5 text-xs font-bold text-white shadow-sm transition-colors hover:bg-[#0284C7]"
        >
          <PlusCircle className="h-4 w-4" aria-hidden="true" />
          <span>{t('joinClassCta')}</span>
        </Link>
      </header>

      {classes.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#334155] bg-[#131E2B] p-8 text-center">
          <GraduationCap aria-hidden="true" className="mx-auto h-8 w-8 text-slate-400" />
          <p className="mt-3 text-sm font-semibold text-white">{t('myClasses')}</p>
          <p className="mt-1 text-xs text-slate-400">{t('noClasses')}</p>
          <Link
            href={`/${locale}/invite`}
            className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0EA5E9] px-5 py-2 text-xs font-bold text-white hover:bg-[#0284C7]"
          >
            <PlusCircle className="h-4 w-4" aria-hidden="true" />
            <span>{t('joinClassCta')}</span>
          </Link>
        </div>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {classes.map((item) => {
            const subjectLabel =
              item.subjectCode === 'OTHER' && item.customSubjectLabel
                ? item.customSubjectLabel
                : tClasses(`subjects.${item.subjectCode}`);

            return (
              <li
                key={item.id}
                className="flex flex-col justify-between rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-400/10 text-violet-300">
                      <GraduationCap className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="rounded-full border border-[#243244] bg-[#0E1722] px-3 py-1 text-[11px] font-semibold text-slate-300">
                      {item.classType === 'ONE_TO_ONE'
                        ? t('classTypeOneToOne')
                        : t('classTypeSmallGroup')}
                    </span>
                  </div>

                  <h2 className="mt-4 text-base font-bold text-white">
                    {isEn ? item.nameEn ?? item.name : item.name}
                  </h2>
                  <p className="mt-1 text-xs text-slate-400">
                    {subjectLabel} · {item.gradeLevel}
                  </p>

                  <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-sky-200">
                    <UserCheck className="h-3.5 w-3.5 text-[#38BDF8]" aria-hidden="true" />
                    <span>{t('tutorByLabel', { name: item.tutorName })}</span>
                  </p>

                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-lg border border-violet-400/25 bg-violet-400/10 px-2.5 py-0.5 text-[11px] font-medium text-violet-200">
                      <Sparkles className="h-3 w-3" aria-hidden="true" />
                      {tClasses(`proficiencyLevels.${item.proficiencyLevel}`)}
                    </span>
                    {item.proficiencyTag && (
                      <span className="rounded-lg border border-[#0EA5E9]/30 bg-[#0EA5E9]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#38BDF8]">
                        {item.proficiencyTag}
                      </span>
                    )}
                  </div>

                  {item.nextLesson && (
                    <p className="mt-3 flex items-center gap-2 text-xs text-sky-300">
                      <CalendarDays className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        {t('nextLessonLabel')}:{' '}
                        {formatStudentDateTime(item.nextLesson, locale, true)}
                      </span>
                    </p>
                  )}
                </div>

                <div className="mt-5 border-t border-[#1E293B] pt-4">
                  <Link
                    href={`${basePath}/classes/${item.id}`}
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#0EA5E9]/30 bg-[#0EA5E9]/10 px-4 py-2 text-xs font-semibold text-[#38BDF8] transition-colors hover:bg-[#0EA5E9]/20"
                  >
                    <span>{t('viewClass')}</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
