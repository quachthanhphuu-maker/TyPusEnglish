'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import {
  Check,
  Copy,
  Link2,
  Loader2,
  MessageCircle,
  Plus,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import * as assessmentActions from '@/modules/assessments/actions';
import type { PrintableExamCode } from '@/modules/assessments/lib/exam-print-utils';

export interface ExamShareAttemptDTO {
  id?: string;
  attemptId?: string;
  studentName: string;
  studentNote?: string | null;
  autoScore: number | null;
  maxPoints: number;
  submittedAt: string;
}

export interface ExamShareLinkDTO {
  id: string;
  token: string;
  examCode: PrintableExamCode;
  durationMinutes: number;
  showScoreImmediately: boolean;
  expiresAt: string;
  revokedAt?: string | null;
  createdAt?: string;
  attempts?: ExamShareAttemptDTO[];
  submissions?: ExamShareAttemptDTO[];
}

type CreateLinkFn = (input: {
  examId: string;
  examCode: PrintableExamCode;
  durationMinutes: number;
  showScoreImmediately: boolean;
  expiresInDays: number;
}) => Promise<{ success: boolean; data?: ExamShareLinkDTO; errorCode?: string }>;

type ListLinksFn = (examId: string) => Promise<
  | ExamShareLinkDTO[]
  | { success: boolean; data?: ExamShareLinkDTO[] }
>;

type RevokeLinkFn = (
  shareLinkId: string,
) => Promise<{ success: boolean; errorCode?: string }>;

async function copyText(text: string): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch {
      // Fallback below
    }
  }
  if (typeof document === 'undefined') return;
  const el = document.createElement('textarea');
  el.value = text;
  el.setAttribute('readonly', '');
  el.style.position = 'fixed';
  el.style.left = '-9999px';
  document.body.appendChild(el);
  el.select();
  try {
    document.execCommand('copy');
  } finally {
    document.body.removeChild(el);
  }
}

export interface ExamShareLinkModalProps {
  locale: 'vi' | 'en';
  examId: string;
  examTitle: string;
  defaultDurationMinutes: number;
  defaultExamCode: PrintableExamCode;
  onClose: () => void;
}

