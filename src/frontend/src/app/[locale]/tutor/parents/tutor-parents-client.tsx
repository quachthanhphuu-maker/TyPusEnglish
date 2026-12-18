'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import {
  CalendarOff,
  Check,
  CheckCircle2,
  Copy,
  HeartHandshake,
  Link2,
  Mail,
  MessageSquare,
  Plus,
  Send,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import {
  PARENT_INVITATION_MODES,
  type ActiveParentLinkDTO,
  type IssuedParentInvitationDTO,
  type ParentErrorCode,
  type ParentInvitationMode,
  type ParentInvitationSummaryDTO,
  type ParentLeaveRequestDTO,
  type ParentLinkRequestDTO,
  type ParentPedagogicalNoteDTO,
} from '@/modules/parents/contracts/parent-contract';
import {
  issueParentInvitationAction,
  replyParentPedagogicalNoteAction,
  resolveParentLeaveRequestAction,
  resolveParentLinkRequestAction,
  revokeParentInvitationAction,
  revokeParentLinkAction,
} from '@/modules/parents/actions';
import {
  KNOWN_PARENT_ERRORS,
  formatParentDateTime,
  formatParentShortDate,
} from '../../parent/_components/parent-helpers';

export interface TutorEnrollmentOption {
  enrollmentId: string;
  classId: string;
  className: string;
  studentName: string;
  hasAccount: boolean;
}

interface TutorParentsClientProps {
  locale: 'vi' | 'en';
  initialInvitations: ParentInvitationSummaryDTO[];
  initialLinkRequests: ParentLinkRequestDTO[];
  initialActiveLinks: ActiveParentLinkDTO[];
  initialLeaveRequests: ParentLeaveRequestDTO[];
  initialNotes: ParentPedagogicalNoteDTO[];
  enrollments: TutorEnrollmentOption[];
  initialClassFilter?: string;
}

type HubTab = 'LINKS' | 'REQUESTS' | 'INVITES' | 'LEAVE' | 'NOTES';

