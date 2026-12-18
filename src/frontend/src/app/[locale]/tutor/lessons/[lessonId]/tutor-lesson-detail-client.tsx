'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  AlertCircle,
  ArrowLeft,
  BellRing,
  Check,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  History,
  Lock,
  Printer,
  Save,
  ShieldAlert,
  X,
} from 'lucide-react';
import {
  ATTENDANCE_STATUSES,
  LESSON_STATUSES,
  type AttendanceHistoryItemDTO,
  type AttendanceStatus,
  type BulkUpsertAttendanceItemInput,
  type LessonDeliveryMode,
  type LessonErrorCode,
  type LessonStatus,
  type TutorLessonDetailDTO,
} from '@/modules/lessons/contracts/lesson-contract';
import type { TutorAssignmentSummaryDTO } from '@/modules/assessments/contracts/assessment-contract';
import type {
  LessonPlanDTO,
  MaterialSummaryDTO,
} from '@/modules/materials/contracts/material-contract';
import {
  recordLessonAttendanceAction,
  updateLessonAction,
} from '@/modules/lessons/actions';
import {
  KNOWN_LESSON_ERRORS,
  formatDateTimeShort,
  isSafeMeetingUrl,
  toLocalDateTimeInput,
} from '../../schedule/_components/calendar-utils';

export function TutorLessonNotFound({ locale }: { locale: 'vi' | 'en' }) {
  const tDetail = useTranslations('lessons.detail');
  return (
    <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-8 text-center">
      <ShieldAlert className="mx-auto h-10 w-10 text-amber-300" aria-hidden="true" />
      <h1 className="mt-4 text-lg font-bold text-white">{tDetail('notFoundTitle')}</h1>
      <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
        {tDetail('notFoundDescription')}
      </p>
      <Link
        href={`/${locale}/tutor/lessons`}
        className="mt-6 inline-flex h-10 items-center gap-2 rounded-xl border border-[#243244] bg-[#0B131E] px-4 text-xs font-semibold text-slate-200 hover:border-[#334155] hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>{tDetail('backToNotebook')}</span>
      </Link>
    </div>
  );
}

interface TutorLessonDetailClientProps {
  locale: 'vi' | 'en';
  initialDetail: TutorLessonDetailDTO;
  lessonPlans: LessonPlanDTO[];
  materials: MaterialSummaryDTO[];
  assignments: TutorAssignmentSummaryDTO[];
}

