'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  AlertCircle,
  ArrowLeft,
  Award,
  CalendarPlus,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Edit2,
  Send,
  ShieldAlert,
  UploadCloud,
  UserCheck,
  X,
} from 'lucide-react';
import type {
  AssessmentErrorCode,
  ExamSummaryDTO,
  TutorAssignmentDetailDTO,
  TutorAssignmentStudentStatusRowDTO,
} from '@/modules/assessments/contracts/assessment-contract';
import type { AttachmentDTO } from '@/modules/files/contracts/file-contract';
import type { MaterialSummaryDTO } from '@/modules/materials/contracts/material-contract';
import type { TutorClassSummaryDTO } from '@/types';
import {
  grantAssignmentExtensionAction,
  publishAssignmentAction,
  publishAssignmentGradesAction,
  tutorRecordOfflineSubmissionAction,
} from '@/modules/assessments/actions';
import { KNOWN_ASSESSMENT_ERRORS } from '../../assessments/_components/assessment-helpers';
import { AssignmentFormModal } from '../_components/assignment-form-modal';

export function TutorAssignmentNotFound({ locale }: { locale: 'vi' | 'en' }) {
  const tDetail = useTranslations('assessments.assignments.detail');
  const tAssign = useTranslations('assessments.assignments');
  return (
    <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-8 text-center">
      <ShieldAlert className="mx-auto h-10 w-10 text-amber-300" aria-hidden="true" />
      <h1 className="mt-4 text-lg font-bold text-white">{tDetail('notFoundTitle')}</h1>
      <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
        {tDetail('notFoundDescription')}
      </p>
      <Link
        href={`/${locale}/tutor/assignments`}
        className="mt-6 inline-flex h-10 items-center gap-2 rounded-xl border border-[#243244] bg-[#0B131E] px-4 text-xs font-semibold text-slate-200 hover:border-[#334155] hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>{tAssign('backToList')}</span>
      </Link>
    </div>
  );
}

interface TutorAssignmentDetailClientProps {
  locale: 'vi' | 'en';
  initialDetail: TutorAssignmentDetailDTO;
  classes?: TutorClassSummaryDTO[];
  exams?: ExamSummaryDTO[];
  materials?: MaterialSummaryDTO[];
}