export function TutorParentsClient({
  locale,
  initialInvitations,
  initialLinkRequests,
  initialActiveLinks,
  initialLeaveRequests,
  initialNotes,
  enrollments,
  initialClassFilter,
}: TutorParentsClientProps) {
  const t = useTranslations('parents');
  const tHub = useTranslations('parents.tutorHub');
  const tModal = useTranslations('parents.tutorHub.issueModal');

  const [tab, setTab] = React.useState<HubTab>('LINKS');
  const [classFilter, setClassFilter] = React.useState(
    initialClassFilter ?? 'ALL',
  );

  const [invitations, setInvitations] =
    React.useState<ParentInvitationSummaryDTO[]>(initialInvitations);
  const [linkRequests, setLinkRequests] =
    React.useState<ParentLinkRequestDTO[]>(initialLinkRequests);
  const [activeLinks, setActiveLinks] =
    React.useState<ActiveParentLinkDTO[]>(initialActiveLinks);
  const [leaveRequests, setLeaveRequests] =
    React.useState<ParentLeaveRequestDTO[]>(initialLeaveRequests);
  const [notes, setNotes] =
    React.useState<ParentPedagogicalNoteDTO[]>(initialNotes);

  // Issue Invitation Modal
  const [issueOpen, setIssueOpen] = React.useState(false);
  const [enrollmentId, setEnrollmentId] = React.useState(
    enrollments[0]?.enrollmentId ?? '',
  );
  const [mode, setMode] = React.useState<ParentInvitationMode>('DIRECT_INVITE');
  const [recipientEmail, setRecipientEmail] = React.useState('');
  const [relationshipLabel, setRelationshipLabel] = React.useState('');
  const [expiresInDays, setExpiresInDays] = React.useState(7);
  const [issuedResult, setIssuedResult] =
    React.useState<IssuedParentInvitationDTO | null>(null);
  const [copiedKey, setCopiedKey] = React.useState<'url' | 'code' | null>(null);

  // Leave / Note inline drafts
  const [leaveNotes, setLeaveNotes] = React.useState<Record<string, string>>({});
  const [noteReplies, setNoteReplies] = React.useState<Record<string, string>>(
    {},
  );

  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const classOptions = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const e of enrollments) map.set(e.classId, e.className);
    for (const l of activeLinks) map.set(l.classId, l.className);
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [enrollments, activeLinks]);

  const mapErr = (code: ParentErrorCode) => {
    const safe = KNOWN_PARENT_ERRORS.includes(code) ? code : 'INTERNAL_ERROR';
    return t(`errors.${safe}`);
  };

  const filteredLinks = React.useMemo(
    () =>
      activeLinks.filter((l) =>
        classFilter === 'ALL' ? true : l.classId === classFilter,
      ),
    [activeLinks, classFilter],
  );
  const filteredRequests = React.useMemo(
    () =>
      linkRequests.filter((r) =>
        classFilter === 'ALL' ? true : r.classId === classFilter,
      ),
    [linkRequests, classFilter],
  );
  const filteredInvites = React.useMemo(
    () =>
      invitations.filter((inv) =>
        classFilter === 'ALL' ? true : inv.classId === classFilter,
      ),
    [invitations, classFilter],
  );
  const filteredLeave = React.useMemo(
    () =>
      leaveRequests.filter((lv) =>
        classFilter === 'ALL' ? true : lv.classId === classFilter,
      ),
    [leaveRequests, classFilter],
  );
  const filteredNotes = React.useMemo(
    () =>
      notes.filter((n) =>
        classFilter === 'ALL' ? true : n.classId === classFilter,
      ),
    [notes, classFilter],
  );

  const handleIssueInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!enrollmentId) return;
    setBusyId('issue');
    setErrorMsg(null);

    const res = await issueParentInvitationAction({
      enrollmentId,
      mode,
      recipientEmail: mode === 'DIRECT_INVITE' ? recipientEmail.trim() : null,
      relationshipLabel: relationshipLabel.trim() || null,
      expiresInDays: Number(expiresInDays),
    });
    setBusyId(null);

    if (!res.success) {
      setErrorMsg(mapErr(res.errorCode));
      return;
    }

    setInvitations((prev) => [res.data.invitation, ...prev]);
    setIssuedResult(res.data);
    setIssueOpen(false);
    setRecipientEmail('');
    setRelationshipLabel('');
    setTab('INVITES');
  };

  const handleCopy = async (text: string, which: 'url' | 'code') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(which);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Clipboard API unavailable in headless env
    }
  };

  const handleRevokeInvite = async (invitationId: string) => {
    setBusyId(invitationId);
    setErrorMsg(null);
    const res = await revokeParentInvitationAction(invitationId);
    setBusyId(null);
    if (!res.success) {
      setErrorMsg(mapErr(res.errorCode));
      return;
    }
    setInvitations((prev) =>
      prev.map((inv) =>
        inv.id === invitationId
          ? { ...inv, revokedAt: new Date().toISOString() }
          : inv,
      ),
    );
    setNotice(tHub('inviteRevokedSuccess'));
  };

  const handleResolveRequest = async (
    requestId: string,
    action: 'APPROVE' | 'REJECT',
  ) => {
    setBusyId(requestId);
    setErrorMsg(null);
    const res = await resolveParentLinkRequestAction(requestId, { action });
    setBusyId(null);
    if (!res.success) {
      setErrorMsg(mapErr(res.errorCode));
      return;
    }
    setLinkRequests((prev) =>
      prev.map((r) => (r.id === requestId ? res.data : r)),
    );
    setNotice(
      action === 'APPROVE'
        ? tHub('requestApprovedSuccess')
        : tHub('requestRejectedSuccess'),
    );
  };

  const handleRevokeLink = async (linkId: string) => {
    setBusyId(linkId);
    setErrorMsg(null);
    const res = await revokeParentLinkAction(linkId);
    setBusyId(null);
    if (!res.success) {
      setErrorMsg(mapErr(res.errorCode));
      return;
    }
    setActiveLinks((prev) =>
      prev.map((l) =>
        l.id === linkId
          ? { ...l, status: 'REVOKED', revokedAt: new Date().toISOString() }
          : l,
      ),
    );
    setNotice(tHub('linkRevokedSuccess'));
  };

  const handleResolveLeave = async (
    leaveId: string,
    action: 'APPROVE_EXCUSED' | 'REJECT',
  ) => {
    setBusyId(leaveId);
    setErrorMsg(null);
    const res = await resolveParentLeaveRequestAction(leaveId, {
      action,
      tutorResponseNote: (leaveNotes[leaveId] ?? '').trim() || null,
    });
    setBusyId(null);
    if (!res.success) {
      setErrorMsg(mapErr(res.errorCode));
      return;
    }
    setLeaveRequests((prev) =>
      prev.map((lv) => (lv.id === leaveId ? res.data : lv)),
    );
    setNotice(tHub('leaveResolvedSuccess'));
  };

  const handleReplyNote = async (noteId: string) => {
    const reply = (noteReplies[noteId] ?? '').trim();
    if (!reply) return;
    setBusyId(noteId);
    setErrorMsg(null);
    const res = await replyParentPedagogicalNoteAction(noteId, {
      tutorReply: reply,
    });
    setBusyId(null);
    if (!res.success) {
      setErrorMsg(mapErr(res.errorCode));
      return;
    }
    setNotes((prev) => prev.map((n) => (n.id === noteId ? res.data : n)));
    setNotice(tHub('replySentSuccess'));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white font-heading flex items-center gap-2">
            <HeartHandshake className="h-6 w-6 text-rose-400" />
            <span>{tHub('pageTitle')}</span>
          </h1>
          <p className="mt-1 text-xs text-slate-400 max-w-2xl">
            {tHub('pageSubtitle')}
          </p>
        </div>

        <button
          type="button"
          disabled={enrollments.length === 0}
          onClick={() => {
            setErrorMsg(null);
            setIssueOpen(true);
          }}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#0EA5E9] to-[#0284C7] px-4 text-xs font-bold text-white shadow-lg shadow-[#0EA5E9]/20 hover:opacity-95 disabled:opacity-50"
        >
          <Plus className="h-4 w-4" />
          <span>{tHub('issueBtn')}</span>
        </button>
      </div>

      {issuedResult && (
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 space-y-2.5 text-xs">
          <div className="flex items-center justify-between">
            <p className="font-bold text-emerald-300">
              {tHub('issuedBannerTitle')}
            </p>
            <button
              type="button"
              onClick={() => setIssuedResult(null)}
              aria-label={t('common.dismiss')}
              className="text-emerald-200 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-slate-300">{tHub('issuedUrlLabel')}</span>
            <code className="rounded bg-[#0B131E] px-2 py-1 text-sky-300">
              {issuedResult.inviteUrl}
            </code>
            <button
              type="button"
              onClick={() => handleCopy(issuedResult.inviteUrl, 'url')}
              className="inline-flex items-center gap-1 rounded-lg bg-[#0B131E] px-2 py-1 text-[11px] font-semibold text-white"
            >
              <Copy className="h-3 w-3" />
              <span>
                {copiedKey === 'url' ? t('common.copied') : t('common.copy')}
              </span>
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-slate-300">{tHub('issuedCodeLabel')}</span>
            <code className="rounded bg-[#0B131E] px-2 py-1 font-bold text-amber-300">
              {issuedResult.rawTokenOrCode}
            </code>
            <button
              type="button"
              onClick={() => handleCopy(issuedResult.rawTokenOrCode, 'code')}
              className="inline-flex items-center gap-1 rounded-lg bg-[#0B131E] px-2 py-1 text-[11px] font-semibold text-white"
            >
              <Copy className="h-3 w-3" />
              <span>
                {copiedKey === 'code' ? t('common.copied') : t('common.copy')}
              </span>
            </button>
          </div>
        </div>
      )}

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

      {/* Filter & Navigation Tabs */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#1E293B] bg-[#131E2B] p-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['LINKS', tHub('tabLinks', { count: filteredLinks.length })],
              [
                'REQUESTS',
                tHub('tabRequests', {
                  count: filteredRequests.filter((r) => r.status === 'PENDING')
                    .length,
                }),
              ],
              ['INVITES', tHub('tabInvites', { count: filteredInvites.length })],
              [
                'LEAVE',
                tHub('tabLeave', {
                  count: filteredLeave.filter((lv) => lv.status === 'PENDING')
                    .length,
                }),
              ],
              ['NOTES', tHub('tabNotes', { count: filteredNotes.length })],
            ] as Array<[HubTab, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                tab === key
                  ? 'bg-sky-500 text-slate-950'
                  : 'bg-[#0B131E] text-slate-300 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <select
          value={classFilter}
          onChange={(e) => setClassFilter(e.target.value)}
          className="h-9 rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs text-white"
        >
          <option value="ALL">{t('common.allClasses')}</option>
          {classOptions.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      {/* TAB 1: Active Links (07-001..002, 07-006..007) */}
      {tab === 'LINKS' && (
        <section className="space-y-3">
          {filteredLinks.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#243244] bg-[#131E2B] p-10 text-center text-xs text-slate-400">
              {tHub('activeLinksEmpty')}
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {filteredLinks.map((lnk) => (
                <div
                  key={lnk.id}
                  className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-white">
                        {lnk.parentName}
                        {lnk.relationshipLabel ? ` (${lnk.relationshipLabel})` : ''}
                      </p>
                      {lnk.parentEmail && (
                        <p className="text-[11px] text-slate-400">
                          {lnk.parentEmail}
                        </p>
                      )}
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        lnk.status === 'ACTIVE'
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-slate-700 text-slate-300'
                      }`}
                    >
                      {t(`linkStatuses.${lnk.status}`)}
                    </span>
                  </div>

                  <div className="rounded-xl border border-[#1E293B] bg-[#0B131E] p-3 text-xs space-y-1">
                    <p className="font-semibold text-sky-300">
                      {lnk.studentName} — {lnk.className}
                    </p>
                    <span className="inline-block rounded bg-slate-800 px-2 py-0.5 text-[10px] text-slate-300">
                      {lnk.hasStudentAccount
                        ? t('common.linkedAccount')
                        : t('common.offlineProfile')}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>{formatParentShortDate(lnk.linkedAt, locale)}</span>
                    {lnk.status === 'ACTIVE' && (
                      <button
                        type="button"
                        disabled={busyId === lnk.id}
                        onClick={() => handleRevokeLink(lnk.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-rose-500/15 px-2.5 py-1 text-[11px] font-semibold text-rose-300 hover:bg-rose-500/25 disabled:opacity-50"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>{tHub('revokeLinkBtn')}</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB 2: Pending Link Requests (07-005..006) */}
      {tab === 'REQUESTS' && (
        <section className="space-y-3">
          {filteredRequests.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#243244] bg-[#131E2B] p-10 text-center text-xs text-slate-400">
              {tHub('requestsEmpty')}
            </div>
          ) : (
            <div className="space-y-3">
              {filteredRequests.map((req) => (
                <div
                  key={req.id}
                  className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-white">
                        {req.parentName}
                      </span>
                      {req.relationshipLabel && (
                        <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] text-slate-300">
                          {req.relationshipLabel}
                        </span>
                      )}
                      <span className="rounded-full bg-sky-500/15 px-2 py-0.5 text-[10px] font-semibold text-sky-300">
                        {t(`requestStatuses.${req.status}`)}
                      </span>
                    </div>
                    <p className="text-xs text-sky-300">
                      {req.studentName} • {req.className}
                    </p>
                    {req.message && (
                      <p className="text-xs text-slate-300 italic">
                        {req.message}
                      </p>
                    )}
                  </div>

                  {req.status === 'PENDING' && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busyId === req.id}
                        onClick={() => handleResolveRequest(req.id, 'APPROVE')}
                        className="inline-flex h-9 items-center gap-1 rounded-xl bg-emerald-500 px-3 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>{tHub('approveBtn')}</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyId === req.id}
                        onClick={() => handleResolveRequest(req.id, 'REJECT')}
                        className="inline-flex h-9 items-center gap-1 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 text-xs font-semibold text-rose-300 hover:bg-rose-500/20 disabled:opacity-50"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>{tHub('rejectBtn')}</span>
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB 3: Issued Invitations */}
      {tab === 'INVITES' && (
        <section className="space-y-3">
          {filteredInvites.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#243244] bg-[#131E2B] p-10 text-center text-xs text-slate-400">
              {tHub('invitesEmpty')}
            </div>
          ) : (
            <div className="space-y-3">
              {filteredInvites.map((inv) => (
                <div
                  key={inv.id}
                  className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-sky-500/15 px-2 py-0.5 text-[10px] font-bold text-sky-300">
                        {t(`modes.${inv.mode}`)}
                      </span>
                      {inv.redeemedAt && (
                        <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                          {tHub('redeemedBadge')}
                        </span>
                      )}
                      {inv.revokedAt && (
                        <span className="rounded bg-rose-500/15 px-2 py-0.5 text-[10px] font-bold text-rose-300">
                          {tHub('revokedBadge')}
                        </span>
                      )}
                    </div>
                    <p className="font-bold text-white">
                      {inv.studentName} — {inv.className}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {inv.recipientEmailMasked ?? inv.codeHint ?? ''} •{' '}
                      {formatParentShortDate(inv.expiresAt, locale)}
                    </p>
                  </div>

                  {!inv.revokedAt && !inv.redeemedAt && (
                    <button
                      type="button"
                      disabled={busyId === inv.id}
                      onClick={() => handleRevokeInvite(inv.id)}
                      className="inline-flex h-8 items-center gap-1 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 text-xs font-semibold text-rose-300 hover:bg-rose-500/20 disabled:opacity-50"
                    >
                      <span>{tHub('revokeInviteBtn')}</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB 4: Leave Requests (07-019) */}
      {tab === 'LEAVE' && (
        <section className="space-y-3">
          {filteredLeave.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#243244] bg-[#131E2B] p-10 text-center space-y-2">
              <CalendarOff className="mx-auto h-7 w-7 text-slate-500" />
              <p className="text-xs text-slate-400">{tHub('leaveEmpty')}</p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredLeave.map((lv) => (
                <div
                  key={lv.id}
                  className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-white">
                        {lv.studentName} ({lv.parentName}) — {lv.lessonTitle}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {lv.className} •{' '}
                        {formatParentDateTime(lv.lessonStartAt, locale)}
                      </p>
                    </div>
                    <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-[10px] font-bold text-sky-300">
                      {t(`leaveStatuses.${lv.status}`)}
                    </span>
                  </div>

                  <p className="text-xs text-slate-200">{lv.reason}</p>

                  {lv.requestMakeup && (
                    <p className="text-[11px] font-semibold text-amber-300">
                      {tHub('makeupRequestedBadge', {
                        time: lv.preferredMakeupTimeNote ?? '',
                      })}
                    </p>
                  )}

                  {lv.status === 'PENDING' && (
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      <input
                        type="text"
                        value={leaveNotes[lv.id] ?? ''}
                        onChange={(e) =>
                          setLeaveNotes((prev) => ({
                            ...prev,
                            [lv.id]: e.target.value,
                          }))
                        }
                        placeholder={tHub('tutorNotePlaceholder')}
                        className="h-9 flex-1 rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs text-white"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={busyId === lv.id}
                          onClick={() =>
                            handleResolveLeave(lv.id, 'APPROVE_EXCUSED')
                          }
                          className="h-9 rounded-xl bg-emerald-500 px-3 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                        >
                          {tHub('approveLeaveBtn')}
                        </button>
                        <button
                          type="button"
                          disabled={busyId === lv.id}
                          onClick={() => handleResolveLeave(lv.id, 'REJECT')}
                          className="h-9 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 text-xs font-semibold text-rose-300 disabled:opacity-50"
                        >
                          {tHub('rejectLeaveBtn')}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB 5: Goal Discussions & Teaching Feedback (07-021..022) */}
      {tab === 'NOTES' && (
        <section className="space-y-3">
          {filteredNotes.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#243244] bg-[#131E2B] p-10 text-center space-y-2">
              <MessageSquare className="mx-auto h-7 w-7 text-slate-500" />
              <p className="text-xs text-slate-400">{tHub('notesEmpty')}</p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredNotes.map((note) => (
                <div
                  key={note.id}
                  className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-violet-500/15 px-2 py-0.5 text-[10px] font-bold text-violet-300">
                        {t(`noteCategories.${note.category}`)}
                      </span>
                      <span className="text-xs font-bold text-white">
                        {note.authorName} • {note.studentName}
                      </span>
                    </div>
                    <span className="text-[10px] text-slate-400">
                      {formatParentDateTime(note.createdAt, locale)}
                    </span>
                  </div>

                  <p className="text-xs text-slate-200 whitespace-pre-line">
                    {note.content}
                  </p>

                  {note.tutorReply ? (
                    <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-100">
                      <p className="font-bold text-emerald-300 mb-0.5">
                        {t('portal.progress.tutorReplyHeading')}
                      </p>
                      <p>{note.tutorReply}</p>
                    </div>
                  ) : (
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={noteReplies[note.id] ?? ''}
                        onChange={(e) =>
                          setNoteReplies((prev) => ({
                            ...prev,
                            [note.id]: e.target.value,
                          }))
                        }
                        placeholder={tHub('replyPlaceholder')}
                        className="h-9 flex-1 rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs text-white"
                      />
                      <button
                        type="button"
                        disabled={busyId === note.id}
                        onClick={() => handleReplyNote(note.id)}
                        className="inline-flex h-9 items-center gap-1 rounded-xl bg-sky-500 px-3 text-xs font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
                      >
                        <Send className="h-3.5 w-3.5" />
                        <span>{tHub('sendReplyBtn')}</span>
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Issue Parent Invite Modal */}
      {issueOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-lg rounded-2xl border border-[#1E293B] bg-[#0B131E] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#1E293B] pb-3">
              <div className="flex items-center gap-2">
                <UserPlus className="h-4 w-4 text-sky-400" />
                <h2 className="text-sm font-bold text-white">
                  {tModal('title')}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIssueOpen(false)}
                aria-label={t('common.close')}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleIssueInvite} className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  {tModal('enrollmentLabel')}
                </label>
                <select
                  required
                  value={enrollmentId}
                  onChange={(e) => setEnrollmentId(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[#243244] bg-[#131E2B] px-3 text-xs text-white"
                >
                  {enrollments.map((enr) => (
                    <option key={enr.enrollmentId} value={enr.enrollmentId}>
                      {enr.studentName} — {enr.className}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  {tModal('modeLabel')}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {PARENT_INVITATION_MODES.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMode(m)}
                      className={`h-10 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 ${
                        mode === m
                          ? 'border-sky-500 bg-sky-500/15 text-sky-300'
                          : 'border-[#243244] bg-[#131E2B] text-slate-300'
                      }`}
                    >
                      {m === 'DIRECT_INVITE' ? (
                        <Mail className="h-3.5 w-3.5" />
                      ) : (
                        <Link2 className="h-3.5 w-3.5" />
                      )}
                      <span>{t(`modes.${m}`)}</span>
                    </button>
                  ))}
                </div>
              </div>

              {mode === 'DIRECT_INVITE' && (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    {tModal('emailLabel')}
                  </label>
                  <input
                    type="email"
                    required
                    value={recipientEmail}
                    onChange={(e) => setRecipientEmail(e.target.value)}
                    placeholder={tModal('emailPlaceholder')}
                    className="h-10 w-full rounded-xl border border-[#243244] bg-[#131E2B] px-3 text-xs text-white"
                  />
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    {tModal('relationshipLabel')}
                  </label>
                  <input
                    type="text"
                    value={relationshipLabel}
                    onChange={(e) => setRelationshipLabel(e.target.value)}
                    placeholder={tModal('relationshipPlaceholder')}
                    className="h-10 w-full rounded-xl border border-[#243244] bg-[#131E2B] px-3 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    {tModal('expiresDaysLabel')}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    required
                    value={expiresInDays}
                    onChange={(e) => setExpiresInDays(Number(e.target.value))}
                    className="h-10 w-full rounded-xl border border-[#243244] bg-[#131E2B] px-3 text-xs text-white"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIssueOpen(false)}
                  className="h-9 rounded-xl border border-[#243244] bg-[#131E2B] px-4 text-xs font-semibold text-slate-300"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={busyId === 'issue'}
                  className="h-9 rounded-xl bg-sky-500 px-4 text-xs font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
                >
                  {busyId === 'issue'
                    ? t('common.saving')
                    : tModal('submitBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
