'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  AlertCircle,
  AlertTriangle,
  BookOpen,
  Calendar,
  CalendarDays,
  CalendarOff,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Globe,
  Lock,
  MapPin,
  Plus,
  Repeat,
  Trash2,
  X,
} from 'lucide-react';
import {
  LESSON_STATUSES,
  type CalendarViewMode,
  type LessonErrorCode,
  type LessonRescheduleRequestDTO,
  type LessonSeriesDTO,
  type ScheduleConflictDTO,
  type TutorCalendarBundleDTO,
  type TutorHolidayDTO,
  type TutorLessonSummaryDTO,
} from '@/modules/lessons/contracts/lesson-contract';
import type { TutorClassSummaryDTO } from '@/types';
import {
  createTutorHolidayAction,
  deactivateLessonSeriesAction,
  deleteTutorHolidayAction,
  resolveRescheduleRequestAction,
} from '@/modules/lessons/actions';
import {
  KNOWN_LESSON_ERRORS,
  findHolidaysForDate,
  formatDateTimeShort,
  formatTimeRange,
  getMonthGridDates,
  getWeekDates,
  isSafeMeetingUrl,
  shiftAnchorDate,
  toDateKey,
} from './_components/calendar-utils';
import { CreateLessonModal } from './_components/create-lesson-modal';

interface TutorScheduleClientProps {
  locale: 'vi' | 'en';
  initialBundle: TutorCalendarBundleDTO;
  classes: TutorClassSummaryDTO[];
  initialSeries: LessonSeriesDTO[];
  initialRescheduleRequests: LessonRescheduleRequestDTO[];
  initialDateKey?: string;
}

const STATUS_BADGE_MAP: Record<string, string> = {
  SCHEDULED: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  COMPLETED: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  CANCELLED: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  POSTPONED: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
};

