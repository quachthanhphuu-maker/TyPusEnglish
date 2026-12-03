import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import {
  ArrowLeft,
  CalendarDays,
  FileText,
  GraduationCap,
  Medal,
  PlusCircle,
  ShieldAlert,
  Sparkles,
  Target,
  UserCheck,
} from 'lucide-react';
import type { StudentClassDetailDTO } from '@/modules/classes/contracts/class-contract';
import type {
  LessonSummaryDTO,
  StudentDashboardAssignmentDTO,
  StudentPublishedResultDTO,
} from '@/types';
import { formatStudentDateTime } from '../lib/student-helpers';

export async function StudentClassDetailView({
  locale,
  basePath,
  classId,
  classDetail,
  schedule,
  assignments,
  results,
}: {
  locale: 'vi' | 'en';
  basePath: string;
  classId: string;
  classDetail: StudentClassDetailDTO | null;
  schedule: LessonSummaryDTO[];
  assignments: StudentDashboardAssignmentDTO[];
  results: StudentPublishedResultDTO[];
}) {
  const isEn = locale === 'en';
  const [t, tClasses] = await Promise.all([
    getTranslations('student'),
    getTranslations('classes'),
  ]);

  if (!classDetail || classDetail.id !== classId) {
    return (
      <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-8 text-center">
        <ShieldAlert aria-hidden="true" className="mx-auto h-9 w-9 text-amber-300" />
        <h1 className="mt-4 text-lg font-bold text-white">{t('classNotFoundTitle')}</h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
          {t('classNotFoundDescription')}
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Link
            href={`${basePath}/classes`}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#243244] bg-[#0E1722] px-4 py-2 text-xs font-semibold text-slate-200 transition-colors hover:border-[#334155] hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>{t('backToClasses')}</span>
          </Link>
          <Link
            href={`/${locale}/invite`}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0EA5E9] px-4 py-2 text-xs font-bold text-white hover:bg-[#0284C7]"
          >
            <PlusCircle className="h-4 w-4" aria-hidden="true" />
            <span>{t('joinClassCta')}</span>
          </Link>
        </div>
      </div>
    );
  }

  const subjectLabel =
    classDetail.subjectCode === 'OTHER' && classDetail.customSubjectLabel
      ? classDetail.customSubjectLabel
      : tClasses(`subjects.${classDetail.subjectCode}`);

  const classLessons = schedule.filter((lesson) => lesson.classId === classDetail.id);
  const classAssignments = assignments.filter(
    (item) => item.className === classDetail.name,
  );
  const classResults = results.filter((item) => item.className === classDetail.name);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={`${basePath}/classes`}
          className="inline-flex min-h-[44px] items-center gap-2 text-xs font-semibold text-slate-400 transition-colors hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>{t('backToClasses')}</span>
        </Link>

        <Link
          href={`/${locale}/invite`}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#0EA5E9]/30 bg-[#0EA5E9]/10 px-3.5 py-2 text-xs font-semibold text-[#38BDF8] hover:bg-[#0EA5E9]/20"
        >
          <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{t('joinClassCta')}</span>
        </Link>
      </div>

      <header className="rounded-2xl border border-[#1E293B] bg-gradient-to-br from-[#152536] to-[#111A26] p-5 sm:p-7">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-400/10 px-3 py-1 text-xs font-semibold text-violet-300">
            <GraduationCap className="h-3.5 w-3.5" aria-hidden="true" />
            {subjectLabel}
          </span>
          <span className="rounded-full border border-[#243244] bg-[#0E1722] px-3 py-1 text-xs font-medium text-slate-300">
            {classDetail.gradeLevel}
          </span>
          <span className="rounded-full border border-[#243244] bg-[#0E1722] px-3 py-1 text-xs font-medium text-slate-300">
            {classDetail.classType === 'ONE_TO_ONE'
              ? t('classTypeOneToOne')
              : t('classTypeSmallGroup')}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-violet-400/25 bg-violet-400/10 px-3 py-1 text-xs font-medium text-violet-200">
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            {tClasses(`proficiencyLevels.${classDetail.proficiencyLevel}`)}
          </span>
          {classDetail.proficiencyTag && (
            <span className="rounded-full border border-[#0EA5E9]/30 bg-[#0EA5E9]/10 px-3 py-1 text-xs font-semibold text-[#38BDF8]">
              {classDetail.proficiencyTag}
            </span>
          )}
        </div>

        <h1 className="mt-3 text-2xl font-extrabold text-white sm:text-3xl">
          {isEn ? classDetail.nameEn ?? classDetail.name : classDetail.name}
        </h1>

        <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-slate-300">
          <span className="inline-flex items-center gap-1.5 font-medium text-sky-200">
            <UserCheck className="h-4 w-4 text-[#38BDF8]" aria-hidden="true" />
            {t('tutorByLabel', { name: classDetail.tutorName })}
          </span>
          <span className="text-slate-400">
            {t('timezoneLabel', { timezone: classDetail.timezone })}
          </span>
        </div>

        {classDetail.description && (
          <p className="mt-3 max-w-3xl text-sm text-slate-300">
            {classDetail.description}
          </p>
        )}
      </header>

      {/* My Learning Profile & Learning Goals Section */}
      <section className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-bold text-white">
            <Target className="h-5 w-5 text-[#38BDF8]" aria-hidden="true" />
            <span>{t('myLearningProfileTitle')}</span>
          </h2>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded-lg bg-violet-400/10 px-2.5 py-1 text-xs font-medium text-violet-200">
              {tClasses(`proficiencyLevels.${classDetail.myProfile.proficiencyLevel}`)}
            </span>
            {classDetail.myProfile.proficiencyTag && (
              <span className="rounded-lg bg-[#0EA5E9]/10 px-2.5 py-1 text-xs font-semibold text-[#38BDF8]">
                {classDetail.myProfile.proficiencyTag}
              </span>
            )}
          </div>
        </div>

        <div className="mt-3 rounded-xl border border-[#243244] bg-[#0E1722] p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            {t('learningGoalsLabel')}
          </p>
          <p className="mt-1.5 text-sm leading-6 text-slate-200">
            {classDetail.myProfile.learningGoals || t('noLearningGoals')}
          </p>
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5">
          <h2 className="flex items-center gap-2 text-base font-bold text-white">
            <CalendarDays className="h-5 w-5 text-sky-300" aria-hidden="true" />
            <span>{t('scheduleTitle')}</span>
          </h2>
          {classLessons.length === 0 ? (
            <p className="mt-4 rounded-xl border border-dashed border-[#334155] p-6 text-center text-xs text-slate-400">
              {t('noLessons')}
            </p>
          ) : (
            <ol className="mt-4 space-y-3">
              {classLessons.map((lesson) => (
                <li
                  key={lesson.id}
                  className="rounded-xl border border-[#243244] bg-[#0E1722] p-3.5"
                >
                  <time
                    dateTime={lesson.scheduledAt}
                    className="text-xs font-semibold text-sky-300"
                  >
                    {formatStudentDateTime(lesson.scheduledAt, locale, true)}
                  </time>
                  <p className="mt-1 text-sm font-medium text-white">
                    {isEn ? lesson.topicEn ?? lesson.topic : lesson.topic}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5">
          <h2 className="flex items-center gap-2 text-base font-bold text-white">
            <FileText className="h-5 w-5 text-amber-300" aria-hidden="true" />
            <span>{t('upcomingAssignments')}</span>
          </h2>
          {classAssignments.length === 0 ? (
            <p className="mt-4 rounded-xl border border-dashed border-[#334155] p-6 text-center text-xs text-slate-400">
              {t('noAssignments')}
            </p>
          ) : (
            <ul className="mt-4 space-y-3">
              {classAssignments.map((assignment) => (
                <li
                  key={assignment.id}
                  className="rounded-xl border border-[#243244] bg-[#0E1722] p-3.5"
                >
                  <p className="text-sm font-semibold text-white">
                    {isEn ? assignment.titleEn ?? assignment.title : assignment.title}
                  </p>
                  <p className="mt-2 text-xs text-slate-400">
                    {t('dueDate', {
                      date: formatStudentDateTime(assignment.dueDate, locale, true),
                    })}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5">
        <h2 className="flex items-center gap-2 text-base font-bold text-white">
          <Medal className="h-5 w-5 text-emerald-300" aria-hidden="true" />
          <span>{t('resultsTitle')}</span>
        </h2>
        {classResults.length === 0 ? (
          <p className="mt-4 rounded-xl border border-dashed border-[#334155] p-6 text-center text-xs text-slate-400">
            {t('noResults')}
          </p>
        ) : (
          <ul className="mt-4 grid gap-3 md:grid-cols-2">
            {classResults.map((result) => (
              <li
                key={result.id}
                className="rounded-xl border border-[#243244] bg-[#0E1722] p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm font-semibold text-white">
                    {isEn
                      ? result.assignmentTitleEn ?? result.assignmentTitle
                      : result.assignmentTitle}
                  </p>
                  <span className="rounded-lg bg-emerald-400/15 px-2.5 py-1 text-xs font-bold tabular-nums text-emerald-200">
                    {result.score}/10
                  </span>
                </div>
                <p className="mt-2 border-l-2 border-sky-400/40 pl-3 text-xs leading-5 text-slate-300">
                  {isEn ? result.feedbackEn ?? result.feedback : result.feedback}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
