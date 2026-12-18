'use client';

import * as React from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import {
  BookOpen,
  Calendar,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  FileText,
  Globe,
  MapPin,
  RefreshCw,
  X,
} from 'lucide-react';
import type {
  CalendarViewMode,
  LessonErrorCode,
  StudentLessonItemDTO,
} from '@/modules/lessons/contracts/lesson-contract';
import { createRescheduleRequestAction } from '@/modules/lessons/actions';
import {
  KNOWN_LESSON_ERRORS,
  formatDateTimeShort,
  formatTimeRange,
  getMonthGridDates,
  getWeekDates,
  isSafeMeetingUrl,
  shiftAnchorDate,
  toDateKey,
} from '../../tutor/schedule/_components/calendar-utils';

interface StudentScheduleClientProps {
  locale: 'vi' | 'en';
  initialLessons: StudentLessonItemDTO[];
  initialDateKey?: string;
}

const STATUS_BADGE_MAP: Record<string, string> = {
  SCHEDULED: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  COMPLETED: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  CANCELLED: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  POSTPONED: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
};

const ATT_BADGE_MAP: Record<string, string> = {
  PRESENT: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  LATE: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  ABSENT: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  EXCUSED: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
};

function toLocalDateTimeInputValue(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}T${hh}:${min}`;
}

export function StudentScheduleClient({
  locale,
  initialLessons,
  initialDateKey,
}: StudentScheduleClientProps) {
  const t = useTranslations('lessons');
  const tStud = useTranslations('lessons.student');
  const tSched = useTranslations('lessons.schedule');

  const [lessons, setLessons] =
    React.useState<StudentLessonItemDTO[]>(initialLessons);
  const [viewMode, setViewMode] = React.useState<CalendarViewMode>('WEEK');
  const [anchorKey, setAnchorKey] = React.useState(
    () => initialDateKey ?? toDateKey(new Date()),
  );
  const [classFilter, setClassFilter] = React.useState('ALL');
  const [notice, setNotice] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  // Reschedule Request Modal
  const [rescheduleTarget, setRescheduleTarget] =
    React.useState<StudentLessonItemDTO | null>(null);
  const [proposedStart, setProposedStart] = React.useState('');
  const [proposedEnd, setProposedEnd] = React.useState('');
  const [reason, setReason] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);

  const classOptions = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const l of lessons) {
      map.set(l.classId, l.className);
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [lessons]);

  const filteredLessons = React.useMemo(() => {
    return lessons
      .filter((l) => (classFilter === 'ALL' ? true : l.classId === classFilter))
      .sort((a, b) => a.scheduledStartAt.localeCompare(b.scheduledStartAt));
  }, [lessons, classFilter]);

  const lessonsByDate = React.useMemo(() => {
    const map = new Map<string, StudentLessonItemDTO[]>();
    for (const l of filteredLessons) {
      const key = toDateKey(new Date(l.scheduledStartAt));
      const arr = map.get(key) ?? [];
      arr.push(l);
      map.set(key, arr);
    }
    return map;
  }, [filteredLessons]);

  const weekDates = React.useMemo(() => getWeekDates(anchorKey), [anchorKey]);
  const monthGridDates = React.useMemo(
    () => getMonthGridDates(anchorKey),
    [anchorKey],
  );
  const activeMonth = anchorKey.slice(0, 7);

  const visibleLessons = React.useMemo(() => {
    if (viewMode === 'DAY') {
      return lessonsByDate.get(anchorKey) ?? [];
    }
    if (viewMode === 'WEEK') {
      const keys = new Set(weekDates);
      return filteredLessons.filter((l) =>
        keys.has(toDateKey(new Date(l.scheduledStartAt))),
      );
    }
    const keys = new Set(monthGridDates);
    return filteredLessons.filter((l) =>
      keys.has(toDateKey(new Date(l.scheduledStartAt))),
    );
  }, [viewMode, anchorKey, lessonsByDate, weekDates, monthGridDates, filteredLessons]);

  const openRescheduleModal = (lesson: StudentLessonItemDTO) => {
    setRescheduleTarget(lesson);
    const nextStart = new Date(
      new Date(lesson.scheduledStartAt).getTime() + 24 * 60 * 60 * 1000,
    );
    const nextEnd = new Date(
      new Date(lesson.scheduledEndAt).getTime() + 24 * 60 * 60 * 1000,
    );
    setProposedStart(toLocalDateTimeInputValue(nextStart.toISOString()));
    setProposedEnd(toLocalDateTimeInputValue(nextEnd.toISOString()));
    setReason('');
    setErrorMsg(null);
  };

  const handleSubmitReschedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rescheduleTarget) return;
    setSubmitting(true);
    setErrorMsg(null);

    const startDate = new Date(proposedStart);
    const endDate = new Date(proposedEnd);
    if (
      Number.isNaN(startDate.getTime()) ||
      Number.isNaN(endDate.getTime()) ||
      endDate <= startDate
    ) {
      setErrorMsg(t('errors.VALIDATION_ERROR'));
      setSubmitting(false);
      return;
    }

    const res = await createRescheduleRequestAction(rescheduleTarget.id, {
      proposedStartAt: startDate.toISOString(),
      proposedEndAt: endDate.toISOString(),
      reason: reason.trim(),
    });
    setSubmitting(false);

    if (!res.success) {
      const code: LessonErrorCode = KNOWN_LESSON_ERRORS.includes(res.errorCode)
        ? res.errorCode
        : 'INTERNAL_ERROR';
      setErrorMsg(t(`errors.${code}`));
      return;
    }

    setLessons((prev) =>
      prev.map((l) =>
        l.id === rescheduleTarget.id
          ? {
              ...l,
              myRescheduleRequests: [res.data, ...l.myRescheduleRequests],
            }
          : l,
      ),
    );
    setRescheduleTarget(null);
    setNotice(tStud('rescheduleSentSuccess'));
  };

  const renderStudentLessonCard = (lesson: StudentLessonItemDTO) => {
    const safeMeet = isSafeMeetingUrl(lesson.meetingUrl);
    const att = lesson.myAttendance;
    const hasPublishedFeedback =
      att !== null &&
      (att.comprehensionRating !== null ||
        att.participationRating !== null ||
        att.publishedSummaryNote !== null ||
        att.comprehensionNotes !== null ||
        att.attitudeNotes !== null ||
        att.individualTopicsToReview.length > 0);

    return (
      <article
        key={lesson.id}
        className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4 space-y-3"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${STATUS_BADGE_MAP[lesson.status] ?? 'bg-slate-800 text-slate-300 border-slate-700'}`}
              >
                {t(`statuses.${lesson.status}`)}
              </span>
              {lesson.occurrenceType !== 'SINGLE' && (
                <span className="rounded-full bg-violet-500/15 px-2 py-0.5 text-[10px] font-semibold text-violet-300">
                  {t(`occurrenceTypes.${lesson.occurrenceType}`)}
                </span>
              )}
              <span className="text-[11px] font-semibold text-sky-400">
                {lesson.className}
              </span>
            </div>
            <h2 className="mt-1.5 text-sm font-bold text-white">{lesson.title}</h2>
            <p className="mt-0.5 text-[11px] text-slate-400 flex items-center gap-1.5">
              <Clock className="h-3 w-3" />
              <span>
                {formatDateTimeShort(lesson.scheduledStartAt, locale)} •{' '}
                {formatTimeRange(
                  lesson.scheduledStartAt,
                  lesson.scheduledEndAt,
                  locale,
                )}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {safeMeet && (
              <a
                href={lesson.meetingUrl!}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-500 px-3 text-xs font-bold text-slate-950 hover:bg-emerald-400"
              >
                <Globe className="h-3.5 w-3.5" />
                <span>{tStud('joinOnline')}</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
            {lesson.status === 'SCHEDULED' && (
              <button
                type="button"
                onClick={() => openRescheduleModal(lesson)}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs font-semibold text-slate-200 hover:border-sky-500/40 hover:text-sky-300"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>{tStud('requestRescheduleBtn')}</span>
              </button>
            )}
          </div>
        </div>

        {/* Location or Online indicator */}
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-300">
          <span className="inline-flex items-center gap-1 rounded-lg bg-[#0B131E] px-2 py-1 border border-[#1E293B]">
            {lesson.deliveryMode === 'ONLINE' ? (
              <Globe className="h-3 w-3 text-sky-400" />
            ) : (
              <MapPin className="h-3 w-3 text-amber-400" />
            )}
            <span>{t(`deliveryModes.${lesson.deliveryMode}`)}</span>
          </span>
          {lesson.locationText && (
            <span className="text-slate-400">{lesson.locationText}</span>
          )}
        </div>

        {/* Taught Summary & Planned Content */}
        {(lesson.taughtSummary || lesson.plannedContent) && (
          <div className="rounded-xl border border-[#1E293B] bg-[#0B131E] p-3 space-y-1 text-xs">
            {lesson.taughtSummary && (
              <p className="text-slate-200 whitespace-pre-line">
                {lesson.taughtSummary}
              </p>
            )}
            {!lesson.taughtSummary && lesson.plannedContent && (
              <p className="text-slate-300 whitespace-pre-line">
                {lesson.plannedContent}
              </p>
            )}
          </div>
        )}

        {/* Linked Materials & Post-Lesson Homework */}
        {(lesson.attachedMaterials.length > 0 ||
          lesson.linkedAssignments.length > 0) && (
          <div className="grid gap-3 md:grid-cols-2">
            {lesson.attachedMaterials.length > 0 && (
              <div className="rounded-xl border border-[#1E293B] bg-[#0B131E] p-3 space-y-1.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                  <FileText className="h-3 w-3 text-sky-400" />
                  <span>{tStud('materialsHeading')}</span>
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {lesson.attachedMaterials.map((m) => (
                    <Link
                      key={m.materialId}
                      href={`/${locale}/student/materials/${m.materialId}`}
                      className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 text-[11px] font-semibold text-sky-300 hover:bg-sky-500/20"
                    >
                      {m.title}
                    </Link>
                  ))}
                </div>
              </div>
            )}

            {lesson.linkedAssignments.length > 0 && (
              <div className="rounded-xl border border-[#1E293B] bg-[#0B131E] p-3 space-y-1.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                  <BookOpen className="h-3 w-3 text-amber-400" />
                  <span>{tStud('assignmentsHeading')}</span>
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {lesson.linkedAssignments.map((a) => (
                    <Link
                      key={a.assignmentId}
                      href={`/${locale}/student/assignments/${a.assignmentId}`}
                      className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-semibold text-amber-300 hover:bg-amber-500/20"
                    >
                      {a.title}
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* My Attendance & Published Session Feedback (05-028 / 05-029) */}
        {att && (
          <div className="rounded-xl border border-[#1E293B] bg-[#0B131E] p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                {tStud('myAttendanceHeading')}
              </p>
              {att.status && (
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${ATT_BADGE_MAP[att.status] ?? 'bg-slate-800 text-slate-300 border-slate-700'}`}
                  >
                    {t(`attendanceStatuses.${att.status}`)}
                  </span>
                  {att.status === 'LATE' && att.lateMinutes !== null && (
                    <span className="text-[11px] text-amber-300">
                      {tStud('lateMinutesInfo', { minutes: att.lateMinutes })}
                    </span>
                  )}
                </div>
              )}
            </div>

            {att.reason && (
              <p className="text-xs text-slate-400">{att.reason}</p>
            )}

            {hasPublishedFeedback ? (
              <div className="space-y-1.5 pt-1 border-t border-[#1E293B] text-xs">
                <div className="flex flex-wrap gap-3">
                  {att.comprehensionRating !== null && (
                    <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                      {tStud('comprehensionScore', {
                        score: att.comprehensionRating,
                      })}
                    </span>
                  )}
                  {att.participationRating !== null && (
                    <span className="rounded bg-sky-500/15 px-2 py-0.5 text-[11px] font-semibold text-sky-300">
                      {tStud('participationScore', {
                        score: att.participationRating,
                      })}
                    </span>
                  )}
                </div>
                {att.publishedSummaryNote && (
                  <p className="text-slate-200 whitespace-pre-line">
                    {att.publishedSummaryNote}
                  </p>
                )}
                {att.comprehensionNotes && (
                  <p className="text-slate-300">{att.comprehensionNotes}</p>
                )}
                {att.attitudeNotes && (
                  <p className="text-slate-300">{att.attitudeNotes}</p>
                )}
                {att.individualTopicsToReview.length > 0 && (
                  <p className="text-[11px] text-amber-300">
                    {tStud('topicsToReview', {
                      topics: att.individualTopicsToReview.join(', '),
                    })}
                  </p>
                )}
              </div>
            ) : (
              <p className="text-[11px] text-slate-500 italic">
                {tStud('feedbackPending')}
              </p>
            )}
          </div>
        )}

        {/* My Reschedule Requests */}
        {lesson.myRescheduleRequests.length > 0 && (
          <div className="rounded-xl border border-[#1E293B] bg-[#0B131E] p-3 space-y-1.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              {tStud('myRequestsHeading', {
                count: lesson.myRescheduleRequests.length,
              })}
            </p>
            <div className="space-y-1.5">
              {lesson.myRescheduleRequests.map((req) => (
                <div
                  key={req.id}
                  className="flex flex-wrap items-center justify-between gap-2 text-xs rounded-lg border border-[#1E293B] bg-[#131E2B] px-2.5 py-2"
                >
                  <div>
                    <p className="text-slate-200 font-medium">
                      {formatDateTimeShort(req.proposedStartAt, locale)}
                    </p>
                    <p className="text-[11px] text-slate-400">{req.reason}</p>
                    {req.tutorResponseNote && (
                      <p className="text-[11px] text-sky-300 mt-0.5">
                        {req.tutorResponseNote}
                      </p>
                    )}
                  </div>
                  <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-200">
                    {t(`rescheduleStatuses.${req.status}`)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </article>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white font-heading">
            {tStud('pageTitle')}
          </h1>
          <p className="mt-1 text-xs text-slate-400">{tStud('pageSubtitle')}</p>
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
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            aria-label={t('common.dismiss')}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Calendar Controls */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#1E293B] bg-[#131E2B] p-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-[#243244] bg-[#0B131E] p-1">
            {(['DAY', 'WEEK', 'MONTH'] as CalendarViewMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setViewMode(mode)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  viewMode === mode
                    ? 'bg-sky-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {mode === 'DAY'
                  ? tStud('viewDay')
                  : mode === 'WEEK'
                    ? tStud('viewWeek')
                    : tStud('viewMonth')}
              </button>
            ))}
          </div>

          <div className="inline-flex items-center gap-1 rounded-xl border border-[#243244] bg-[#0B131E] p-1">
            <button
              type="button"
              onClick={() =>
                setAnchorKey((prev) => shiftAnchorDate(prev, viewMode, -1))
              }
              aria-label={tSched('prevPeriod')}
              className="rounded-lg p-1.5 text-slate-300 hover:text-white"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setAnchorKey(toDateKey(new Date()))}
              className="rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-200 hover:text-white"
            >
              {tSched('today')}
            </button>
            <button
              type="button"
              onClick={() =>
                setAnchorKey((prev) => shiftAnchorDate(prev, viewMode, 1))
              }
              aria-label={tSched('nextPeriod')}
              className="rounded-lg p-1.5 text-slate-300 hover:text-white"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <select
          value={classFilter}
          onChange={(e) => setClassFilter(e.target.value)}
          className="h-9 rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs text-white"
        >
          <option value="ALL">{tSched('filterAllClasses')}</option>
          {classOptions.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      {/* MONTH GRID SUMMARY */}
      {viewMode === 'MONTH' && (
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-3">
          <div className="grid grid-cols-7 gap-2 mb-2 text-center text-[11px] font-bold uppercase text-slate-400">
            {[1, 2, 3, 4, 5, 6, 0].map((wd) => (
              <div key={wd}>{t(`weekdays.${wd}`)}</div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-2">
            {monthGridDates.map((key) => {
              const dayLessons = lessonsByDate.get(key) ?? [];
              const inMonth = key.slice(0, 7) === activeMonth;
              const dayNum = Number(key.slice(8, 10));
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setAnchorKey(key);
                    setViewMode('DAY');
                  }}
                  className={`min-h-[82px] rounded-xl border p-2 text-left transition ${
                    inMonth
                      ? 'border-[#1E293B] bg-[#0B131E] hover:border-sky-500/40'
                      : 'border-[#1E293B]/40 bg-[#0B131E]/40 opacity-55'
                  }`}
                >
                  <p className="text-[11px] font-bold text-slate-300">
                    {dayNum}
                  </p>
                  <div className="mt-1 space-y-1">
                    {dayLessons.slice(0, 2).map((l) => (
                      <div
                        key={l.id}
                        className="truncate rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-sky-300"
                      >
                        {l.title}
                      </div>
                    ))}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* LIST OF VISIBLE LESSONS (DAY / WEEK / SELECTED MONTH) */}
      {visibleLessons.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#243244] bg-[#131E2B] p-10 text-center space-y-2">
          <CalendarDays className="mx-auto h-7 w-7 text-slate-500" />
          <p className="text-sm font-bold text-white">{tSched('emptyTitle')}</p>
          <p className="text-xs text-slate-400">{tSched('emptyDescription')}</p>
        </div>
      ) : (
        <div className="space-y-4">
          {visibleLessons.map((lesson) => renderStudentLessonCard(lesson))}
        </div>
      )}

      {/* Reschedule Request Modal (05-025) */}
      {rescheduleTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-lg rounded-2xl border border-[#1E293B] bg-[#0B131E] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#1E293B] pb-3">
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-sky-400" />
                <h2 className="text-sm font-bold text-white">
                  {tStud('rescheduleModalTitle', {
                    title: rescheduleTarget.title,
                  })}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setRescheduleTarget(null)}
                aria-label={t('common.close')}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitReschedule} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    {tStud('proposedStartLabel')}
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={proposedStart}
                    onChange={(e) => setProposedStart(e.target.value)}
                    className="h-10 w-full rounded-xl border border-[#243244] bg-[#131E2B] px-3 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    {tStud('proposedEndLabel')}
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={proposedEnd}
                    onChange={(e) => setProposedEnd(e.target.value)}
                    className="h-10 w-full rounded-xl border border-[#243244] bg-[#131E2B] px-3 text-xs text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  {tStud('reasonLabel')}
                </label>
                <textarea
                  rows={3}
                  required
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder={tStud('reasonPlaceholder')}
                  className="w-full rounded-xl border border-[#243244] bg-[#131E2B] p-3 text-xs text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRescheduleTarget(null)}
                  className="h-9 rounded-xl border border-[#243244] bg-[#131E2B] px-4 text-xs font-semibold text-slate-300 hover:text-white"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-9 rounded-xl bg-sky-500 px-4 text-xs font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
                >
                  {submitting
                    ? t('common.saving')
                    : tStud('submitRescheduleBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