export function TutorAssignmentDetailClient({
  locale,
  initialDetail,
  classes = [],
  exams = [],
  materials = [],
}: TutorAssignmentDetailClientProps) {
  const router = useRouter();
  const t = useTranslations('assessments');
  const tAssign = useTranslations('assessments.assignments');
  const tDetail = useTranslations('assessments.assignments.detail');

  const [detail, setDetail] = React.useState<TutorAssignmentDetailDTO>(initialDetail);
  const [editOpen, setEditOpen] = React.useState(false);

  // Personal Extension modal (04-005)
  const [extensionRow, setExtensionRow] =
    React.useState<TutorAssignmentStudentStatusRowDTO | null>(null);
  const [extendedDueAt, setExtendedDueAt] = React.useState('');
  const [extensionReason, setExtensionReason] = React.useState('');

  // Offline Submission modal (04-032)
  const [offlineRow, setOfflineRow] =
    React.useState<TutorAssignmentStudentStatusRowDTO | null>(null);
  const [offlineTiming, setOfflineTiming] = React.useState<'ON_TIME' | 'LATE'>(
    'ON_TIME',
  );
  const [offlineScore, setOfflineScore] = React.useState('');
  const [offlineFeedback, setOfflineFeedback] = React.useState('');
  const [offlineAttachments, setOfflineAttachments] = React.useState<AttachmentDTO[]>(
    [],
  );

  // Publish Grades modal (04-027)
  const [publishGradesOpen, setPublishGradesOpen] = React.useState(false);
  const [publishAnswerKey, setPublishAnswerKey] = React.useState(true);

  const [busy, setBusy] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const translateErr = (code?: string | null) => {
    if (code && (KNOWN_ASSESSMENT_ERRORS as readonly string[]).includes(code)) {
      return t(`errors.${code as AssessmentErrorCode}`);
    }
    return t('errors.INTERNAL_ERROR');
  };

  const handlePublishAssignment = async () => {
    if (busy) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await publishAssignmentAction(detail.id);
      if (res.success) {
        setDetail((prev) => ({
          ...prev,
          status: res.data.status,
          publishedAt: res.data.publishedAt,
        }));
        setNotice(tAssign('publishedSuccess'));
      } else {
        setErrorMsg(translateErr(res.errorCode));
      }
    } finally {
      setBusy(false);
    }
  };

  const handleOpenExtension = (row: TutorAssignmentStudentStatusRowDTO) => {
    setExtensionRow(row);
    const baseDate = new Date(row.effectiveDueAt);
    const shifted = new Date(
      (Number.isNaN(baseDate.getTime()) ? Date.now() : baseDate.getTime()) +
        2 * 86_400_000,
    );
    const pad = (n: number) => String(n).padStart(2, '0');
    setExtendedDueAt(
      `${shifted.getFullYear()}-${pad(shifted.getMonth() + 1)}-${pad(
        shifted.getDate(),
      )}T${pad(shifted.getHours())}:${pad(shifted.getMinutes())}`,
    );
    setExtensionReason('');
  };

  const handleSaveExtension = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!extensionRow || !extendedDueAt || busy) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const iso = new Date(extendedDueAt).toISOString();
      const res = await grantAssignmentExtensionAction(
        detail.id,
        extensionRow.studentProfileId,
        {
          extendedDueAt: iso,
          reason: extensionReason.trim() || null,
        },
      );
      if (res.success) {
        setDetail((prev) => ({
          ...prev,
          rosterStatuses: prev.rosterStatuses.map((r) =>
            r.studentProfileId === extensionRow.studentProfileId
              ? { ...r, effectiveDueAt: res.data.extendedDueAt, hasExtension: true }
              : r,
          ),
          extensions: [
            res.data,
            ...prev.extensions.filter(
              (ex) => ex.studentProfileId !== extensionRow.studentProfileId,
            ),
          ],
        }));
        setExtensionRow(null);
        setNotice(tDetail('extensionSaved'));
      } else {
        setErrorMsg(translateErr(res.errorCode));
      }
    } finally {
      setBusy(false);
    }
  };

  const handleUploadOfflineFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const formData = new FormData();
    formData.append('file', file);
    formData.append('scope', 'SUBMISSION');
    try {
      const res = await fetch('/api/v1/assessments/attachments/upload', {
        method: 'POST',
        body: formData,
      });
      const payload = (await res.json().catch(() => null)) as
        | { success?: boolean; data?: AttachmentDTO; errorCode?: string }
        | null;
      if (!res.ok || payload?.success === false || !payload?.data) {
        setErrorMsg(translateErr(payload?.errorCode));
        return;
      }
      setOfflineAttachments((prev) => [...prev, payload.data!]);
    } finally {
      e.target.value = '';
    }
  };

  const handleSaveOfflineSubmission = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!offlineRow || busy) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await tutorRecordOfflineSubmissionAction(detail.id, {
        studentProfileId: offlineRow.studentProfileId,
        timingOverride: offlineTiming,
        overallScore: offlineScore !== '' ? Number(offlineScore) : null,
        overallFeedback: offlineFeedback.trim() || null,
        attachmentIds: offlineAttachments.map((a) => a.id),
      });
      if (res.success) {
        setOfflineRow(null);
        setOfflineScore('');
        setOfflineFeedback('');
        setOfflineAttachments([]);
        setNotice(tDetail('offlineSaved'));
        router.refresh();
      } else {
        setErrorMsg(translateErr(res.errorCode));
      }
    } finally {
      setBusy(false);
    }
  };

  const handlePublishGrades = async () => {
    if (busy) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await publishAssignmentGradesAction(detail.id, {
        publishAnswerKey,
      });
      if (res.success) {
        setDetail((prev) => ({
          ...prev,
          gradesPublishedAt: res.data.gradesPublishedAt,
          publishAnswerKey,
          rosterStatuses: prev.rosterStatuses.map((r) =>
            r.gradingStatus === 'GRADED' || r.gradingStatus === 'AUTO_GRADED'
              ? { ...r, isGradePublished: true }
              : r,
          ),
        }));
        setPublishGradesOpen(false);
        setNotice(tDetail('gradesPublishedSuccess'));
      } else {
        setErrorMsg(translateErr(res.errorCode));
      }
    } finally {
      setBusy(false);
    }
  };

  const stats = detail.stats;

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <Link
            href={`/${locale}/tutor/assignments`}
            aria-label={tAssign('backToList')}
            className="mt-0.5 inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#1E293B] bg-[#131E2B] text-slate-400 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded bg-sky-500/15 px-2 py-0.5 text-[10px] font-bold text-sky-300 uppercase">
                {t(`assignmentStatuses.${detail.status}`)}
              </span>
              <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-slate-300">
                {detail.className}
              </span>
              <span className="text-[11px] font-semibold text-sky-300">
                {t('common.points', { points: detail.totalPoints })}
              </span>
            </div>
            <h1 className="text-xl font-bold text-white mt-1 font-heading">
              {detail.title}
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              {tAssign('dueAtLabel', {
                date: new Date(detail.dueAt).toLocaleString(
                  locale === 'en' ? 'en-US' : 'vi-VN',
                ),
              })}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(detail.status === 'DRAFT' || detail.status === 'SCHEDULED') && (
            <button
              type="button"
              disabled={busy}
              onClick={handlePublishAssignment}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{t('common.publish')}</span>
            </button>
          )}

          {classes.length > 0 && (
            <button
              type="button"
              onClick={() => setEditOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#243244] bg-[#131E2B] px-3.5 py-2 text-xs font-semibold text-slate-200 hover:text-white"
            >
              <Edit2 className="h-3.5 w-3.5" />
              <span>{t('common.edit')}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setPublishGradesOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 px-4 py-2 text-xs font-semibold text-white shadow hover:opacity-95"
          >
            <Award className="h-4 w-4" />
            <span>{tDetail('publishGradesBtn')}</span>
          </button>
        </div>
      </div>

      {detail.gradesPublishedAt && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200">
          <span>
            {tDetail('gradesPublishedBanner', {
              date: new Date(detail.gradesPublishedAt).toLocaleString(
                locale === 'en' ? 'en-US' : 'vi-VN',
              ),
            })}
          </span>
          <span className="rounded-md bg-emerald-500/20 px-2 py-0.5 font-semibold">
            {detail.publishAnswerKey
              ? tDetail('answerKeyRevealedBadge')
              : tDetail('answerKeyHiddenBadge')}
          </span>
        </div>
      )}

      {notice && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-300">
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
        <div className="flex items-center justify-between rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-300">
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </span>
          <button type="button" onClick={() => setErrorMsg(null)}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Analytics Stats Grid (04-030) */}
      <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4">
          <p className="text-[11px] text-slate-400">{tDetail('statsAssigned')}</p>
          <p className="mt-1 text-xl font-bold text-white tabular-nums">
            {stats.assignedCount}
          </p>
          <p className="text-[11px] text-amber-300 mt-0.5">
            {tDetail('statsNotSubmitted')}: {stats.notSubmittedCount}
          </p>
        </div>
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4">
          <p className="text-[11px] text-slate-400">{tDetail('statsOnTime')}</p>
          <p className="mt-1 text-xl font-bold text-emerald-300 tabular-nums">
            {stats.submittedOnTimeCount}
          </p>
          <p className="text-[11px] text-rose-300 mt-0.5">
            {tDetail('statsLate')}: {stats.submittedLateCount}
          </p>
        </div>
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4">
          <p className="text-[11px] text-slate-400">{tDetail('statsUngraded')}</p>
          <p className="mt-1 text-xl font-bold text-sky-300 tabular-nums">
            {stats.ungradedCount}
          </p>
          <p className="text-[11px] text-amber-300 mt-0.5">
            {tDetail('statsReturned')}: {stats.returnedForRevisionCount}
          </p>
        </div>
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4">
          <p className="text-[11px] text-slate-400">{tDetail('statsGraded')}</p>
          <p className="mt-1 text-xl font-bold text-white tabular-nums">
            {stats.gradedCount}
          </p>
          <p className="text-[11px] text-emerald-300 mt-0.5">
            {tDetail('statsPublished')}: {stats.gradesPublishedCount}
          </p>
        </div>
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4">
          <p className="text-[11px] text-slate-400">{tDetail('statsAverageScore')}</p>
          <p className="mt-1 text-xl font-bold text-amber-300 tabular-nums">
            {stats.averagePublishedScore !== null
              ? stats.averagePublishedScore.toFixed(1)
              : tDetail('noAverageYet')}
          </p>
        </div>
      </div>

      {/* Roster Tracking Table */}
      <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] overflow-hidden">
        <div className="border-b border-[#1E293B] px-5 py-4 flex items-center justify-between">
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <ClipboardCheck className="h-4 w-4 text-sky-400" />
            <span>{tDetail('rosterHeading')}</span>
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#1E293B] bg-[#0B131E] text-slate-400">
              <tr>
                <th className="px-4 py-3 font-semibold">{tDetail('colStudent')}</th>
                <th className="px-4 py-3 font-semibold">{tDetail('colDeadline')}</th>
                <th className="px-4 py-3 font-semibold">{tDetail('colTiming')}</th>
                <th className="px-4 py-3 font-semibold">{tDetail('colGrading')}</th>
                <th className="px-4 py-3 font-semibold">{tDetail('colAttempts')}</th>
                <th className="px-4 py-3 font-semibold">{tDetail('colScore')}</th>
                <th className="px-4 py-3 text-right font-semibold">{tDetail('colActions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E293B] text-slate-200">
              {detail.rosterStatuses.map((row) => (
                <tr key={row.enrollmentId} className="hover:bg-[#1E293B]/40">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-white">{row.studentName}</span>
                      {!row.hasAccount && (
                        <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                          {tDetail('manualBadge')}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5">
                      <span>
                        {new Date(row.effectiveDueAt).toLocaleDateString(
                          locale === 'en' ? 'en-US' : 'vi-VN',
                        )}
                      </span>
                      {row.hasExtension && (
                        <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] text-sky-300">
                          {tDetail('extendedBadge')}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded bg-slate-800 px-2 py-0.5 text-[11px]">
                      {t(`timingStatuses.${row.timingStatus}`)}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded bg-slate-800 px-2 py-0.5 text-[11px]">
                      {t(`gradingStatuses.${row.gradingStatus}`)}
                    </span>
                  </td>
                  <td className="px-4 py-3 tabular-nums">{row.attemptCount}</td>
                  <td className="px-4 py-3 font-bold tabular-nums">
                    {row.totalScore !== null ? (
                      <span className="text-emerald-300">
                        {row.totalScore} / {detail.totalPoints}
                      </span>
                    ) : (
                      <span className="text-slate-500">{tDetail('notGradedDash')}</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex flex-wrap items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleOpenExtension(row)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#243244] bg-[#0B131E] px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:text-white"
                      >
                        <CalendarPlus className="h-3 w-3" />
                        <span>{tDetail('extendBtn')}</span>
                      </button>

                      {row.latestSubmissionId && (
                        <Link
                          href={`/${locale}/tutor/assignments/${detail.id}/submissions/${row.latestSubmissionId}`}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#0EA5E9] px-2.5 py-1 text-[11px] font-semibold text-white hover:opacity-95"
                        >
                          <span>{tDetail('gradeBtn')}</span>
                        </Link>
                      )}

                      <button
                        type="button"
                        onClick={() => setOfflineRow(row)}
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-semibold text-amber-300 hover:bg-amber-500/20"
                      >
                        <UserCheck className="h-3 w-3" />
                        <span>{tDetail('recordOfflineBtn')}</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Attached Materials & Files */}
      {(detail.attachedMaterials.length > 0 || detail.attachments.length > 0) && (
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-3 text-xs">
          <h3 className="font-bold text-white">{tDetail('attachmentsHeading')}</h3>
          <div className="flex flex-wrap gap-2">
            {detail.attachedMaterials.map((mat) => (
              <a
                key={mat.materialId}
                href={
                  mat.downloadUrl ??
                  `/api/v1/materials/${mat.materialId}/download`
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#243244] bg-[#0B131E] px-3 py-1.5 text-sky-300 hover:text-white"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{mat.title}</span>
              </a>
            ))}
            {detail.attachments.map((att) => (
              <a
                key={att.id}
                href={`/api/v1/assessments/attachments/${att.id}/download`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#243244] bg-[#0B131E] px-3 py-1.5 text-slate-200 hover:text-white"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{att.fileName}</span>
              </a>
            ))}
          </div>
        </div>
      )}

      {/* MODAL: Personal Extension (04-005) */}
      {extensionRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-[#1E293B] bg-[#131E2B] p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[#1E293B]">
              <h3 className="text-sm font-bold text-white">
                {tDetail('extensionModalTitle', { name: extensionRow.studentName })}
              </h3>
              <button
                type="button"
                onClick={() => setExtensionRow(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveExtension} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="font-semibold text-slate-300">
                  {tDetail('extendedDueAtLabel')}
                </label>
                <input
                  type="datetime-local"
                  required
                  value={extendedDueAt}
                  onChange={(e) => setExtendedDueAt(e.target.value)}
                  className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-white outline-none focus:border-[#0EA5E9]"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-300">
                  {tDetail('extensionReasonLabel')}
                </label>
                <input
                  type="text"
                  value={extensionReason}
                  onChange={(e) => setExtensionReason(e.target.value)}
                  placeholder={tDetail('extensionReasonPlaceholder')}
                  className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-white outline-none focus:border-[#0EA5E9]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setExtensionRow(null)}
                  className="rounded-xl border border-[#1E293B] px-3.5 py-2 text-slate-300"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-xl bg-[#0EA5E9] px-4 py-2 font-semibold text-white"
                >
                  {busy ? t('common.saving') : t('common.save')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Offline Submission Entry (04-032) */}
      {offlineRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-[#1E293B] bg-[#131E2B] p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[#1E293B]">
              <div>
                <h3 className="text-sm font-bold text-white">
                  {tDetail('offlineModalTitle', { name: offlineRow.studentName })}
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {tDetail('offlineModalSubtitle')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOfflineRow(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={handleSaveOfflineSubmission}
              className="mt-4 space-y-3 text-xs"
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="font-semibold text-slate-300">
                    {tDetail('offlineScoreLabel')}
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min={0}
                    max={detail.totalPoints}
                    value={offlineScore}
                    onChange={(e) => setOfflineScore(e.target.value)}
                    className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-white outline-none focus:border-[#0EA5E9]"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-300">
                    {tDetail('offlineTimingLabel')}
                  </label>
                  <select
                    value={offlineTiming}
                    onChange={(e) =>
                      setOfflineTiming(e.target.value as 'ON_TIME' | 'LATE')
                    }
                    className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-2.5 text-white outline-none focus:border-[#0EA5E9]"
                  >
                    <option value="ON_TIME">{t('timingStatuses.ON_TIME')}</option>
                    <option value="LATE">{t('timingStatuses.LATE')}</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-300">
                  {tDetail('offlineFeedbackLabel')}
                </label>
                <textarea
                  rows={3}
                  value={offlineFeedback}
                  onChange={(e) => setOfflineFeedback(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] p-2.5 text-white outline-none focus:border-[#0EA5E9]"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-300 block mb-1.5">
                  {tDetail('offlineAttachmentLabel')}
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-dashed border-sky-500/40 bg-sky-500/10 px-3 py-1.5 font-semibold text-sky-300">
                  <input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png"
                    onChange={handleUploadOfflineFile}
                    className="sr-only"
                  />
                  <UploadCloud className="h-3.5 w-3.5" />
                  <span>{tAssign('form.uploadFilesBtn')}</span>
                </label>
                {offlineAttachments.length > 0 && (
                  <p className="mt-1 text-[11px] text-emerald-300">
                    {offlineAttachments.map((a) => a.fileName).join(', ')}
                  </p>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setOfflineRow(null)}
                  className="rounded-xl border border-[#1E293B] px-3.5 py-2 text-slate-300"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-xl bg-amber-500 px-4 py-2 font-semibold text-slate-950"
                >
                  {busy ? t('common.saving') : tDetail('offlineSaveBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Publish Grades & Answer Key (04-027) */}
      {publishGradesOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-[#1E293B] bg-[#131E2B] p-6 shadow-2xl space-y-4 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-[#1E293B]">
              <h3 className="text-sm font-bold text-white">
                {tDetail('publishModalTitle')}
              </h3>
              <button
                type="button"
                onClick={() => setPublishGradesOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-slate-300 leading-relaxed">
              {tDetail('publishModalDescription')}
            </p>
            <label className="flex items-start gap-2.5 rounded-xl border border-[#243244] bg-[#0B131E] p-3 cursor-pointer text-slate-200">
              <input
                type="checkbox"
                checked={publishAnswerKey}
                onChange={(e) => setPublishAnswerKey(e.target.checked)}
                className="mt-0.5"
              />
              <span>{tDetail('publishAnswerKeyToggle')}</span>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPublishGradesOpen(false)}
                className="rounded-xl border border-[#1E293B] px-3.5 py-2 text-slate-300"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handlePublishGrades}
                className="rounded-xl bg-emerald-500 px-4 py-2 font-semibold text-white"
              >
                {busy ? t('common.saving') : tDetail('confirmPublishGrades')}
              </button>
            </div>
          </div>
        </div>
      )}

      {editOpen && (
        <AssignmentFormModal
          classes={classes}
          exams={exams}
          materials={materials}
          editingAssignment={detail}
          onSaved={() => {
            setEditOpen(false);
            setNotice(tAssign('updatedSuccess'));
            router.refresh();
          }}
          onClose={() => setEditOpen(false)}
        />
      )}
    </div>
  );
}