export function ExamShareLinkModal({
  locale,
  examId,
  examTitle,
  defaultDurationMinutes,
  defaultExamCode,
  onClose,
}: ExamShareLinkModalProps) {
  const tShare = useTranslations('assessments.shareLinks');
  const tPrint = useTranslations('assessments.printPaper');
  const tCommon = useTranslations('assessments.common');

  const [examCode, setExamCode] =
    React.useState<PrintableExamCode>(defaultExamCode);
  const [durationMinutes, setDurationMinutes] = React.useState<number>(
    defaultDurationMinutes || 45,
  );
  const [expiresInDays, setExpiresInDays] = React.useState<number>(7);
  const [showScoreImmediately, setShowScoreImmediately] =
    React.useState<boolean>(true);

  const [links, setLinks] = React.useState<ExamShareLinkDTO[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [creating, setCreating] = React.useState(false);
  const [revokingId, setRevokingId] = React.useState<string | null>(null);
  const [backendPending, setBackendPending] = React.useState(false);
  const [copiedKey, setCopiedKey] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  const loadLinks = React.useCallback(async () => {
    setLoading(true);
    setBackendPending(false);
    try {
      const fn = (assessmentActions as Record<string, unknown>)
        .listExamShareLinksAction as ListLinksFn | undefined;
      if (typeof fn !== 'function') {
        setBackendPending(true);
        setLinks([]);
        return;
      }
      const res = await fn(examId);
      if (Array.isArray(res)) {
        setLinks(res);
      } else if (res?.success && Array.isArray(res.data)) {
        setLinks(res.data);
      } else {
        setLinks([]);
      }
    } catch {
      setBackendPending(true);
      setLinks([]);
    } finally {
      setLoading(false);
    }
  }, [examId]);

  React.useEffect(() => {
    void loadLinks();
  }, [loadLinks]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creating) return;
    setCreating(true);
    setNotice(null);

    try {
      const fn = (assessmentActions as Record<string, unknown>)
        .createExamShareLinkAction as CreateLinkFn | undefined;
      if (typeof fn !== 'function') {
        setBackendPending(true);
        return;
      }
      const res = await fn({
        examId,
        examCode,
        durationMinutes: Number(durationMinutes) || 45,
        showScoreImmediately,
        expiresInDays: Number(expiresInDays) || 7,
      });
      if (res?.success && res.data) {
        setLinks((prev) => [res.data!, ...prev]);
        setNotice(tShare('createSuccess'));
      } else {
        setBackendPending(true);
      }
    } catch {
      setBackendPending(true);
    } finally {
      setCreating(false);
    }
  };

  const handleRevoke = async (linkId: string) => {
    if (revokingId) return;
    setRevokingId(linkId);
    setNotice(null);
    try {
      const fn = (assessmentActions as Record<string, unknown>)
        .revokeExamShareLinkAction as RevokeLinkFn | undefined;
      if (typeof fn !== 'function') {
        setBackendPending(true);
        return;
      }
      const res = await fn(linkId);
      if (res?.success) {
        setLinks((prev) => prev.filter((item) => item.id !== linkId));
        setNotice(tShare('revokedSuccess'));
      }
    } finally {
      setRevokingId(null);
    }
  };

  const buildPublicUrl = (token: string) => {
    const origin =
      typeof window !== 'undefined' ? window.location.origin : '';
    return `${origin}/${locale}/quiz/${encodeURIComponent(token)}`;
  };

  const handleCopy = async (key: string, value: string) => {
    await copyText(value);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2200);
  };

  const activeLinks = links.filter((l) => !l.revokedAt);
  const allAttempts = activeLinks.flatMap((link) => {
    const rows = link.attempts ?? link.submissions ?? [];
    return rows.map((row) => ({ ...row, examCode: link.examCode }));
  });

  const formatDate = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return new Intl.DateTimeFormat(locale === 'en' ? 'en-US' : 'vi-VN', {
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(d);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-[#1E293B] bg-[#131E2B] p-6 text-slate-200 shadow-2xl space-y-5"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#1E293B] pb-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-white">
              <Link2 className="h-4 w-4 text-sky-400" aria-hidden="true" />
              <span>{tShare('modalTitle')}</span>
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              {tShare('modalSubtitle')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={tCommon('close')}
            className="text-slate-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {backendPending && (
          <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
            {tShare('backendPendingNotice')}
          </p>
        )}

        {notice && (
          <p
            role="status"
            className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200"
          >
            {notice}
          </p>
        )}

        {/* Create Share Link Form */}
        <form
          onSubmit={handleCreate}
          className="rounded-2xl border border-[#1E293B] bg-[#0B131E] p-4 space-y-3"
        >
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                {tShare('examCodeLabel')}
              </label>
              <select
                value={examCode}
                onChange={(e) =>
                  setExamCode(e.target.value as PrintableExamCode)
                }
                className="h-9 w-full rounded-xl border border-[#243244] bg-[#131E2B] px-3 text-xs text-white"
              >
                <option value="ORIGINAL">{tPrint('codeOriginal')}</option>
                <option value="101">{tPrint('code101')}</option>
                <option value="102">{tPrint('code102')}</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                {tShare('durationLabel')}
              </label>
              <input
                type="number"
                min={5}
                max={300}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                className="h-9 w-full rounded-xl border border-[#243244] bg-[#131E2B] px-3 text-xs text-white"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                {tShare('expiresLabel')}
              </label>
              <input
                type="number"
                min={1}
                max={30}
                value={expiresInDays}
                onChange={(e) => setExpiresInDays(Number(e.target.value))}
                className="h-9 w-full rounded-xl border border-[#243244] bg-[#131E2B] px-3 text-xs text-white"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-200">
              <input
                type="checkbox"
                checked={showScoreImmediately}
                onChange={(e) => setShowScoreImmediately(e.target.checked)}
                className="rounded border-slate-600"
              />
              <span>{tShare('showScoreLabel')}</span>
            </label>

            <button
              type="submit"
              disabled={creating}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-sky-500 px-4 text-xs font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
            >
              {creating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Plus className="h-3.5 w-3.5" />
              )}
              <span>
                {creating ? tShare('creatingBtn') : tShare('createBtn')}
              </span>
            </button>
          </div>
        </form>

        {/* Active Links List */}
        <section className="space-y-2.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
            {tShare('activeLinksTitle', { count: activeLinks.length })}
          </h3>

          {loading ? (
            <div className="rounded-xl border border-[#1E293B] bg-[#0B131E] p-6 text-center text-xs text-slate-400">
              <Loader2 className="mx-auto h-5 w-5 animate-spin text-sky-400" />
            </div>
          ) : activeLinks.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[#243244] bg-[#0B131E] p-6 text-center text-xs text-slate-400">
              {tShare('emptyLinks')}
            </p>
          ) : (
            <ul className="space-y-2.5">
              {activeLinks.map((link) => {
                const publicUrl = buildPublicUrl(link.token);
                const zaloMsg = tShare('zaloMessageTemplate', {
                  title: examTitle,
                  minutes: link.durationMinutes,
                  url: publicUrl,
                });
                const linkCopied = copiedKey === `link-${link.id}`;
                const msgCopied = copiedKey === `msg-${link.id}`;

                return (
                  <li
                    key={link.id}
                    className="rounded-xl border border-[#243244] bg-[#0B131E] p-3.5 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="rounded-md bg-sky-500/15 px-2 py-0.5 font-bold text-sky-300">
                          {link.examCode === 'ORIGINAL'
                            ? tPrint('codeOriginal')
                            : link.examCode}
                        </span>
                        <span className="text-slate-300">
                          {tPrint('durationText', {
                            minutes: link.durationMinutes,
                          })}
                        </span>
                        <span className="text-slate-400">
                          • {tShare('expiresAt', { date: formatDate(link.expiresAt) })}
                        </span>
                      </div>

                      <button
                        type="button"
                        disabled={revokingId === link.id}
                        onClick={() => void handleRevoke(link.id)}
                        className="inline-flex h-7 items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 text-[11px] font-semibold text-rose-300 hover:bg-rose-500/20 disabled:opacity-50"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>
                          {revokingId === link.id
                            ? tShare('revokingBtn')
                            : tShare('revokeBtn')}
                        </span>
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        readOnly
                        value={publicUrl}
                        onFocus={(e) => e.currentTarget.select()}
                        className="h-8 min-w-[200px] flex-1 rounded-lg border border-[#1E293B] bg-[#131E2B] px-2.5 font-mono text-[11px] text-slate-200"
                      />
                      <button
                        type="button"
                        onClick={() => void handleCopy(`link-${link.id}`, publicUrl)}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#243244] bg-[#131E2B] px-2.5 text-[11px] font-semibold text-slate-200 hover:text-white"
                      >
                        {linkCopied ? (
                          <Check className="h-3 w-3 text-emerald-300" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        <span>
                          {linkCopied
                            ? tShare('copiedLinkBtn')
                            : tShare('copyLinkBtn')}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleCopy(`msg-${link.id}`, zaloMsg)}
                        className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#0068FF] px-3 text-[11px] font-bold text-white hover:bg-[#0055D4]"
                      >
                        {msgCopied ? (
                          <Check className="h-3 w-3" />
                        ) : (
                          <MessageCircle className="h-3 w-3" />
                        )}
                        <span>
                          {msgCopied
                            ? tShare('copiedZaloMsgBtn')
                            : tShare('copyZaloMsgBtn')}
                        </span>
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Submitted Student Results */}
        <section className="space-y-2.5 border-t border-[#1E293B] pt-4">
          <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-300">
            <Users className="h-3.5 w-3.5 text-emerald-400" />
            <span>{tShare('attemptsHeading', { count: allAttempts.length })}</span>
          </h3>

          {allAttempts.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[#243244] bg-[#0B131E] p-4 text-center text-xs text-slate-400">
              {tShare('emptyAttempts')}
            </p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-[#1E293B] bg-[#0B131E]">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#1E293B] text-[11px] text-slate-400">
                  <tr>
                    <th className="px-3 py-2">{tShare('colStudentName')}</th>
                    <th className="px-3 py-2 text-right">{tShare('colScore')}</th>
                    <th className="px-3 py-2 text-right">
                      {tShare('colSubmittedAt')}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E293B]">
                  {allAttempts.map((att, idx) => (
                    <tr key={att.id ?? att.attemptId ?? idx}>
                      <td className="px-3 py-2 font-semibold text-white">
                        {att.studentName}
                        {att.studentNote ? (
                          <span className="ml-2 text-[11px] font-normal text-slate-400">
                            ({att.studentNote})
                          </span>
                        ) : null}
                      </td>
                      <td className="px-3 py-2 text-right font-bold tabular-nums text-emerald-300">
                        {att.autoScore !== null
                          ? `${att.autoScore} / ${att.maxPoints}`
                          : tShare('pendingScore')}
                      </td>
                      <td className="px-3 py-2 text-right text-slate-400">
                        {formatDate(att.submittedAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