export function TutorScheduleClient({
  locale,
  initialBundle,
  classes,
  initialSeries,
  initialRescheduleRequests,
  initialDateKey,
}: TutorScheduleClientProps) {
  const router = useRouter();
  const t = useTranslations('lessons');
  const tSched = useTranslations('lessons.schedule');
  const tHol = useTranslations('lessons.schedule.holidays');
  const tResched = useTranslations('lessons.schedule.reschedule');
  const tSeries = useTranslations('lessons.schedule.series');

  const [lessons, setLessons] = React.useState<TutorLessonSummaryDTO[]>(
    initialBundle.lessons,
  );
  const [holidays, setHolidays] = React.useState<TutorHolidayDTO[]>(
    initialBundle.holidays,
  );
  const [seriesList, setSeriesList] = React.useState<LessonSeriesDTO[]>(initialSeries);
  const [rescheduleRequests, setRescheduleRequests] = React.useState<
    LessonRescheduleRequestDTO[]
  >(initialRescheduleRequests);

  const [viewMode, setViewMode] = React.useState<CalendarViewMode>('WEEK');
  const [anchorDateKey, setAnchorDateKey] = React.useState<string>(
    () => initialDateKey ?? toDateKey(new Date()),
  );
  const [classFilter, setClassFilter] = React.useState<string>('ALL');
  const [statusFilter, setStatusFilter] = React.useState<string>('ALL');

  // Modals / Drawers
  const [createOpen, setCreateOpen] = React.useState(false);
  const [holidaysOpen, setHolidaysOpen] = React.useState(false);
  const [rescheduleOpen, setRescheduleOpen] = React.useState(false);
  const [seriesOpen, setSeriesOpen] = React.useState(false);

  // Holiday form state
  const [holidayTitle, setHolidayTitle] = React.useState('');
  const [holidayStart, setHolidayStart] = React.useState(anchorDateKey);
  const [holidayEnd, setHolidayEnd] = React.useState(anchorDateKey);
  const [holidayYearly, setHolidayYearly] = React.useState(false);
  const [holidayNotes, setHolidayNotes] = React.useState('');

  // Reschedule resolution state
  const [responseNotes, setResponseNotes] = React.useState<Record<string, string>>({});
  const [rescheduleConflicts, setRescheduleConflicts] = React.useState<
    Record<string, ScheduleConflictDTO[]>
  >({});
  const [rescheduleOverride, setRescheduleOverride] = React.useState<
    Record<string, boolean>
  >({});

  const [busy, setBusy] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const translateErr = (code?: string | null) => {
    if (code && (KNOWN_LESSON_ERRORS as readonly string[]).includes(code)) {
      return t(`errors.${code as LessonErrorCode}`);
    }
    return t('errors.INTERNAL_ERROR');
  };

  const filteredLessons = React.useMemo(() => {
    return lessons
      .filter((l) => {
        if (classFilter !== 'ALL' && l.classId !== classFilter) return false;
        if (statusFilter !== 'ALL' && l.status !== statusFilter) return false;
        return true;
      })
      .sort(
        (a, b) =>
          new Date(a.scheduledStartAt).getTime() -
          new Date(b.scheduledStartAt).getTime(),
      );
  }, [lessons, classFilter, statusFilter]);

  const lessonsByDay = React.useMemo(() => {
    const map: Record<string, TutorLessonSummaryDTO[]> = {};
    for (const l of filteredLessons) {
      const key = toDateKey(new Date(l.scheduledStartAt), l.timezone || 'Asia/Ho_Chi_Minh');
      if (!map[key]) map[key] = [];
      map[key].push(l);
    }
    return map;
  }, [filteredLessons]);

  const visibleDateKeys = React.useMemo(() => {
    if (viewMode === 'DAY') return [anchorDateKey];
    if (viewMode === 'WEEK') return getWeekDates(anchorDateKey);
    return getMonthGridDates(anchorDateKey);
  }, [viewMode, anchorDateKey]);

  const pendingRescheduleCount = rescheduleRequests.filter(
    (r) => r.status === 'PENDING',
  ).length;

  const handleCreateHoliday = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!holidayTitle.trim() || busy) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await createTutorHolidayAction({
        title: holidayTitle.trim(),
        startDate: holidayStart,
        endDate: holidayEnd,
        isRecurringYearly: holidayYearly,
        notes: holidayNotes.trim() || null,
      });
      if (res.success) {
        setHolidays((prev) => [...prev, res.data]);
        setHolidayTitle('');
        setHolidayNotes('');
        setNotice(tHol('addedSuccess'));
      } else {
        setErrorMsg(translateErr(res.errorCode));
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteHoliday = async (holidayId: string) => {
    if (busy) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await deleteTutorHolidayAction(holidayId);
      if (res.success) {
        setHolidays((prev) => prev.filter((h) => h.id !== holidayId));
        setNotice(tHol('deletedSuccess'));
      } else {
        setErrorMsg(translateErr(res.errorCode));
      }
    } finally {
      setBusy(false);
    }
  };

  const handleResolveReschedule = async (
    requestId: string,
    action: 'APPROVE_RESCHEDULE' | 'APPROVE_AS_MAKEUP' | 'REJECT',
  ) => {
    if (busy) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await resolveRescheduleRequestAction(requestId, {
        action,
        tutorResponseNote: responseNotes[requestId]?.trim() || null,
        allowConflictOverride: Boolean(rescheduleOverride[requestId]),
      });
      if (res.success) {
        setRescheduleRequests((prev) =>
          prev.map((r) => (r.id === requestId ? res.data : r)),
        );
        setRescheduleConflicts((prev) => {
          const next = { ...prev };
          delete next[requestId];
          return next;
        });
        setNotice(tResched('resolvedSuccess'));
        router.refresh();
      } else {
        if (res.conflicts && res.conflicts.length > 0) {
          setRescheduleConflicts((prev) => ({ ...prev, [requestId]: res.conflicts! }));
        }
        setErrorMsg(translateErr(res.errorCode));
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDeactivateSeries = async (seriesId: string) => {
    if (busy) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await deactivateLessonSeriesAction(seriesId);
      if (res.success) {
        setSeriesList((prev) =>
          prev.map((s) => (s.id === seriesId ? { ...s, isActive: false } : s)),
        );
        setNotice(tSeries('deactivatedSuccess'));
        router.refresh();
      } else {
        setErrorMsg(translateErr(res.errorCode));
      }
    } finally {
      setBusy(false);
    }
  };

  const formatDayHeader = (dateKey: string) => {
    const d = new Date(`${dateKey}T12:00:00Z`);
    return new Intl.DateTimeFormat(locale === 'vi' ? 'vi-VN' : 'en-US', {
      weekday: 'short',
      day: '2-digit',
      month: '2-digit',
      timeZone: 'UTC',
    }).format(d);
  };

  const renderLessonCard = (lesson: TutorLessonSummaryDTO, compact = false) => {
    const safeMeet =
      lesson.deliveryMode === 'ONLINE' && isSafeMeetingUrl(lesson.meetingUrl);

    return (
      <div
        key={lesson.id}
        className="rounded-xl border border-[#243244] bg-[#0B131E] p-3 space-y-2 hover:border-sky-500/40 transition-colors"
      >
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <span className="font-mono text-[11px] font-bold text-sky-300">
            {formatTimeRange(lesson.scheduledStartAt, lesson.scheduledEndAt, locale, lesson.timezone)}
          </span>
          <span
            className={`rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${
              STATUS_BADGE_MAP[lesson.status] ?? 'bg-slate-800 text-slate-300'
            }`}
          >
            {t(`statuses.${lesson.status}`)}
          </span>
        </div>

        <div>
          <p className="text-xs font-bold text-white line-clamp-1">{lesson.title}</p>
          <p className="text-[11px] text-slate-400 truncate">{lesson.className}</p>
        </div>

        {!compact && (
          <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-300">
            <span className="inline-flex items-center gap-1 rounded bg-slate-800 px-1.5 py-0.5">
              {lesson.deliveryMode === 'ONLINE' ? (
                <Globe className="h-3 w-3 text-sky-400" />
              ) : (
                <MapPin className="h-3 w-3 text-amber-400" />
              )}
              <span>{t(`deliveryModes.${lesson.deliveryMode}`)}</span>
            </span>

            {lesson.occurrenceType !== 'SINGLE' && (
              <span className="rounded bg-violet-500/15 px-1.5 py-0.5 text-violet-300 font-semibold">
                {t(`occurrenceTypes.${lesson.occurrenceType}`)}
              </span>
            )}

            {lesson.hasPrivateNote && (
              <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-1.5 py-0.5 text-amber-300">
                <Lock className="h-2.5 w-2.5" />
                <span>{tSched('privateNoteBadge')}</span>
              </span>
            )}

            {lesson.pendingRescheduleCount > 0 && (
              <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-rose-300 font-semibold">
                {tSched('pendingRescheduleBadge', {
                  count: lesson.pendingRescheduleCount,
                })}
              </span>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#1E293B]">
          <Link
            href={`/${locale}/tutor/lessons/${lesson.id}`}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-400 hover:text-sky-300"
          >
            <BookOpen className="h-3 w-3" />
            <span>{tSched('openNotebook')}</span>
          </Link>

          {safeMeet && (
            <a
              href={lesson.meetingUrl!}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2 py-1 text-[10px] font-semibold text-emerald-300 hover:bg-emerald-500/25"
            >
              <span>{tSched('joinMeeting')}</span>
              <ExternalLink className="h-2.5 w-2.5" />
            </a>
          )}
        </div>
      </div>
    );
  };

  const stats = initialBundle.stats;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white font-heading">
            {tSched('pageTitle')}
          </h1>
          <p className="mt-1 text-xs text-slate-400 max-w-2xl">{tSched('pageSubtitle')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setHolidaysOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#1E293B] bg-[#131E2B] px-3 py-2 text-xs font-semibold text-slate-200 hover:text-white"
          >
            <CalendarOff className="h-3.5 w-3.5 text-amber-400" />
            <span>{tSched('holidaysBtn', { count: holidays.length })}</span>
          </button>

          <button
            type="button"
            onClick={() => setRescheduleOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#1E293B] bg-[#131E2B] px-3 py-2 text-xs font-semibold text-slate-200 hover:text-white"
          >
            <Clock className="h-3.5 w-3.5 text-rose-400" />
            <span>{tSched('rescheduleInboxBtn', { count: pendingRescheduleCount })}</span>
          </button>

          <button
            type="button"
            onClick={() => setSeriesOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#1E293B] bg-[#131E2B] px-3 py-2 text-xs font-semibold text-slate-200 hover:text-white"
          >
            <Repeat className="h-3.5 w-3.5 text-violet-400" />
            <span>
              {tSched('seriesBtn', {
                count: seriesList.filter((s) => s.isActive).length,
              })}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#0EA5E9] to-[#0284C7] px-4 py-2 text-xs font-semibold text-white shadow-lg shadow-[#0EA5E9]/20 hover:opacity-95"
          >
            <Plus className="h-4 w-4" />
            <span>{tSched('createLessonBtn')}</span>
          </button>
        </div>
      </div>

      {/* Stats Cards (05-030) */}
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4">
          <p className="text-[11px] font-semibold text-slate-400">
            {tSched('statsCompleted')}
          </p>
          <p className="mt-1 text-2xl font-bold text-white tabular-nums">
            {stats.completedLessonsCount}
          </p>
        </div>
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4">
          <p className="text-[11px] font-semibold text-slate-400">
            {tSched('statsScheduledHours')}
          </p>
          <p className="mt-1 text-2xl font-bold text-sky-300 tabular-nums">
            {t('common.hours', { hours: stats.scheduledHours })}
          </p>
        </div>
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4">
          <p className="text-[11px] font-semibold text-slate-400">
            {tSched('statsTaughtHours')}
          </p>
          <p className="mt-1 text-2xl font-bold text-emerald-300 tabular-nums">
            {t('common.hours', { hours: stats.actualTaughtHours })}
          </p>
        </div>
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4">
          <p className="text-[11px] font-semibold text-slate-400">
            {tSched('statsAttendanceRate')}
          </p>
          <p className="mt-1 text-2xl font-bold text-amber-300 tabular-nums">
            {stats.overallAttendanceRatePercent}%
          </p>
        </div>
      </div>

      {notice && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-300">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{notice}</span>
          </span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label={t('common.dismiss')}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="flex items-center justify-between rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-300"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            aria-label={t('common.dismiss')}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Calendar Controls Bar: Day/Week/Month + Filters */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4 sm:flex-row sm:items-center sm:justify-between text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-[#243244] bg-[#0B131E] p-1">
            {(
              [
                ['DAY', tSched('viewDay')],
                ['WEEK', tSched('viewWeek')],
                ['MONTH', tSched('viewMonth')],
              ] as const
            ).map(([vm, label]) => (
              <button
                key={vm}
                type="button"
                aria-pressed={viewMode === vm}
                onClick={() => setViewMode(vm)}
                className={`rounded-lg px-3 py-1.5 font-semibold transition-colors ${
                  viewMode === vm
                    ? 'bg-[#0EA5E9] text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="inline-flex items-center gap-1 rounded-xl border border-[#243244] bg-[#0B131E] p-1">
            <button
              type="button"
              aria-label={tSched('prevPeriod')}
              onClick={() =>
                setAnchorDateKey((k) => shiftAnchorDate(k, viewMode, -1))
              }
              className="rounded-lg p-1.5 text-slate-300 hover:bg-[#131E2B]"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setAnchorDateKey(toDateKey(new Date()))}
              className="rounded-lg px-2.5 py-1 font-semibold text-slate-200 hover:bg-[#131E2B]"
            >
              {tSched('today')}
            </button>
            <button
              type="button"
              aria-label={tSched('nextPeriod')}
              onClick={() =>
                setAnchorDateKey((k) => shiftAnchorDate(k, viewMode, 1))
              }
              className="rounded-lg p-1.5 text-slate-300 hover:bg-[#131E2B]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <span className="font-mono font-semibold text-sky-300 px-2">
            {anchorDateKey}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
      </div>

      {/* Calendar View Canvas */}
      {viewMode === 'DAY' && (
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E293B] pb-3">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <CalendarDays className="h-4 w-4 text-sky-400" />
              <span>{formatDayHeader(anchorDateKey)}</span>
            </h2>
            <div className="flex flex-wrap gap-1.5">
              {findHolidaysForDate(anchorDateKey, holidays).map((h) => (
                <span
                  key={h.id}
                  className="rounded-lg bg-amber-500/15 border border-amber-500/30 px-2.5 py-1 text-[11px] font-semibold text-amber-300"
                >
                  {tSched('holidayBadge', { title: h.title })}
                </span>
              ))}
            </div>
          </div>

          {(lessonsByDay[anchorDateKey] ?? []).length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#243244] p-10 text-center">
              <Calendar className="mx-auto h-8 w-8 text-slate-600 mb-2" />
              <p className="text-sm font-bold text-white">{tSched('emptyTitle')}</p>
              <p className="text-xs text-slate-400 mt-1">{tSched('emptyDescription')}</p>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {(lessonsByDay[anchorDateKey] ?? []).map((lesson) =>
                renderLessonCard(lesson),
              )}
            </div>
          )}
        </div>
      )}

      {viewMode === 'WEEK' && (
        <div className="grid gap-3 md:grid-cols-7">
          {visibleDateKeys.map((dayKey) => {
            const dayHolidays = findHolidaysForDate(dayKey, holidays);
            const dayLessons = lessonsByDay[dayKey] ?? [];
            const isToday = dayKey === toDateKey(new Date());
            return (
              <div
                key={dayKey}
                className={`rounded-2xl border p-3 space-y-2.5 min-h-[220px] ${
                  isToday
                    ? 'border-[#0EA5E9]/50 bg-[#131E2B]'
                    : 'border-[#1E293B] bg-[#131E2B]/80'
                }`}
              >
                <div className="border-b border-[#1E293B] pb-2">
                  <p
                    className={`text-xs font-bold ${
                      isToday ? 'text-sky-300' : 'text-white'
                    }`}
                  >
                    {formatDayHeader(dayKey)}
                  </p>
                  {dayHolidays.map((h) => (
                    <span
                      key={h.id}
                      className="mt-1 inline-block rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300"
                    >
                      {tSched('holidayBadge', { title: h.title })}
                    </span>
                  ))}
                </div>

                <div className="space-y-2">
                  {dayLessons.map((lesson) => renderLessonCard(lesson))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {viewMode === 'MONTH' && (
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4">
          <div className="grid grid-cols-7 gap-2 mb-2 text-center text-[11px] font-bold text-slate-400">
            {[1, 2, 3, 4, 5, 6, 0].map((w) => (
              <div key={w}>{t(`weekdays.${w}`)}</div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-2">
            {visibleDateKeys.map((dayKey) => {
              const dayHolidays = findHolidaysForDate(dayKey, holidays);
              const dayLessons = lessonsByDay[dayKey] ?? [];
              const inMonth = dayKey.slice(0, 7) === anchorDateKey.slice(0, 7);
              return (
                <div
                  key={dayKey}
                  className={`min-h-[110px] rounded-xl border p-2 space-y-1 text-[11px] ${
                    inMonth
                      ? 'border-[#243244] bg-[#0B131E]'
                      : 'border-[#1E293B]/60 bg-[#0B131E]/40 opacity-60'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setAnchorDateKey(dayKey);
                      setViewMode('DAY');
                    }}
                    className="font-mono font-bold text-slate-300 hover:text-sky-300"
                  >
                    {dayKey.slice(8)}
                  </button>
                  {dayHolidays.map((h) => (
                    <div
                      key={h.id}
                      className="truncate rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] text-amber-300"
                    >
                      {h.title}
                    </div>
                  ))}
                  {dayLessons.slice(0, 3).map((lesson) => (
                    <Link
                      key={lesson.id}
                      href={`/${locale}/tutor/lessons/${lesson.id}`}
                      className="block truncate rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-sky-200 hover:bg-sky-500/25"
                    >
                      {lesson.title}
                    </Link>
                  ))}
                  {dayLessons.length > 3 && (
                    <p className="text-[10px] text-slate-400">
                      +{dayLessons.length - 3}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Create Lesson Modal */}
      {createOpen && (
        <CreateLessonModal
          locale={locale}
          classes={classes}
          existingLessons={lessons}
          defaultDateKey={anchorDateKey}
          onCreatedLesson={(created) => {
            setLessons((prev) => [...prev, created]);
            setCreateOpen(false);
            setNotice(tSched('modal.createdSingleSuccess'));
            router.refresh();
          }}
          onCreatedSeries={(created) => {
            setSeriesList((prev) => [created, ...prev]);
            setCreateOpen(false);
            setNotice(
              tSched('modal.createdSeriesSuccess', {
                count: created.generatedCount,
                skipped: created.skippedHolidayCount,
              }),
            );
            router.refresh();
          }}
          onClose={() => setCreateOpen(false)}
        />
      )}

      {/* Holidays Drawer */}
      {holidaysOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm">
          <div className="h-full w-full max-w-md border-l border-[#1E293B] bg-[#131E2B] p-6 shadow-2xl overflow-y-auto space-y-5 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-[#1E293B]">
              <h3 className="text-sm font-bold text-white">{tHol('drawerTitle')}</h3>
              <button
                type="button"
                onClick={() => setHolidaysOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={handleCreateHoliday}
              className="rounded-xl border border-[#243244] bg-[#0B131E] p-4 space-y-3"
            >
              <p className="font-bold text-white">{tHol('addTitle')}</p>
              <div>
                <label className="text-slate-300 font-semibold">{tHol('titleLabel')}</label>
                <input
                  type="text"
                  required
                  value={holidayTitle}
                  onChange={(e) => setHolidayTitle(e.target.value)}
                  placeholder={tHol('titlePlaceholder')}
                  className="mt-1 h-8 w-full rounded-lg border border-[#1E293B] bg-[#131E2B] px-2.5 text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-slate-300 font-semibold">
                    {tHol('startDateLabel')}
                  </label>
                  <input
                    type="date"
                    required
                    value={holidayStart}
                    onChange={(e) => setHolidayStart(e.target.value)}
                    className="mt-1 h-8 w-full rounded-lg border border-[#1E293B] bg-[#131E2B] px-2 text-white"
                  />
                </div>
                <div>
                  <label className="text-slate-300 font-semibold">
                    {tHol('endDateLabel')}
                  </label>
                  <input
                    type="date"
                    required
                    value={holidayEnd}
                    onChange={(e) => setHolidayEnd(e.target.value)}
                    className="mt-1 h-8 w-full rounded-lg border border-[#1E293B] bg-[#131E2B] px-2 text-white"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={holidayYearly}
                  onChange={(e) => setHolidayYearly(e.target.checked)}
                />
                <span>{tHol('recurringYearlyLabel')}</span>
              </label>
              <div>
                <label className="text-slate-300 font-semibold">{tHol('notesLabel')}</label>
                <input
                  type="text"
                  value={holidayNotes}
                  onChange={(e) => setHolidayNotes(e.target.value)}
                  className="mt-1 h-8 w-full rounded-lg border border-[#1E293B] bg-[#131E2B] px-2.5 text-white"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-xl bg-[#0EA5E9] py-2 font-semibold text-white"
              >
                {t('common.create')}
              </button>
            </form>

            <div className="space-y-2">
              {holidays.length === 0 ? (
                <p className="text-slate-400 text-center py-6">{tHol('emptyHolidays')}</p>
              ) : (
                holidays.map((h) => (
                  <div
                    key={h.id}
                    className="flex items-center justify-between rounded-xl border border-[#243244] bg-[#0B131E] p-3"
                  >
                    <div>
                      <p className="font-bold text-white">{h.title}</p>
                      <p className="text-slate-400 mt-0.5">
                        {h.startDate} → {h.endDate}
                        {h.isRecurringYearly && (
                          <span className="ml-2 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] text-amber-300">
                            {tHol('yearlyBadge')}
                          </span>
                        )}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      aria-label={t('common.delete')}
                      onClick={() => handleDeleteHoliday(h.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Reschedule Requests Drawer (05-005) */}
      {rescheduleOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm">
          <div className="h-full w-full max-w-lg border-l border-[#1E293B] bg-[#131E2B] p-6 shadow-2xl overflow-y-auto space-y-4 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-[#1E293B]">
              <h3 className="text-sm font-bold text-white">{tResched('drawerTitle')}</h3>
              <button
                type="button"
                onClick={() => setRescheduleOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {rescheduleRequests.length === 0 ? (
              <p className="text-slate-400 text-center py-8">{tResched('emptyRequests')}</p>
            ) : (
              <div className="space-y-3">
                {rescheduleRequests.map((req) => {
                  const reqConflicts = rescheduleConflicts[req.id] ?? [];
                  return (
                    <div
                      key={req.id}
                      className="rounded-xl border border-[#243244] bg-[#0B131E] p-4 space-y-2.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-white">
                          {req.requestedByName} — {req.lessonTitle}
                        </span>
                        <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-sky-300">
                          {t(`rescheduleStatuses.${req.status}`)}
                        </span>
                      </div>
                      <p className="text-slate-400">{req.className}</p>
                      <p className="text-slate-300">
                        {tResched('currentTime', {
                          time: formatDateTimeShort(req.currentStartAt, locale),
                        })}
                      </p>
                      <p className="text-sky-300 font-semibold">
                        {tResched('proposedTime', {
                          time: formatDateTimeShort(req.proposedStartAt, locale),
                        })}
                      </p>
                      <p className="text-slate-300">
                        {tResched('reasonLabel', { reason: req.reason })}
                      </p>

                      {reqConflicts.length > 0 && (
                        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5 space-y-1.5 text-amber-200">
                          <div className="flex items-center gap-1.5 font-semibold">
                            <AlertTriangle className="h-3.5 w-3.5" />
                            <span>
                              {tSched('conflictBannerTitle', {
                                count: reqConflicts.length,
                              })}
                            </span>
                          </div>
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(rescheduleOverride[req.id])}
                              onChange={(e) =>
                                setRescheduleOverride((prev) => ({
                                  ...prev,
                                  [req.id]: e.target.checked,
                                }))
                              }
                            />
                            <span>{tSched('conflictOverrideCheckbox')}</span>
                          </label>
                        </div>
                      )}

                      {req.status === 'PENDING' && (
                        <div className="space-y-2 pt-2 border-t border-[#1E293B]">
                          <input
                            type="text"
                            value={responseNotes[req.id] ?? ''}
                            onChange={(e) =>
                              setResponseNotes((prev) => ({
                                ...prev,
                                [req.id]: e.target.value,
                              }))
                            }
                            placeholder={tResched('responseNotePlaceholder')}
                            className="h-8 w-full rounded-lg border border-[#1E293B] bg-[#131E2B] px-2.5 text-white"
                          />
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                handleResolveReschedule(req.id, 'APPROVE_RESCHEDULE')
                              }
                              className="rounded-lg bg-emerald-600 px-2.5 py-1.5 font-semibold text-white hover:bg-emerald-500"
                            >
                              {tResched('approveReschedule')}
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                handleResolveReschedule(req.id, 'APPROVE_AS_MAKEUP')
                              }
                              className="rounded-lg bg-sky-600 px-2.5 py-1.5 font-semibold text-white hover:bg-sky-500"
                            >
                              {tResched('approveMakeup')}
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleResolveReschedule(req.id, 'REJECT')}
                              className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1.5 font-semibold text-rose-300"
                            >
                              {tResched('rejectBtn')}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Recurring Series Drawer */}
      {seriesOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm">
          <div className="h-full w-full max-w-md border-l border-[#1E293B] bg-[#131E2B] p-6 shadow-2xl overflow-y-auto space-y-4 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-[#1E293B]">
              <h3 className="text-sm font-bold text-white">{tSeries('drawerTitle')}</h3>
              <button
                type="button"
                onClick={() => setSeriesOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {seriesList.length === 0 ? (
              <p className="text-slate-400 text-center py-8">{tSeries('emptySeries')}</p>
            ) : (
              <div className="space-y-3">
                {seriesList.map((sr) => (
                  <div
                    key={sr.id}
                    className="rounded-xl border border-[#243244] bg-[#0B131E] p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-white">{sr.title}</span>
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                          sr.isActive
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {sr.isActive ? tSeries('activeBadge') : tSeries('inactiveBadge')}
                      </span>
                    </div>
                    <p className="text-slate-400">{sr.className}</p>
                    <p className="text-slate-300">
                      {sr.daysOfWeek.map((d) => t(`weekdays.${d}`)).join(', ')} ·{' '}
                      {sr.startTimeLocal} ({sr.durationMinutes}m)
                    </p>
                    <p className="text-slate-400">
                      {sr.seriesStartDate} → {sr.seriesEndDate}
                    </p>
                    {sr.isActive && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleDeactivateSeries(sr.id)}
                        className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1 font-semibold text-rose-300"
                      >
                        {tSeries('deactivateBtn')}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
