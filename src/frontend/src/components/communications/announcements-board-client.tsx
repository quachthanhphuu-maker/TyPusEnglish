'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import {
  CheckCircle2,
  Eye,
  Megaphone,
  Pin,
  Plus,
  Users,
  X,
} from 'lucide-react';
import {
  ANNOUNCEMENT_SCOPES,
  type AnnouncementDTO,
  type AnnouncementScope,
  type NotificationErrorCode,
} from '@/modules/notifications/contracts/notification-contract';
import {
  createAnnouncementAction,
  markAnnouncementReadAction,
  togglePinAnnouncementAction,
} from '@/modules/notifications/actions';
import { KNOWN_NOTIFICATION_ERRORS, formatCommTime } from './comm-utils';

export interface AnnouncementClassOption {
  id: string;
  name: string;
  studentCount: number;
}

interface AnnouncementsBoardClientProps {
  locale: 'vi' | 'en';
  isTutor: boolean;
  initialAnnouncements: AnnouncementDTO[];
  classes?: AnnouncementClassOption[];
}

export function AnnouncementsBoardClient({
  locale,
  isTutor,
  initialAnnouncements,
  classes = [],
}: AnnouncementsBoardClientProps) {
  const t = useTranslations('communications');
  const tAnn = useTranslations('communications.announcements');

  const [announcements, setAnnouncements] =
    React.useState<AnnouncementDTO[]>(initialAnnouncements);

  // Create modal (Tutor)
  const [createOpen, setCreateOpen] = React.useState(false);
  const [classId, setClassId] = React.useState(classes[0]?.id ?? '');
  const [scope, setScope] = React.useState<AnnouncementScope>('CLASS');
  const [title, setTitle] = React.useState('');
  const [content, setContent] = React.useState('');
  const [isPinned, setIsPinned] = React.useState(false);

  // Receipts modal (Tutor)
  const [receiptsTarget, setReceiptsTarget] =
    React.useState<AnnouncementDTO | null>(null);

  const [busy, setBusy] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  // Student / Parent: mark unread announcements as read on client mount
  React.useEffect(() => {
    if (isTutor) return;
    const unread = announcements.filter((a) => !a.isReadByMe);
    for (const a of unread) {
      void markAnnouncementReadAction(a.id).catch(() => undefined);
    }
  }, [isTutor, announcements]);

  const selectedClass = classes.find((c) => c.id === classId);
  const estimatedAudienceCount = selectedClass?.studentCount ?? 0;

  const mapErr = (code: NotificationErrorCode) => {
    const safe = KNOWN_NOTIFICATION_ERRORS.includes(code)
      ? code
      : 'INTERNAL_ERROR';
    return t(`errors.${safe}`);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!classId) return;
    setBusy(true);
    setErrorMsg(null);
    const res = await createAnnouncementAction({
      classId,
      scope,
      title: title.trim(),
      content: content.trim(),
      isPinned,
    });
    setBusy(false);
    if (!res.success) {
      setErrorMsg(mapErr(res.errorCode));
      return;
    }
    setAnnouncements((prev) => [res.data, ...prev]);
    setCreateOpen(false);
    setTitle('');
    setContent('');
    setIsPinned(false);
  };

  const handleTogglePin = async (announcementId: string) => {
    const res = await togglePinAnnouncementAction(announcementId);
    if (!res.success) {
      setErrorMsg(mapErr(res.errorCode));
      return;
    }
    setAnnouncements((prev) =>
      prev.map((a) => (a.id === announcementId ? res.data : a)),
    );
  };

  return (
    <div className="space-y-4">
      {isTutor && (
        <div className="flex justify-end">
          <button
            type="button"
            disabled={classes.length === 0}
            onClick={() => setCreateOpen(true)}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#0EA5E9] to-[#0284C7] px-4 text-xs font-bold text-white shadow-lg shadow-[#0EA5E9]/20 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            <span>{tAnn('createBtn')}</span>
          </button>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-300"
        >
          {errorMsg}
        </div>
      )}

      {announcements.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#243244] bg-[#131E2B] p-10 text-center space-y-2">
          <Megaphone className="mx-auto h-7 w-7 text-slate-500" />
          <p className="text-xs text-slate-400">{tAnn('empty')}</p>
        </div>
      ) : (
        <div className="space-y-3">
          {announcements.map((ann) => (
            <article
              key={ann.id}
              className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {ann.isPinned && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                      <Pin className="h-3 w-3" />
                      <span>{tAnn('pinnedBadge')}</span>
                    </span>
                  )}
                  <span className="rounded bg-sky-500/15 px-2 py-0.5 text-[10px] font-bold text-sky-300">
                    {t(`announcementScopes.${ann.scope}`)}
                  </span>
                  <span className="text-[11px] font-semibold text-slate-400">
                    {ann.className}
                  </span>
                </div>
                <span className="text-[11px] text-slate-400">
                  {formatCommTime(ann.createdAt, locale)}
                </span>
              </div>

              <h3 className="text-sm font-bold text-white">{ann.title}</h3>
              <p className="text-xs text-slate-200 whitespace-pre-line">
                {ann.content}
              </p>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#1E293B] text-[11px]">
                <span className="text-slate-400">{ann.authorTutorName}</span>

                {isTutor ? (
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-[#0B131E] px-2.5 py-1 text-emerald-300 font-semibold">
                      {tAnn('readReceiptBadge', {
                        read: ann.readCount,
                        total: ann.recipientCount,
                      })}
                    </span>
                    <button
                      type="button"
                      onClick={() => setReceiptsTarget(ann)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#243244] bg-[#0B131E] px-2.5 py-1 text-sky-300"
                    >
                      <Eye className="h-3 w-3" />
                      <span>{tAnn('viewReceiptsBtn')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTogglePin(ann.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#243244] bg-[#0B131E] px-2.5 py-1 text-amber-300"
                    >
                      <Pin className="h-3 w-3" />
                    </button>
                  </div>
                ) : (
                  <span className="inline-flex items-center gap-1 text-emerald-300 font-semibold">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>{tAnn('markReadDone')}</span>
                  </span>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Create Announcement Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-lg rounded-2xl border border-[#1E293B] bg-[#0B131E] p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#1E293B] pb-3">
              <h2 className="text-sm font-bold text-white">
                {tAnn('createModalTitle')}
              </h2>
              <button type="button" onClick={() => setCreateOpen(false)} aria-label={t('common.close')}>
                <X className="h-4 w-4 text-slate-400" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    {tAnn('classLabel')}
                  </label>
                  <select
                    value={classId}
                    onChange={(e) => setClassId(e.target.value)}
                    className="h-9 w-full rounded-xl border border-[#243244] bg-[#131E2B] px-3 text-xs text-white"
                  >
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    {tAnn('scopeLabel')}
                  </label>
                  <select
                    value={scope}
                    onChange={(e) =>
                      setScope(e.target.value as AnnouncementScope)
                    }
                    className="h-9 w-full rounded-xl border border-[#243244] bg-[#131E2B] px-3 text-xs text-white"
                  >
                    {ANNOUNCEMENT_SCOPES.map((sc) => (
                      <option key={sc} value={sc}>
                        {t(`announcementScopes.${sc}`)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500/10 px-3 py-1.5 text-[11px] font-semibold text-sky-300">
                <Users className="h-3.5 w-3.5" />
                <span>
                  {tAnn('audiencePreview', { count: estimatedAudienceCount })}
                </span>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  {tAnn('titleLabel')}
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="h-9 w-full rounded-xl border border-[#243244] bg-[#131E2B] px-3 text-xs text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  {tAnn('contentLabel')}
                </label>
                <textarea
                  rows={4}
                  required
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  className="w-full rounded-xl border border-[#243244] bg-[#131E2B] p-3 text-xs text-white"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPinned}
                  onChange={(e) => setIsPinned(e.target.checked)}
                />
                <span>{tAnn('pinLabel')}</span>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="h-9 rounded-xl border border-[#243244] px-4 text-xs text-slate-300"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="h-9 rounded-xl bg-sky-500 px-4 text-xs font-bold text-slate-950"
                >
                  {tAnn('submitBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Read Receipts Modal */}
      {receiptsTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md rounded-2xl border border-[#1E293B] bg-[#0B131E] p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#1E293B] pb-3">
              <h2 className="text-sm font-bold text-white">
                {tAnn('receiptsModalTitle')}
              </h2>
              <button type="button" onClick={() => setReceiptsTarget(null)} aria-label={t('common.close')}>
                <X className="h-4 w-4 text-slate-400" />
              </button>
            </div>
            <div className="space-y-2 max-h-72 overflow-y-auto text-xs">
              {(receiptsTarget.receipts ?? []).map((rec) => (
                <div
                  key={rec.recipientUserId}
                  className="flex items-center justify-between rounded-xl border border-[#1E293B] bg-[#131E2B] px-3 py-2"
                >
                  <span className="font-semibold text-white">
                    {rec.recipientName}
                  </span>
                  <span
                    className={
                      rec.readAt ? 'text-emerald-300' : 'text-slate-400'
                    }
                  >
                    {rec.readAt
                      ? tAnn('readAtLabel', {
                          date: formatCommTime(rec.readAt, locale),
                        })
                      : tAnn('unreadLabel')}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
