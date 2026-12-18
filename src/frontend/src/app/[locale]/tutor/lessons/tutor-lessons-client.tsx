'use client';

import * as React from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import {
  ArrowLeft,
  BookOpen,
  Calendar,
  ExternalLink,
  Globe,
  Lock,
  MapPin,
  Search,
  Users,
} from 'lucide-react';
import {
  LESSON_STATUSES,
  type TutorLessonSummaryDTO,
} from '@/modules/lessons/contracts/lesson-contract';
import type { TutorClassSummaryDTO } from '@/types';
import {
  formatDateTimeShort,
  formatTimeRange,
  isSafeMeetingUrl,
} from '../schedule/_components/calendar-utils';

interface TutorLessonsClientProps {
  locale: 'vi' | 'en';
  initialLessons: TutorLessonSummaryDTO[];
  classes: TutorClassSummaryDTO[];
  fixedClassId?: string;
  fixedClassName?: string;
}

export function TutorLessonsClient({
  locale,
  initialLessons,
  classes,
  fixedClassId,
  fixedClassName,
}: TutorLessonsClientProps) {
  const t = useTranslations('lessons');
  const tNotebook = useTranslations('lessons.notebook');
  const tSched = useTranslations('lessons.schedule');

  const [search, setSearch] = React.useState('');
  const [classFilter, setClassFilter] = React.useState(fixedClassId ?? 'ALL');
  const [statusFilter, setStatusFilter] = React.useState('ALL');

  const filtered = React.useMemo(() => {
    return initialLessons
      .filter((l) => {
        if (classFilter !== 'ALL' && l.classId !== classFilter) return false;
        if (statusFilter !== 'ALL' && l.status !== statusFilter) return false;
        if (search.trim()) {
          const q = search.toLowerCase();
          if (
            !l.title.toLowerCase().includes(q) &&
            !l.className.toLowerCase().includes(q)
          ) {
            return false;
          }
        }
        return true;
      })
      .sort(
        (a, b) =>
          new Date(b.scheduledStartAt).getTime() -
          new Date(a.scheduledStartAt).getTime(),
      );
  }, [initialLessons, classFilter, statusFilter, search]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          {fixedClassId && (
            <Link
              href={`/${locale}/tutor/classes/${fixedClassId}`}
              className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold text-sky-400 hover:text-sky-300"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{tNotebook('backToClass')}</span>
            </Link>
          )}
          <h1 className="text-2xl font-bold tracking-tight text-white font-heading">
            {fixedClassName
              ? `${fixedClassName} — ${tNotebook('pageTitle')}`
              : tNotebook('pageTitle')}
          </h1>
          <p className="mt-1 text-xs text-slate-400 max-w-2xl">
            {fixedClassId ? tNotebook('classPageSubtitle') : tNotebook('pageSubtitle')}
          </p>
        </div>

        <Link
          href={`/${locale}/tutor/schedule`}
          className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/30 bg-sky-500/10 px-4 py-2 text-xs font-semibold text-sky-300 hover:bg-sky-500/20"
        >
          <Calendar className="h-4 w-4" />
          <span>{tNotebook('backToSchedule')}</span>
        </Link>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4 text-xs">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tNotebook('searchPlaceholder')}
            className="h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] pl-9 pr-3 text-white placeholder:text-slate-500 outline-none focus:border-[#0EA5E9]"
          />
        </div>

        {!fixedClassId && (
          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            aria-label={tSched('filterAllClasses')}
            className="h-9 rounded-xl border border-[#1E293B] bg-[#0B131E] px-2.5 text-slate-200"
          >
            <option value="ALL">{tSched('filterAllClasses')}</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        )}

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label={tSched('filterAllStatuses')}
          className="h-9 rounded-xl border border-[#1E293B] bg-[#0B131E] px-2.5 text-slate-200"
        >
          <option value="ALL">{tSched('filterAllStatuses')}</option>
          {LESSON_STATUSES.map((st) => (
            <option key={st} value={st}>
              {t(`statuses.${st}`)}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#1E293B] bg-[#131E2B]/60 p-12 text-center">
          <BookOpen className="mx-auto h-10 w-10 text-slate-600 mb-3" />
          <h3 className="text-base font-bold text-white">{tNotebook('emptyTitle')}</h3>
          <p className="mt-1 text-xs text-slate-400 max-w-md mx-auto">
            {tNotebook('emptyDescription')}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((lesson) => {
            const safeMeet =
              lesson.deliveryMode === 'ONLINE' && isSafeMeetingUrl(lesson.meetingUrl);
            return (
              <div
                key={lesson.id}
                className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between hover:border-sky-500/40 transition-colors"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-[10px]">
                    <span className="rounded bg-sky-500/15 px-2 py-0.5 font-bold text-sky-300 uppercase">
                      {t(`statuses.${lesson.status}`)}
                    </span>
                    <span className="rounded bg-slate-800 px-2 py-0.5 font-medium text-slate-300">
                      {lesson.className}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded bg-slate-800 px-2 py-0.5 text-slate-300">
                      {lesson.deliveryMode === 'ONLINE' ? (
                        <Globe className="h-3 w-3 text-sky-400" />
                      ) : (
                        <MapPin className="h-3 w-3 text-amber-400" />
                      )}
                      <span>{t(`deliveryModes.${lesson.deliveryMode}`)}</span>
                    </span>
                    {lesson.hasPrivateNote && (
                      <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-2 py-0.5 text-amber-300 font-semibold">
                        <Lock className="h-2.5 w-2.5" />
                        <span>{tSched('privateNoteBadge')}</span>
                      </span>
                    )}
                  </div>

                  <h3 className="text-sm font-bold text-white truncate">{lesson.title}</h3>

                  <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-400">
                    <span>
                      {formatDateTimeShort(lesson.scheduledStartAt, locale, lesson.timezone)} (
                      {formatTimeRange(
                        lesson.scheduledStartAt,
                        lesson.scheduledEndAt,
                        locale,
                        lesson.timezone,
                      )}
                      )
                    </span>
                    <span className="inline-flex items-center gap-1 text-emerald-300 font-semibold">
                      <Users className="h-3.5 w-3.5" />
                      <span>
                        {tNotebook('attendancePill', {
                          present: lesson.presentCount + lesson.lateCount,
                          total: lesson.totalStudents,
                        })}
                      </span>
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {safeMeet && (
                    <a
                      href={lesson.meetingUrl!}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20"
                    >
                      <span>{tSched('joinMeeting')}</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                  <Link
                    href={`/${locale}/tutor/lessons/${lesson.id}`}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#0EA5E9] px-4 py-2 text-xs font-semibold text-white shadow hover:opacity-95"
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    <span>{tSched('openNotebook')}</span>
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