export function TutorLessonDetailClient({
  locale,
  initialDetail,
  lessonPlans,
  materials,
  assignments,
}: TutorLessonDetailClientProps) {
  const router = useRouter();
  const t = useTranslations('lessons');
  const tDetail = useTranslations('lessons.detail');

  const [detail, setDetail] = React.useState<TutorLessonDetailDTO>(initialDetail);

  // Lesson detail & private note fields
  const [status, setStatus] = React.useState<LessonStatus>(initialDetail.status);
  const [statusReason, setStatusReason] = React.useState(initialDetail.statusReason ?? '');
  const [deliveryMode, setDeliveryMode] = React.useState<LessonDeliveryMode>(
    initialDetail.deliveryMode,
  );
  const [locationText, setLocationText] = React.useState(initialDetail.locationText ?? '');
  const [meetingUrl, setMeetingUrl] = React.useState(initialDetail.meetingUrl ?? '');
  const [actualStartedAt, setActualStartedAt] = React.useState(
    toLocalDateTimeInput(initialDetail.actualStartedAt),
  );
  const [actualEndedAt, setActualEndedAt] = React.useState(
    toLocalDateTimeInput(initialDetail.actualEndedAt),
  );
  const [objectivesText, setObjectivesText] = React.useState(
    initialDetail.objectives.join('\n'),
  );
  const [plannedContent, setPlannedContent] = React.useState(
    initialDetail.plannedContent ?? '',
  );
  const [taughtSummary, setTaughtSummary] = React.useState(
    initialDetail.taughtSummary ?? '',
  );
  const [topicsText, setTopicsText] = React.useState(
    initialDetail.topicsToReview.join(', '),
  );
  const [lessonPlanId, setLessonPlanId] = React.useState(
    initialDetail.lessonPlanId ?? '',
  );
  const [attachedMaterialIds, setAttachedMaterialIds] = React.useState<string[]>(
    initialDetail.attachedMaterials.map((m) => m.materialId),
  );
  const [linkedAssignmentIds, setLinkedAssignmentIds] = React.useState<string[]>(
    initialDetail.linkedAssignments.map((a) => a.assignmentId),
  );

  // Strictly Private Tutor Notes (05-017)
  const [privateNote, setPrivateNote] = React.useState(initialDetail.privateNote ?? '');
  const [privateFollowUp, setPrivateFollowUp] = React.useState(
    initialDetail.privateFollowUp ?? '',
  );

  // Bulk Attendance + Per-Student Feedback State (05-018..029)
  const [attendanceDrafts, setAttendanceDrafts] = React.useState<
    Record<
      string,
      {
        status: AttendanceStatus;
        lateMinutes: string;
        reason: string;
        comprehensionRating: string;
        participationRating: string;
        comprehensionNotes: string;
        attitudeNotes: string;
        individualTopics: string;
        parentSummaryNote: string;
        publishFeedback: boolean;
      }
    >
  >(() => {
    const map: Record<string, any> = {};
    for (const row of initialDetail.rosterAttendance) {
      map[row.enrollmentId] = {
        status: row.status ?? 'PRESENT',
        lateMinutes: row.lateMinutes !== null ? String(row.lateMinutes) : '',
        reason: row.reason ?? '',
        comprehensionRating:
          row.comprehensionRating !== null ? String(row.comprehensionRating) : '',
        participationRating:
          row.participationRating !== null ? String(row.participationRating) : '',
        comprehensionNotes: row.comprehensionNotes ?? '',
        attitudeNotes: row.attitudeNotes ?? '',
        individualTopics: row.individualTopicsToReview.join(', '),
        parentSummaryNote: row.parentSummaryNote ?? '',
        publishFeedback: row.isFeedbackPublished,
      };
    }
    return map;
  });

  const [markLessonCompleted, setMarkLessonCompleted] = React.useState(
    initialDetail.status === 'COMPLETED',
  );
  const [historyModal, setHistoryModal] = React.useState<{
    studentName: string;
    items: AttendanceHistoryItemDTO[];
  } | null>(null);

  const [busy, setBusy] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const translateErr = (code?: string | null) => {
    if (code && (KNOWN_LESSON_ERRORS as readonly string[]).includes(code)) {
      return t(`errors.${code as LessonErrorCode}`);
    }
    return t('errors.INTERNAL_ERROR');
  };

  const handleSaveDetails = async () => {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    setErrorMsg(null);
    try {
      const res = await updateLessonAction(detail.id, {
        status,
        statusReason: statusReason.trim() || null,
        deliveryMode,
        locationText: deliveryMode === 'OFFLINE' ? locationText.trim() || null : null,
        meetingUrl: deliveryMode === 'ONLINE' ? meetingUrl.trim() || null : null,
        actualStartedAt: actualStartedAt ? new Date(actualStartedAt).toISOString() : null,
        actualEndedAt: actualEndedAt ? new Date(actualEndedAt).toISOString() : null,
        objectives: objectivesText
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean),
        plannedContent: plannedContent.trim() || null,
        taughtSummary: taughtSummary.trim() || null,
        topicsToReview: topicsText
          .split(',')
          .map((tItem) => tItem.trim())
          .filter(Boolean),
        lessonPlanId: lessonPlanId || null,
        attachedMaterialIds,
        linkedAssignmentIds,
        privateNote: privateNote.trim() || null,
        privateFollowUp: privateFollowUp.trim() || null,
      });

      if (res.success) {
        setDetail(res.data);
        setNotice(tDetail('savedDetailsSuccess'));
        router.refresh();
      } else {
        setErrorMsg(translateErr(res.errorCode));
      }
    } finally {
      setBusy(false);
    }
  };

  const handleMarkAllPresent = () => {
    setAttendanceDrafts((prev) => {
      const next = { ...prev };
      for (const enrollmentId of Object.keys(next)) {
        next[enrollmentId] = {
          ...next[enrollmentId],
          status: 'PRESENT',
          lateMinutes: '',
        };
      }
      return next;
    });
  };

  const handleSaveAttendance = async () => {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    setErrorMsg(null);

    const items: BulkUpsertAttendanceItemInput[] = detail.rosterAttendance.map((row) => {
      const draft = attendanceDrafts[row.enrollmentId];
      return {
        enrollmentId: row.enrollmentId,
        status: draft?.status ?? 'PRESENT',
        lateMinutes:
          draft?.status === 'LATE' && draft.lateMinutes !== ''
            ? Number(draft.lateMinutes)
            : null,
        reason: draft?.reason.trim() || null,
        comprehensionRating:
          draft?.comprehensionRating ? Number(draft.comprehensionRating) : null,
        comprehensionNotes: draft?.comprehensionNotes.trim() || null,
        participationRating:
          draft?.participationRating ? Number(draft.participationRating) : null,
        attitudeNotes: draft?.attitudeNotes.trim() || null,
        individualTopicsToReview: (draft?.individualTopics ?? '')
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean),
        parentSummaryNote: draft?.parentSummaryNote.trim() || null,
        publishFeedback: Boolean(draft?.publishFeedback),
      };
    });

    try {
      const res = await recordLessonAttendanceAction(detail.id, {
        taughtSummary: taughtSummary.trim() || null,
        topicsToReview: topicsText
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean),
        markLessonCompleted,
        actualStartedAt: actualStartedAt ? new Date(actualStartedAt).toISOString() : null,
        actualEndedAt: actualEndedAt ? new Date(actualEndedAt).toISOString() : null,
        items,
      });

      if (res.success) {
        setDetail(res.data);
        setStatus(res.data.status);
        setNotice(tDetail('savedAttendanceSuccess'));
        router.refresh();
      } else {
        setErrorMsg(translateErr(res.errorCode));
      }
    } finally {
      setBusy(false);
    }
  };

  const classAssignments = assignments.filter((a) => a.classId === detail.classId);
  const safeMeet = deliveryMode === 'ONLINE' && isSafeMeetingUrl(meetingUrl);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between print:hidden">
        <div className="flex items-start gap-3">
          <Link
            href={`/${locale}/tutor/lessons`}
            aria-label={tDetail('backToNotebook')}
            className="mt-0.5 inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#1E293B] bg-[#131E2B] text-slate-400 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <span className="rounded bg-sky-500/15 px-2 py-0.5 font-bold text-sky-300 uppercase">
                {t(`statuses.${detail.status}`)}
              </span>
              <span className="rounded bg-slate-800 px-2 py-0.5 text-slate-300">
                {detail.className}
              </span>
              <span className="text-slate-400">
                {formatDateTimeShort(detail.scheduledStartAt, locale, detail.timezone)}
              </span>
            </div>
            <h1 className="text-xl font-bold text-white mt-1 font-heading">
              {detail.title}
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {safeMeet && (
            <a
              href={meetingUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20"
            >
              <span>{tDetail('joinOnlineBtn')}</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}

          <button
            type="button"
            onClick={() => typeof window !== 'undefined' && window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#243244] bg-[#131E2B] px-3 py-2 text-xs font-semibold text-slate-200 hover:text-white"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>{t('common.print')}</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={handleSaveDetails}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0EA5E9] px-4 py-2 text-xs font-semibold text-white shadow hover:opacity-95 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            <span>{busy ? t('common.saving') : tDetail('saveDetailsBtn')}</span>
          </button>
        </div>
      </div>

      {notice && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-300 print:hidden">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{notice}</span>
          </span>
          <button type="button" onClick={() => setNotice(null)}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="flex items-center justify-between rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-300 print:hidden"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </span>
          <button type="button" onClick={() => setErrorMsg(null)}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Section 1: Lesson Status, Timing & Resources + Private Notes */}
      <div className="grid gap-6 lg:grid-cols-3 text-xs">
        <div className="lg:col-span-2 space-y-6">
          {/* Status & Timing */}
          <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-4">
            <h2 className="text-sm font-bold text-white">{tDetail('lessonInfoHeading')}</h2>
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="font-semibold text-slate-300">
                  {tDetail('statusLabel')}
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as LessonStatus)}
                  className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-2.5 text-white"
                >
                  {LESSON_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {t(`statuses.${st}`)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-semibold text-slate-300">
                  {tDetail('actualStartedLabel')}
                </label>
                <input
                  type="datetime-local"
                  value={actualStartedAt}
                  onChange={(e) => setActualStartedAt(e.target.value)}
                  className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-2.5 text-white"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-300">
                  {tDetail('actualEndedLabel')}
                </label>
                <input
                  type="datetime-local"
                  value={actualEndedAt}
                  onChange={(e) => setActualEndedAt(e.target.value)}
                  className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-2.5 text-white"
                />
              </div>
            </div>

            {(status === 'CANCELLED' || status === 'POSTPONED') && (
              <div>
                <label className="font-semibold text-slate-300">
                  {tDetail('statusReasonLabel')}
                </label>
                <input
                  type="text"
                  value={statusReason}
                  onChange={(e) => setStatusReason(e.target.value)}
                  className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-white"
                />
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="font-semibold text-slate-300">
                  {tDetail('deliveryModeLabel')}
                </label>
                <select
                  value={deliveryMode}
                  onChange={(e) => setDeliveryMode(e.target.value as LessonDeliveryMode)}
                  className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-2.5 text-white"
                >
                  <option value="OFFLINE">{t('deliveryModes.OFFLINE')}</option>
                  <option value="ONLINE">{t('deliveryModes.ONLINE')}</option>
                </select>
              </div>
              {deliveryMode === 'OFFLINE' ? (
                <div>
                  <label className="font-semibold text-slate-300">
                    {tDetail('locationLabel')}
                  </label>
                  <input
                    type="text"
                    value={locationText}
                    onChange={(e) => setLocationText(e.target.value)}
                    className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-white"
                  />
                </div>
              ) : (
                <div>
                  <label className="font-semibold text-slate-300">
                    {tDetail('meetingUrlLabel')}
                  </label>
                  <input
                    type="url"
                    value={meetingUrl}
                    onChange={(e) => setMeetingUrl(e.target.value)}
                    className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-white"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Content, LessonPlan, Materials, Assignments */}
          <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-4">
            <h2 className="text-sm font-bold text-white">{tDetail('contentHeading')}</h2>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="font-semibold text-slate-300">
                  {tDetail('objectivesLabel')}
                </label>
                <textarea
                  rows={3}
                  value={objectivesText}
                  onChange={(e) => setObjectivesText(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] p-2.5 text-white"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-300">
                  {tDetail('plannedContentLabel')}
                </label>
                <textarea
                  rows={3}
                  value={plannedContent}
                  onChange={(e) => setPlannedContent(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] p-2.5 text-white"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="font-semibold text-slate-300">
                  {tDetail('taughtSummaryLabel')}
                </label>
                <textarea
                  rows={3}
                  value={taughtSummary}
                  onChange={(e) => setTaughtSummary(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] p-2.5 text-white"
                />
              </div>
              <div className="space-y-3">
                <div>
                  <label className="font-semibold text-slate-300">
                    {tDetail('topicsToReviewLabel')}
                  </label>
                  <input
                    type="text"
                    value={topicsText}
                    onChange={(e) => setTopicsText(e.target.value)}
                    className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-white"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-300">
                    {tDetail('lessonPlanLabel')}
                  </label>
                  <select
                    value={lessonPlanId}
                    onChange={(e) => setLessonPlanId(e.target.value)}
                    className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-2.5 text-white"
                  >
                    <option value="">{tDetail('noLessonPlan')}</option>
                    {lessonPlans.map((lp) => (
                      <option key={lp.id} value={lp.id}>
                        {lp.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 pt-2 border-t border-[#1E293B]">
              <div className="space-y-2">
                <p className="font-semibold text-slate-300">
                  {tDetail('materialsLabel', { count: attachedMaterialIds.length })}
                </p>
                <div className="max-h-32 overflow-y-auto space-y-1.5">
                  {materials.map((mat) => {
                    const checked = attachedMaterialIds.includes(mat.id);
                    return (
                      <label
                        key={mat.id}
                        className="flex items-center gap-2 rounded-lg border border-[#243244] bg-[#0B131E] px-2.5 py-1.5 text-slate-200 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setAttachedMaterialIds((prev) =>
                              checked
                                ? prev.filter((id) => id !== mat.id)
                                : [...prev, mat.id],
                            )
                          }
                        />
                        <span className="truncate">{mat.title}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold text-slate-300">
                    {tDetail('assignmentsLabel', { count: linkedAssignmentIds.length })}
                  </p>
                  <Link
                    href={`/${locale}/tutor/assignments?classId=${detail.classId}`}
                    className="text-[11px] font-semibold text-sky-400 hover:underline print:hidden"
                  >
                    {tDetail('createAssignmentShortcut')}
                  </Link>
                </div>
                <div className="max-h-32 overflow-y-auto space-y-1.5">
                  {classAssignments.map((asg) => {
                    const checked = linkedAssignmentIds.includes(asg.id);
                    return (
                      <label
                        key={asg.id}
                        className="flex items-center gap-2 rounded-lg border border-[#243244] bg-[#0B131E] px-2.5 py-1.5 text-slate-200 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setLinkedAssignmentIds((prev) =>
                              checked
                                ? prev.filter((id) => id !== asg.id)
                                : [...prev, asg.id],
                            )
                          }
                        />
                        <span className="truncate">{asg.title}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Dedicated Strictly-Private Tutor Note Card (05-017) */}
        <div className="space-y-4 print:hidden">
          <div className="rounded-2xl border border-amber-500/40 bg-amber-500/5 p-5 space-y-3">
            <div className="flex items-center gap-2 text-amber-300">
              <Lock className="h-4 w-4 shrink-0" />
              <h2 className="text-sm font-bold">{tDetail('privateNoteHeading')}</h2>
            </div>
            <p className="rounded-lg border border-amber-500/20 bg-[#0B131E] p-2.5 text-[11px] text-amber-200">
              {tDetail('privateNoteBadge')}
            </p>
            <div>
              <label className="font-semibold text-slate-300">
                {tDetail('privateNoteLabel')}
              </label>
              <textarea
                rows={5}
                value={privateNote}
                onChange={(e) => setPrivateNote(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#243244] bg-[#0B131E] p-2.5 text-white"
              />
            </div>
            <div>
              <label className="font-semibold text-slate-300">
                {tDetail('privateFollowUpLabel')}
              </label>
              <textarea
                rows={3}
                value={privateFollowUp}
                onChange={(e) => setPrivateFollowUp(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#243244] bg-[#0B131E] p-2.5 text-white"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Section 2: Bulk Attendance + Per-Student Session Feedback (05-018..029) */}
      <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-5 text-xs">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-[#1E293B] pb-4">
          <div>
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <ClipboardCheck className="h-4 w-4 text-sky-400" />
              <span>{tDetail('attendanceHeading')}</span>
            </h2>
            <p className="text-[11px] text-slate-400 mt-1">{tDetail('parentGatedHint')}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <button
              type="button"
              onClick={handleMarkAllPresent}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 font-semibold text-emerald-300 hover:bg-emerald-500/25"
            >
              <Check className="h-3.5 w-3.5" />
              <span>{tDetail('markAllPresentBtn')}</span>
            </button>

            <label className="inline-flex items-center gap-2 rounded-xl border border-[#243244] bg-[#0B131E] px-3 py-2 text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={markLessonCompleted}
                onChange={(e) => setMarkLessonCompleted(e.target.checked)}
              />
              <span>{tDetail('markLessonCompletedLabel')}</span>
            </label>

            <button
              type="button"
              disabled={busy}
              onClick={handleSaveAttendance}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#0EA5E9] to-[#0284C7] px-4 py-2 font-semibold text-white shadow hover:opacity-95 disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{busy ? t('common.saving') : tDetail('saveAttendanceBtn')}</span>
            </button>
          </div>
        </div>

        <div className="space-y-4">
          {detail.rosterAttendance.map((row) => {
            const draft = attendanceDrafts[row.enrollmentId];
            if (!draft) return null;

            return (
              <div
                key={row.enrollmentId}
                className="rounded-2xl border border-[#243244] bg-[#0B131E] p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-white">{row.studentName}</span>
                    {!row.hasAccount && (
                      <span className="rounded bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                        {tDetail('manualProfileTag')}
                      </span>
                    )}
                    {row.absenceAlertQueuedAt && (
                      <span className="inline-flex items-center gap-1 rounded bg-rose-500/15 px-2 py-0.5 text-[10px] font-semibold text-rose-300">
                        <BellRing className="h-3 w-3" />
                        <span>{tDetail('absenceAlertBadge')}</span>
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setHistoryModal({
                        studentName: row.studentName,
                        items: row.history,
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-[#1E293B] bg-[#131E2B] px-2.5 py-1 text-[11px] text-slate-300 hover:text-white print:hidden"
                  >
                    <History className="h-3 w-3" />
                    <span>{tDetail('historyBtn', { count: row.history.length })}</span>
                  </button>
                </div>

                {/* Attendance Status Pills + Late Minutes + Reason */}
                <div className="flex flex-wrap items-center gap-2">
                  {ATTENDANCE_STATUSES.map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() =>
                        setAttendanceDrafts((prev) => ({
                          ...prev,
                          [row.enrollmentId]: { ...draft, status: st },
                        }))
                      }
                      className={`rounded-xl border px-3 py-1.5 font-semibold transition-colors ${
                        draft.status === st
                          ? 'border-[#0EA5E9] bg-[#0EA5E9] text-white'
                          : 'border-[#1E293B] bg-[#131E2B] text-slate-300 hover:text-white'
                      }`}
                    >
                      {t(`attendanceStatuses.${st}`)}
                    </button>
                  ))}

                  {draft.status === 'LATE' && (
                    <input
                      type="number"
                      min={1}
                      max={240}
                      value={draft.lateMinutes}
                      onChange={(e) =>
                        setAttendanceDrafts((prev) => ({
                          ...prev,
                          [row.enrollmentId]: {
                            ...draft,
                            lateMinutes: e.target.value,
                          },
                        }))
                      }
                      placeholder={tDetail('lateMinutesLabel')}
                      className="h-8 w-32 rounded-lg border border-[#1E293B] bg-[#131E2B] px-2.5 text-white"
                    />
                  )}

                  <input
                    type="text"
                    value={draft.reason}
                    onChange={(e) =>
                      setAttendanceDrafts((prev) => ({
                        ...prev,
                        [row.enrollmentId]: { ...draft, reason: e.target.value },
                      }))
                    }
                    placeholder={tDetail('reasonPlaceholder')}
                    className="h-8 flex-1 min-w-[200px] rounded-lg border border-[#1E293B] bg-[#131E2B] px-2.5 text-white"
                  />
                </div>

                {/* Comprehension, Participation & Session Feedback (05-026..029) */}
                <div className="grid gap-3 sm:grid-cols-4 pt-2 border-t border-[#1E293B]">
                  <div>
                    <label className="text-[11px] font-semibold text-slate-400">
                      {tDetail('comprehensionLabel')}
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={5}
                      value={draft.comprehensionRating}
                      onChange={(e) =>
                        setAttendanceDrafts((prev) => ({
                          ...prev,
                          [row.enrollmentId]: {
                            ...draft,
                            comprehensionRating: e.target.value,
                          },
                        }))
                      }
                      className="mt-1 h-8 w-full rounded-lg border border-[#1E293B] bg-[#131E2B] px-2.5 text-white"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-slate-400">
                      {tDetail('participationLabel')}
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={5}
                      value={draft.participationRating}
                      onChange={(e) =>
                        setAttendanceDrafts((prev) => ({
                          ...prev,
                          [row.enrollmentId]: {
                            ...draft,
                            participationRating: e.target.value,
                          },
                        }))
                      }
                      className="mt-1 h-8 w-full rounded-lg border border-[#1E293B] bg-[#131E2B] px-2.5 text-white"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-slate-400">
                      {tDetail('individualTopicsLabel')}
                    </label>
                    <input
                      type="text"
                      value={draft.individualTopics}
                      onChange={(e) =>
                        setAttendanceDrafts((prev) => ({
                          ...prev,
                          [row.enrollmentId]: {
                            ...draft,
                            individualTopics: e.target.value,
                          },
                        }))
                      }
                      className="mt-1 h-8 w-full rounded-lg border border-[#1E293B] bg-[#131E2B] px-2.5 text-white"
                    />
                  </div>
                  <div className="flex items-end pb-1">
                    <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draft.publishFeedback}
                        onChange={(e) =>
                          setAttendanceDrafts((prev) => ({
                            ...prev,
                            [row.enrollmentId]: {
                              ...draft,
                              publishFeedback: e.target.checked,
                            },
                          }))
                        }
                      />
                      <span>{tDetail('publishFeedbackLabel')}</span>
                    </label>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <input
                    type="text"
                    value={draft.comprehensionNotes}
                    onChange={(e) =>
                      setAttendanceDrafts((prev) => ({
                        ...prev,
                        [row.enrollmentId]: {
                          ...draft,
                          comprehensionNotes: e.target.value,
                        },
                      }))
                    }
                    placeholder={tDetail('comprehensionNotesLabel')}
                    className="h-8 rounded-lg border border-[#1E293B] bg-[#131E2B] px-2.5 text-white"
                  />
                  <input
                    type="text"
                    value={draft.attitudeNotes}
                    onChange={(e) =>
                      setAttendanceDrafts((prev) => ({
                        ...prev,
                        [row.enrollmentId]: {
                          ...draft,
                          attitudeNotes: e.target.value,
                        },
                      }))
                    }
                    placeholder={tDetail('attitudeNotesLabel')}
                    className="h-8 rounded-lg border border-[#1E293B] bg-[#131E2B] px-2.5 text-white"
                  />
                  <input
                    type="text"
                    value={draft.parentSummaryNote}
                    onChange={(e) =>
                      setAttendanceDrafts((prev) => ({
                        ...prev,
                        [row.enrollmentId]: {
                          ...draft,
                          parentSummaryNote: e.target.value,
                        },
                      }))
                    }
                    placeholder={tDetail('parentSummaryLabel')}
                    className="h-8 rounded-lg border border-[#1E293B] bg-[#131E2B] px-2.5 text-white"
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Attendance Edit History Modal (05-021) */}
      {historyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-[#1E293B] bg-[#131E2B] p-6 shadow-2xl space-y-4 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-[#1E293B]">
              <h3 className="text-sm font-bold text-white">
                {tDetail('historyModalTitle', { name: historyModal.studentName })}
              </h3>
              <button
                type="button"
                onClick={() => setHistoryModal(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {historyModal.items.length === 0 ? (
              <p className="text-slate-400 text-center py-6">{tDetail('emptyHistory')}</p>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto">
                {historyModal.items.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-[#243244] bg-[#0B131E] p-3 space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-white">
                        {item.previousStatus
                          ? t(`attendanceStatuses.${item.previousStatus}`)
                          : '—'}{' '}
                        → {t(`attendanceStatuses.${item.newStatus}`)}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {formatDateTimeShort(item.changedAt, locale)}
                      </span>
                    </div>
                    <p className="text-slate-400">{item.changedByName}</p>
                    {item.newReason && (
                      <p className="text-slate-300">{item.newReason}</p>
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
