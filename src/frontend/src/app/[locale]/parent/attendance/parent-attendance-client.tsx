'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import {
  Calendar,
  CalendarOff,
  CheckCircle2,
  Clock,
  ExternalLink,
  Globe,
  MapPin,
  RefreshCw,
  X,
} from 'lucide-react';
import type {
  ParentChildOverviewBundleDTO,
  ParentErrorCode,
  ParentLeaveRequestDTO,
  ParentLessonViewDTO,
} from '@/modules/parents/contracts/parent-contract';
import type { LessonRescheduleRequestDTO } from '@/modules/lessons/contracts/lesson-contract';
import {
  createParentLeaveRequestAction,
  createParentRescheduleRequestAction,
} from '@/modules/parents/actions';
import { isSafeMeetingUrl } from '../../tutor/schedule/_components/calendar-utils';
import { ParentChildSwitcher } from '../_components/parent-child-switcher';
import { ParentEmptyLinkPanel } from '../parent-overview-client';
import {
  KNOWN_PARENT_ERRORS,
  formatParentDateTime,
} from '../_components/parent-helpers';

interface ParentAttendanceClientProps {
  locale: 'vi' | 'en';
  bundle: ParentChildOverviewBundleDTO | null;
}

function toLocalDateTimeInput(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function ParentAttendanceClient({
  locale,
  bundle,
}: ParentAttendanceClientProps) {
  const t = useTranslations('parents');
  const tAtt = useTranslations('parents.portal.attendance');
  const tLessons = useTranslations('lessons');

  const [leaveRequests, setLeaveRequests] = React.useState<
    ParentLeaveRequestDTO[]
  >(bundle?.leaveRequests ?? []);
  const [rescheduleRequests, setRescheduleRequests] = React.useState<
    LessonRescheduleRequestDTO[]
  >(bundle?.rescheduleRequests ?? []);

  // Leave modal
  const [leaveTarget, setLeaveTarget] =
    React.useState<ParentLessonViewDTO | null>(null);
  const [leaveReason, setLeaveReason] = React.useState('');
  const [requestMakeup, setRequestMakeup] = React.useState(false);
  const [preferredMakeup, setPreferredMakeup] = React.useState('');

  // Reschedule modal
  const [reschedTarget, setReschedTarget] =
    React.useState<ParentLessonViewDTO | null>(null);
  const [proposedStart, setProposedStart] = React.useState('');
  const [proposedEnd, setProposedEnd] = React.useState('');
  const [reschedReason, setReschedReason] = React.useState('');

  const [submitting, setSubmitting] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  if (!bundle) {
    return <ParentEmptyLinkPanel locale={locale} />;
  }

  const child = bundle.selectedChild;

  const mapErr = (code: ParentErrorCode) => {
    const safe = KNOWN_PARENT_ERRORS.includes(code) ? code : 'INTERNAL_ERROR';
    return t(`errors.${safe}`);
  };

  const handleSubmitLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!leaveTarget) return;
    setSubmitting(true);
    setErrorMsg(null);
    const res = await createParentLeaveRequestAction({
      parentLinkId: child.parentLinkId,
      lessonId: leaveTarget.id,
      reason: leaveReason.trim(),
      requestMakeup,
      preferredMakeupTimeNote: requestMakeup
        ? preferredMakeup.trim() || null
        : null,
    });
    setSubmitting(false);

    if (!res.success) {
      setErrorMsg(mapErr(res.errorCode));
      return;
    }

    setLeaveRequests((prev) => [res.data, ...prev]);
    setLeaveTarget(null);
    setLeaveReason('');
    setRequestMakeup(false);
    setPreferredMakeup('');
    setNotice(tAtt('leaveSentSuccess'));
  };

  const handleSubmitReschedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reschedTarget) return;
    setSubmitting(true);
    setErrorMsg(null);

    const startD = new Date(proposedStart);
    const endD = new Date(proposedEnd);
    if (
      Number.isNaN(startD.getTime()) ||
      Number.isNaN(endD.getTime()) ||
      endD <= startD
    ) {
      setErrorMsg(t('errors.VALIDATION_ERROR'));
      setSubmitting(false);
      return;
    }

    const res = await createParentRescheduleRequestAction(
      child.parentLinkId,
      reschedTarget.id,
      startD.toISOString(),
      endD.toISOString(),
      reschedReason.trim(),
    );
    setSubmitting(false);

    if (!res.success) {
      setErrorMsg(mapErr(res.errorCode));
      return;
    }

    setRescheduleRequests((prev) => [res.data, ...prev]);
    setReschedTarget(null);
    setReschedReason('');
    setNotice(tAtt('rescheduleSentSuccess'));
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white font-heading">
          {tAtt('pageTitle')}
        </h1>
        <p className="mt-1 text-xs text-slate-400">{tAtt('pageSubtitle')}</p>
      </div>

      <ParentChildSwitcher
        locale={locale}
        childrenList={bundle.allLinkedChildren}
        selectedLinkId={child.parentLinkId}
        coParentsCount={bundle.coParentsCount}
        baseHref={`/${locale}/parent/attendance`}
      />

      {notice && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-300">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{notice}</span>
          </span>
          <button type="button" onClick={() => setNotice(null)} aria-label={t('common.dismiss')}>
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
          <button type="button" onClick={() => setErrorMsg(null)} aria-label={t('common.dismiss')}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Lessons List */}
      {bundle.lessons.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#243244] bg-[#131E2B] p-10 text-center space-y-2">
          <Calendar className="mx-auto h-7 w-7 text-slate-500" />
          <p className="text-xs text-slate-400">{tAtt('lessonsEmpty')}</p>
        </div>
      ) : (
        <div className="space-y-4">
          {bundle.lessons.map((lesson) => {
            const safeMeet = isSafeMeetingUrl(lesson.meetingUrl);
            const att = lesson.childAttendance;
            return (
              <article
                key={lesson.id}
                className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-sky-500/15 px-2 py-0.5 text-[10px] font-bold text-sky-300">
                        {tLessons(`statuses.${lesson.status}`)}
                      </span>
                      {lesson.occurrenceType !== 'SINGLE' && (
                        <span className="rounded-full bg-violet-500/15 px-2 py-0.5 text-[10px] font-semibold text-violet-300">
                          {tLessons(`occurrenceTypes.${lesson.occurrenceType}`)}
                        </span>
                      )}
                      {att?.status && (
                        <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                          {tLessons(`attendanceStatuses.${att.status}`)}
                        </span>
                      )}
                    </div>
                    <h2 className="mt-1.5 text-sm font-bold text-white">
                      {lesson.title}
                    </h2>
                    <p className="mt-0.5 text-[11px] text-slate-400 flex items-center gap-1.5">
                      <Clock className="h-3 w-3" />
                      <span>
                        {formatParentDateTime(lesson.scheduledStartAt, locale)} •{' '}
                        {lesson.className}
                      </span>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {safeMeet && (
                      <a
                        href={lesson.meetingUrl!}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-8 items-center gap-1 rounded-xl bg-emerald-500 px-3 text-xs font-bold text-slate-950 hover:bg-emerald-400"
                      >
                        <Globe className="h-3.5 w-3.5" />
                        <span>{tLessons('student.joinOnline')}</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                    {lesson.status === 'SCHEDULED' && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setLeaveTarget(lesson);
                            setLeaveReason('');
                            setRequestMakeup(false);
                            setPreferredMakeup('');
                          }}
                          className="inline-flex h-8 items-center gap-1 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 text-xs font-semibold text-amber-200 hover:bg-amber-500/20"
                        >
                          <CalendarOff className="h-3.5 w-3.5" />
                          <span>{tAtt('leaveBtn')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setReschedTarget(lesson);
                            setProposedStart(
                              toLocalDateTimeInput(lesson.scheduledStartAt),
                            );
                            setProposedEnd(
                              toLocalDateTimeInput(lesson.scheduledEndAt),
                            );
                            setReschedReason('');
                          }}
                          className="inline-flex h-8 items-center gap-1 rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs font-semibold text-slate-200 hover:border-sky-500/40"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          <span>{tAtt('rescheduleBtn')}</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-300">
                  <span className="inline-flex items-center gap-1 rounded bg-[#0B131E] px-2 py-0.5">
                    {lesson.deliveryMode === 'ONLINE' ? (
                      <Globe className="h-3 w-3 text-sky-400" />
                    ) : (
                      <MapPin className="h-3 w-3 text-amber-400" />
                    )}
                    <span>{tLessons(`deliveryModes.${lesson.deliveryMode}`)}</span>
                  </span>
                  {lesson.locationText && (
                    <span className="text-slate-400">{lesson.locationText}</span>
                  )}
                </div>

                {lesson.taughtSummary && (
                  <p className="rounded-xl border border-[#1E293B] bg-[#0B131E] p-3 text-xs text-slate-200">
                    {lesson.taughtSummary}
                  </p>
                )}

                {att &&
                  (att.publishedSummaryNote ||
                    att.comprehensionRating !== null ||
                    att.participationRating !== null) && (
                    <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3 space-y-1.5 text-xs">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                        {tAtt('feedbackHeading')}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {att.comprehensionRating !== null && (
                          <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                            {tAtt('comprehensionScore', {
                              score: att.comprehensionRating,
                            })}
                          </span>
                        )}
                        {att.participationRating !== null && (
                          <span className="rounded bg-sky-500/15 px-2 py-0.5 text-[11px] font-semibold text-sky-300">
                            {tAtt('participationScore', {
                              score: att.participationRating,
                            })}
                          </span>
                        )}
                      </div>
                      {att.publishedSummaryNote && (
                        <p className="text-slate-200">
                          {att.publishedSummaryNote}
                        </p>
                      )}
                    </div>
                  )}
              </article>
            );
          })}
        </div>
      )}

      {/* Leave & Reschedule History */}
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-3">
          <h2 className="text-sm font-bold text-white">
            {tAtt('leaveHistoryHeading', { count: leaveRequests.length })}
          </h2>
          {leaveRequests.map((lv) => (
            <div
              key={lv.id}
              className="rounded-xl border border-[#1E293B] bg-[#0B131E] p-3 text-xs space-y-1"
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-white">{lv.lessonTitle}</span>
                <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                  {t(`leaveStatuses.${lv.status}`)}
                </span>
              </div>
              <p className="text-slate-300">{lv.reason}</p>
              {lv.tutorResponseNote && (
                <p className="text-sky-300">{lv.tutorResponseNote}</p>
              )}
            </div>
          ))}
        </section>

        <section className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-3">
          <h2 className="text-sm font-bold text-white">
            {tAtt('rescheduleHistoryHeading', {
              count: rescheduleRequests.length,
            })}
          </h2>
          {rescheduleRequests.map((req) => (
            <div
              key={req.id}
              className="rounded-xl border border-[#1E293B] bg-[#0B131E] p-3 text-xs space-y-1"
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-white">{req.lessonTitle}</span>
                <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-sky-300">
                  {tLessons(`rescheduleStatuses.${req.status}`)}
                </span>
              </div>
              <p className="text-slate-300">{req.reason}</p>
              {req.tutorResponseNote && (
                <p className="text-sky-300">{req.tutorResponseNote}</p>
              )}
            </div>
          ))}
        </section>
      </div>

      {/* Leave Modal */}
      {leaveTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md rounded-2xl border border-[#1E293B] bg-[#0B131E] p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#1E293B] pb-3">
              <h2 className="text-sm font-bold text-white">
                {tAtt('leaveModalTitle', { lesson: leaveTarget.title })}
              </h2>
              <button type="button" onClick={() => setLeaveTarget(null)} aria-label={t('common.close')}>
                <X className="h-4 w-4 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleSubmitLeave} className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  {tAtt('leaveReasonLabel')}
                </label>
                <textarea
                  rows={3}
                  required
                  value={leaveReason}
                  onChange={(e) => setLeaveReason(e.target.value)}
                  className="w-full rounded-xl border border-[#243244] bg-[#131E2B] p-2.5 text-xs text-white"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={requestMakeup}
                  onChange={(e) => setRequestMakeup(e.target.checked)}
                />
                <span>{tAtt('requestMakeupCheckbox')}</span>
              </label>
              {requestMakeup && (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    {tAtt('makeupTimeLabel')}
                  </label>
                  <input
                    type="text"
                    value={preferredMakeup}
                    onChange={(e) => setPreferredMakeup(e.target.value)}
                    className="h-9 w-full rounded-xl border border-[#243244] bg-[#131E2B] px-3 text-xs text-white"
                  />
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setLeaveTarget(null)}
                  className="h-9 rounded-xl border border-[#243244] bg-[#131E2B] px-4 text-xs text-slate-300"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-9 rounded-xl bg-amber-500 px-4 text-xs font-bold text-slate-950"
                >
                  {submitting ? t('common.saving') : tAtt('submitLeaveBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reschedule Modal */}
      {reschedTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md rounded-2xl border border-[#1E293B] bg-[#0B131E] p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#1E293B] pb-3">
              <h2 className="text-sm font-bold text-white">
                {tAtt('rescheduleModalTitle', { lesson: reschedTarget.title })}
              </h2>
              <button type="button" onClick={() => setReschedTarget(null)} aria-label={t('common.close')}>
                <X className="h-4 w-4 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleSubmitReschedule} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    {tAtt('proposedStartLabel')}
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={proposedStart}
                    onChange={(e) => setProposedStart(e.target.value)}
                    className="h-9 w-full rounded-xl border border-[#243244] bg-[#131E2B] px-2.5 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    {tAtt('proposedEndLabel')}
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={proposedEnd}
                    onChange={(e) => setProposedEnd(e.target.value)}
                    className="h-9 w-full rounded-xl border border-[#243244] bg-[#131E2B] px-2.5 text-xs text-white"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  {tAtt('leaveReasonLabel')}
                </label>
                <textarea
                  rows={3}
                  required
                  value={reschedReason}
                  onChange={(e) => setReschedReason(e.target.value)}
                  className="w-full rounded-xl border border-[#243244] bg-[#131E2B] p-2.5 text-xs text-white"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setReschedTarget(null)}
                  className="h-9 rounded-xl border border-[#243244] bg-[#131E2B] px-4 text-xs text-slate-300"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-9 rounded-xl bg-sky-500 px-4 text-xs font-bold text-slate-950"
                >
                  {submitting
                    ? t('common.saving')
                    : tAtt('submitRescheduleBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
