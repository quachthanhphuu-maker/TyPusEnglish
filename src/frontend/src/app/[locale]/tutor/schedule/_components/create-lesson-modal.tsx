'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import { AlertCircle, AlertTriangle, Globe, MapPin, X } from 'lucide-react';
import type {
  LessonDeliveryMode,
  LessonErrorCode,
  LessonSeriesDTO,
  ScheduleConflictDTO,
  TutorLessonSummaryDTO,
} from '@/modules/lessons/contracts/lesson-contract';
import type { TutorClassSummaryDTO } from '@/types';
import {
  createLessonAction,
  createLessonSeriesAction,
} from '@/modules/lessons/actions';
import {
  KNOWN_LESSON_ERRORS,
  formatDateTimeShort,
  toLocalDateTimeInput,
} from './calendar-utils';

interface CreateLessonModalProps {
  locale: 'vi' | 'en';
  classes: TutorClassSummaryDTO[];
  existingLessons: TutorLessonSummaryDTO[];
  defaultDateKey: string;
  onCreatedLesson: (lesson: TutorLessonSummaryDTO) => void;
  onCreatedSeries: (series: LessonSeriesDTO) => void;
  onClose: () => void;
}

export function CreateLessonModal({
  locale,
  classes,
  existingLessons,
  defaultDateKey,
  onCreatedLesson,
  onCreatedSeries,
  onClose,
}: CreateLessonModalProps) {
  const t = useTranslations('lessons');
  const tModal = useTranslations('lessons.schedule.modal');
  const tSched = useTranslations('lessons.schedule');

  const [mode, setMode] = React.useState<'SINGLE' | 'RECURRING' | 'MAKEUP'>('SINGLE');
  const [classId, setClassId] = React.useState(classes[0]?.id ?? '');
  const [title, setTitle] = React.useState('');
  const [makeupForLessonId, setMakeupForLessonId] = React.useState('');

  // Single / Makeup timing
  const [startLocal, setStartLocal] = React.useState(() =>
    toLocalDateTimeInput(`${defaultDateKey}T19:00:00`),
  );
  const [endLocal, setEndLocal] = React.useState(() =>
    toLocalDateTimeInput(`${defaultDateKey}T20:30:00`),
  );

  // Recurring series timing
  const [daysOfWeek, setDaysOfWeek] = React.useState<number[]>([1, 3, 5]);
  const [startTimeLocal, setStartTimeLocal] = React.useState('19:00');
  const [durationMinutes, setDurationMinutes] = React.useState(90);
  const [seriesStartDate, setSeriesStartDate] = React.useState(defaultDateKey);
  const [seriesEndDate, setSeriesEndDate] = React.useState(() => {
    const end = new Date(`${defaultDateKey}T12:00:00Z`);
    end.setUTCDate(end.getUTCDate() + 28);
    return end.toISOString().slice(0, 10);
  });

  // Delivery mode & content
  const [deliveryMode, setDeliveryMode] = React.useState<LessonDeliveryMode>('ONLINE');
  const [locationText, setLocationText] = React.useState('');
  const [meetingUrl, setMeetingUrl] = React.useState('');
  const [plannedContent, setPlannedContent] = React.useState('');

  // Conflict override (05-006)
  const [conflicts, setConflicts] = React.useState<ScheduleConflictDTO[]>([]);
  const [allowConflictOverride, setAllowConflictOverride] = React.useState(false);

  const [busy, setBusy] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const translateErr = (code?: string | null) => {
    if (code && (KNOWN_LESSON_ERRORS as readonly string[]).includes(code)) {
      return t(`errors.${code as LessonErrorCode}`);
    }
    return t('errors.INTERNAL_ERROR');
  };

  const toggleWeekday = (dayIdx: number) => {
    setDaysOfWeek((prev) =>
      prev.includes(dayIdx) ? prev.filter((d) => d !== dayIdx) : [...prev, dayIdx].sort(),
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!classId || !title.trim() || busy) {
      setErrorMsg(t('errors.VALIDATION_ERROR'));
      return;
    }

    setBusy(true);
    setErrorMsg(null);

    try {
      if (mode === 'RECURRING') {
        if (daysOfWeek.length === 0) {
          setErrorMsg(t('errors.VALIDATION_ERROR'));
          return;
        }
        const res = await createLessonSeriesAction({
          classId,
          title: title.trim(),
          daysOfWeek,
          startTimeLocal,
          durationMinutes: Number(durationMinutes) || 60,
          seriesStartDate,
          seriesEndDate,
          deliveryMode,
          locationText: deliveryMode === 'OFFLINE' ? locationText.trim() || null : null,
          meetingUrl: deliveryMode === 'ONLINE' ? meetingUrl.trim() || null : null,
          allowConflictOverride,
        });

        if (!res.success) {
          setConflicts(res.conflicts ?? []);
          setErrorMsg(translateErr(res.errorCode));
          return;
        }
        onCreatedSeries(res.data.series);
        return;
      }

      const startIso = new Date(startLocal).toISOString();
      const endIso = new Date(endLocal).toISOString();

      const res = await createLessonAction({
        classId,
        title: title.trim(),
        occurrenceType: mode === 'MAKEUP' ? 'MAKEUP' : 'SINGLE',
        makeupForLessonId: mode === 'MAKEUP' ? makeupForLessonId || null : null,
        scheduledStartAt: startIso,
        scheduledEndAt: endIso,
        deliveryMode,
        locationText: deliveryMode === 'OFFLINE' ? locationText.trim() || null : null,
        meetingUrl: deliveryMode === 'ONLINE' ? meetingUrl.trim() || null : null,
        plannedContent: plannedContent.trim() || null,
        allowConflictOverride,
      });

      if (!res.success) {
        setConflicts(res.conflicts ?? []);
        setErrorMsg(translateErr(res.errorCode));
        return;
      }

      onCreatedLesson(res.data);
    } finally {
      setBusy(false);
    }
  };

  const classLessonsForMakeup = existingLessons.filter((l) => l.classId === classId);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm overflow-y-auto">
      <div className="w-full max-w-2xl rounded-2xl border border-[#1E293B] bg-[#0B131E] p-6 shadow-2xl my-8 max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between pb-3 border-b border-[#1E293B]">
          <h2 className="text-base font-bold text-white">{tModal('createTitle')}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="text-slate-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4 text-xs">
          {/* Occurrence Mode Switcher */}
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                ['SINGLE', tModal('modeSingle')],
                ['RECURRING', tModal('modeRecurring')],
                ['MAKEUP', tModal('modeMakeup')],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setMode(key);
                  setConflicts([]);
                }}
                className={`rounded-xl border py-2 font-semibold transition-colors ${
                  mode === key
                    ? 'border-[#0EA5E9] bg-[#0EA5E9]/15 text-sky-300'
                    : 'border-[#1E293B] bg-[#131E2B] text-slate-400 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-rose-200"
            >
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Conflict Warning Box (05-006) */}
          {conflicts.length > 0 && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 space-y-2.5">
              <div className="flex items-center gap-2 font-bold text-amber-300">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{tSched('conflictBannerTitle', { count: conflicts.length })}</span>
              </div>
              <div className="space-y-2">
                {conflicts.map((c, idx) => (
                  <div
                    key={`${c.conflictingLessonId}-${idx}`}
                    className="rounded-lg border border-amber-500/20 bg-[#0B131E] p-2.5 text-[11px] text-amber-100"
                  >
                    <p className="font-semibold">
                      {c.conflictType === 'TUTOR_OVERLAP'
                        ? tSched('conflictTutorOverlap')
                        : tSched('conflictStudentOverlap', {
                            students: c.overlappingStudentNames.join(', '),
                          })}
                    </p>
                    <p className="text-slate-300 mt-0.5">
                      {c.className} — {c.lessonTitle} (
                      {formatDateTimeShort(c.scheduledStartAt, locale)} →{' '}
                      {formatDateTimeShort(c.scheduledEndAt, locale)})
                    </p>
                  </div>
                ))}
              </div>
              <label className="flex items-center gap-2 text-amber-200 font-semibold cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={allowConflictOverride}
                  onChange={(e) => setAllowConflictOverride(e.target.checked)}
                />
                <span>{tSched('conflictOverrideCheckbox')}</span>
              </label>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="font-semibold text-slate-300">{tModal('classLabel')}</label>
              <select
                value={classId}
                onChange={(e) => setClassId(e.target.value)}
                className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#131E2B] px-3 text-white outline-none focus:border-[#0EA5E9]"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="font-semibold text-slate-300">{tModal('titleLabel')}</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={tModal('titlePlaceholder')}
                className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#131E2B] px-3 text-white outline-none focus:border-[#0EA5E9]"
              />
            </div>
          </div>

          {mode === 'MAKEUP' && (
            <div>
              <label className="font-semibold text-slate-300">{tModal('makeupForLabel')}</label>
              <select
                value={makeupForLessonId}
                onChange={(e) => setMakeupForLessonId(e.target.value)}
                className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#131E2B] px-3 text-white outline-none focus:border-[#0EA5E9]"
              >
                <option value="">{tModal('makeupForNone')}</option>
                {classLessonsForMakeup.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.title} ({formatDateTimeShort(l.scheduledStartAt, locale)})
                  </option>
                ))}
              </select>
            </div>
          )}

          {mode === 'RECURRING' ? (
            <div className="space-y-3 rounded-xl border border-[#1E293B] bg-[#131E2B] p-4">
              <div>
                <label className="font-semibold text-slate-300 block mb-1.5">
                  {tModal('weekdaysLabel')}
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {[1, 2, 3, 4, 5, 6, 0].map((dayIdx) => {
                    const active = daysOfWeek.includes(dayIdx);
                    return (
                      <button
                        key={dayIdx}
                        type="button"
                        onClick={() => toggleWeekday(dayIdx)}
                        className={`rounded-lg border px-3 py-1.5 font-semibold ${
                          active
                            ? 'border-sky-500 bg-sky-500/20 text-sky-300'
                            : 'border-[#243244] bg-[#0B131E] text-slate-400'
                        }`}
                      >
                        {t(`weekdays.${dayIdx}`)}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-4">
                <div>
                  <label className="font-semibold text-slate-300">
                    {tModal('startTimeLocalLabel')}
                  </label>
                  <input
                    type="time"
                    required
                    value={startTimeLocal}
                    onChange={(e) => setStartTimeLocal(e.target.value)}
                    className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-2.5 text-white"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-300">
                    {tModal('durationMinutesLabel')}
                  </label>
                  <input
                    type="number"
                    min={15}
                    max={360}
                    required
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(Number(e.target.value))}
                    className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-2.5 text-white"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-300">
                    {tModal('seriesStartDateLabel')}
                  </label>
                  <input
                    type="date"
                    required
                    value={seriesStartDate}
                    onChange={(e) => setSeriesStartDate(e.target.value)}
                    className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-2.5 text-white"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-300">
                    {tModal('seriesEndDateLabel')}
                  </label>
                  <input
                    type="date"
                    required
                    value={seriesEndDate}
                    onChange={(e) => setSeriesEndDate(e.target.value)}
                    className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-2.5 text-white"
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="font-semibold text-slate-300">{tModal('startAtLabel')}</label>
                <input
                  type="datetime-local"
                  required
                  value={startLocal}
                  onChange={(e) => setStartLocal(e.target.value)}
                  className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#131E2B] px-3 text-white"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-300">{tModal('endAtLabel')}</label>
                <input
                  type="datetime-local"
                  required
                  value={endLocal}
                  onChange={(e) => setEndLocal(e.target.value)}
                  className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#131E2B] px-3 text-white"
                />
              </div>
            </div>
          )}

          {/* Delivery Mode: OFFLINE / ONLINE */}
          <div className="rounded-xl border border-[#1E293B] bg-[#131E2B] p-4 space-y-3">
            <label className="font-semibold text-slate-300 block">
              {tModal('deliveryModeLabel')}
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setDeliveryMode('OFFLINE')}
                className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 font-semibold ${
                  deliveryMode === 'OFFLINE'
                    ? 'border-sky-500 bg-sky-500/15 text-sky-300'
                    : 'border-[#243244] bg-[#0B131E] text-slate-400'
                }`}
              >
                <MapPin className="h-3.5 w-3.5" />
                <span>{t('deliveryModes.OFFLINE')}</span>
              </button>
              <button
                type="button"
                onClick={() => setDeliveryMode('ONLINE')}
                className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 font-semibold ${
                  deliveryMode === 'ONLINE'
                    ? 'border-sky-500 bg-sky-500/15 text-sky-300'
                    : 'border-[#243244] bg-[#0B131E] text-slate-400'
                }`}
              >
                <Globe className="h-3.5 w-3.5" />
                <span>{t('deliveryModes.ONLINE')}</span>
              </button>
            </div>

            {deliveryMode === 'OFFLINE' ? (
              <div>
                <label className="font-semibold text-slate-300">{tModal('locationLabel')}</label>
                <input
                  type="text"
                  value={locationText}
                  onChange={(e) => setLocationText(e.target.value)}
                  placeholder={tModal('locationPlaceholder')}
                  className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-white"
                />
              </div>
            ) : (
              <div>
                <label className="font-semibold text-slate-300">
                  {tModal('meetingUrlLabel')}
                </label>
                <input
                  type="url"
                  value={meetingUrl}
                  onChange={(e) => setMeetingUrl(e.target.value)}
                  placeholder={tModal('meetingUrlPlaceholder')}
                  className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-white"
                />
              </div>
            )}
          </div>

          {mode !== 'RECURRING' && (
            <div>
              <label className="font-semibold text-slate-300">
                {tModal('plannedContentLabel')}
              </label>
              <textarea
                rows={2}
                value={plannedContent}
                onChange={(e) => setPlannedContent(e.target.value)}
                placeholder={tModal('plannedContentPlaceholder')}
                className="mt-1 w-full rounded-xl border border-[#1E293B] bg-[#131E2B] p-2.5 text-white"
              />
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-[#1E293B]">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#1E293B] px-4 py-2 text-slate-300 hover:text-white"
            >
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-xl bg-[#0EA5E9] px-5 py-2 font-semibold text-white shadow hover:opacity-95 disabled:opacity-50"
            >
              {busy
                ? t('common.saving')
                : mode === 'RECURRING'
                  ? tModal('submitSeries')
                  : tModal('submitSingle')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
