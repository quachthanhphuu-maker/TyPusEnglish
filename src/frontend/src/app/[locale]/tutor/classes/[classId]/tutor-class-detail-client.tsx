'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  ArrowLeft,
  BarChart3,
  Calendar,
  Check,
  Copy,
  KeyRound,
  Link2,
  Mail,
  Pencil,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  PROFICIENCY_LEVELS,
  type ActiveDirectInviteSummaryDTO,
  type ClassJoinRequestTutorDTO,
  type IssuedClassCodeDTO,
  type IssuedDirectInviteDTO,
  type ProficiencyLevel,
  type TutorClassDetailDTO,
  type TutorStudentProfileDTO,
} from '@/modules/classes/contracts/class-contract';
import {
  enrollStudentInClassAction,
  getOrCreateClassInviteLinkAction,
  issueDirectStudentInviteAction,
  removeStudentFromClassAction,
  resolveClassJoinRequestAction,
  revokeClassInvitationAction,
  rotateClassJoinCodeAction,
  updateClassAction,
} from '@/modules/classes/actions';
import { ClassFormModal } from '@/components/tutor/class-form-modal';
import { ClassAssignmentsSection } from '@/components/tutor/class-assignments-section';

interface TutorClassDetailClientProps {
  locale: 'vi' | 'en';
  initialDetail: TutorClassDetailDTO;
  initialJoinRequests: ClassJoinRequestTutorDTO[];
  initialDirectInvitations: ActiveDirectInviteSummaryDTO[];
  initialAvailableStudents: TutorStudentProfileDTO[];
}

export function TutorClassDetailClient({
  locale,
  initialDetail,
  initialJoinRequests,
  initialDirectInvitations,
  initialAvailableStudents,
}: TutorClassDetailClientProps) {
  const router = useRouter();
  const isEn = locale === 'en';
  const tClasses = useTranslations('classes');
  const tDetail = useTranslations('classes.tutorDetail');
  const tEnroll = useTranslations('classes.tutorDetail.enrollModal');
  const tLessons = useTranslations('lessons');
  const tReports = useTranslations('reports');
  const tTuition = useTranslations('tuition');

  const [detail, setDetail] = React.useState<TutorClassDetailDTO>(initialDetail);
  const [joinRequests, setJoinRequests] =
    React.useState<ClassJoinRequestTutorDTO[]>(initialJoinRequests);
  const [directInvitations, setDirectInvitations] =
    React.useState<ActiveDirectInviteSummaryDTO[]>(initialDirectInvitations);
  const [availableStudents, setAvailableStudents] =
    React.useState<TutorStudentProfileDTO[]>(initialAvailableStudents);

  const [editClassOpen, setEditClassOpen] = React.useState(false);
  const [enrollOpen, setEnrollOpen] = React.useState(false);
  const [enrollTab, setEnrollTab] = React.useState<'existing' | 'manual'>(
    initialAvailableStudents.length > 0 ? 'existing' : 'manual',
  );

  // Enroll existing state
  const [selectedProfileId, setSelectedProfileId] = React.useState(
    initialAvailableStudents[0]?.id ?? '',
  );

  // Enroll new manual profile state
  const [fullName, setFullName] = React.useState('');
  const [displayName, setDisplayName] = React.useState('');
  const [contactEmail, setContactEmail] = React.useState('');
  const [contactPhone, setContactPhone] = React.useState('');
  const [gradeLevel, setGradeLevel] = React.useState(initialDetail.gradeLevel);
  const [proficiencyLevel, setProficiencyLevel] = React.useState<ProficiencyLevel>(
    initialDetail.proficiencyLevel,
  );
  const [proficiencyTag, setProficiencyTag] = React.useState('');
  const [learningGoals, setLearningGoals] = React.useState('');
  const [tutorNotes, setTutorNotes] = React.useState('');

  // Direct invite form state
  const [recipientEmail, setRecipientEmail] = React.useState('');
  const [targetProfileId, setTargetProfileId] = React.useState('');
  const [expiresInDays, setExpiresInDays] = React.useState(7);
  const [inviteLocale, setInviteLocale] = React.useState<'vi' | 'en'>(locale);
  const [issuedDirectInvite, setIssuedDirectInvite] =
    React.useState<IssuedDirectInviteDTO | null>(null);

  // Class code state
  const [maxUses, setMaxUses] = React.useState(detail.activeClassCode?.maxUses ?? 15);
  const [issuedClassCode, setIssuedClassCode] = React.useState<IssuedClassCodeDTO | null>(
    null,
  );

  // Join request link selection map: requestId -> profileId | ''
  const [requestProfileSelections, setRequestProfileSelections] = React.useState<
    Record<string, string>
  >(() => {
    const map: Record<string, string> = {};
    for (const req of initialJoinRequests) {
      map[req.requestId] = req.candidateManualProfiles[0]?.profileId ?? '';
    }
    return map;
  });

  const [copiedKey, setCopiedKey] = React.useState<string | null>(null);
  const [busyAction, setBusyAction] = React.useState<string | null>(null);
  const [inviteModal, setInviteModal] = React.useState<{
    code: string;
    inviteUrl: string;
  } | null>(null);
  const [banner, setBanner] = React.useState<{
    tone: 'success' | 'error';
    text: string;
  } | null>(null);

  React.useEffect(() => {
    setDetail(initialDetail);
  }, [initialDetail]);

  const activeMembers = detail.members.filter((m) => m.status === 'ACTIVE');
  const pendingRequests = joinRequests.filter((r) => r.status === 'PENDING');
  const isArchived = detail.status === 'ARCHIVED';
  const isAtCapacity = activeMembers.length >= detail.maxStudents;

  const unlinkedCandidateProfiles = React.useMemo(() => {
    const map = new Map<string, { id: string; name: string }>();
    for (const m of activeMembers) {
      if (!m.hasAccount) {
        map.set(m.studentProfileId, { id: m.studentProfileId, name: m.fullName });
      }
    }
    for (const s of availableStudents) {
      if (!s.hasAccount && !map.has(s.id)) {
        map.set(s.id, { id: s.id, name: s.fullName });
      }
    }
    return Array.from(map.values());
  }, [activeMembers, availableStudents]);

  const formatDate = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return new Intl.DateTimeFormat(isEn ? 'en-US' : 'vi-VN', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    }).format(d);
  };

  const handleCopy = async (key: string, value: string) => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
      }
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // Ignore clipboard failures in restricted environments
    }
  };

  const handleGetInviteLink = async () => {
    if (busyAction) return;
    setBusyAction('invite-link');
    setBanner(null);
    try {
      const result = await getOrCreateClassInviteLinkAction(detail.id);
      if (!result.success) {
        setBanner({ tone: 'error', text: tClasses(`errors.${result.errorCode}`) });
        return;
      }
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const inviteUrl = `${origin}/${locale}/invite?code=${encodeURIComponent(result.data.code)}`;
      let copied = false;
      try {
        if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(inviteUrl);
          copied = true;
        }
      } catch {
        copied = false;
      }
      if (copied) {
        setBanner({
          tone: 'success',
          text: isEn
            ? `Invite link copied! Code: ${result.data.code}`
            : `Đã sao chép link mời! Mã lớp: ${result.data.code}`,
        });
      } else {
        setInviteModal({ code: result.data.code, inviteUrl });
      }
    } catch {
      setBanner({ tone: 'error', text: tClasses('errors.INTERNAL_ERROR') });
    } finally {
      setBusyAction(null);
    }
  };

  const handleEnrollSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busyAction) return;
    setBusyAction('enroll');
    setBanner(null);

    try {
      const result =
        enrollTab === 'existing'
          ? await enrollStudentInClassAction(detail.id, {
              studentProfileId: selectedProfileId,
            })
          : await enrollStudentInClassAction(detail.id, {
              newStudent: {
                fullName: fullName.trim(),
                displayName: displayName.trim() || null,
                contactEmail: contactEmail.trim() || null,
                contactPhone: contactPhone.trim() || null,
                gradeLevel: gradeLevel.trim() || null,
                proficiencyLevel,
                proficiencyTag: proficiencyTag.trim() || null,
                learningGoals: learningGoals.trim() || null,
                tutorNotes: tutorNotes.trim() || null,
              },
            });

      if (!result.success) {
        setBanner({ tone: 'error', text: tClasses(`errors.${result.errorCode}`) });
        return;
      }

      setDetail((prev) => {
        const filtered = prev.members.filter(
          (m) => m.enrollmentId !== result.data.enrollmentId,
        );
        return {
          ...prev,
          studentCount: prev.studentCount + 1,
          members: [...filtered, result.data],
        };
      });
      if (enrollTab === 'existing') {
        setAvailableStudents((prev) =>
          prev.filter((s) => s.id !== result.data.studentProfileId),
        );
      } else {
        setFullName('');
        setDisplayName('');
        setContactEmail('');
        setContactPhone('');
        setProficiencyTag('');
        setLearningGoals('');
        setTutorNotes('');
      }
      setEnrollOpen(false);
      setBanner({ tone: 'success', text: tDetail('studentEnrolledSuccess') });
      router.refresh();
    } catch {
      setBanner({ tone: 'error', text: tClasses('errors.INTERNAL_ERROR') });
    } finally {
      setBusyAction(null);
    }
  };

  const handleRemoveMember = async (enrollmentId: string) => {
    if (busyAction) return;
    setBusyAction(`remove-${enrollmentId}`);
    setBanner(null);
    try {
      const result = await removeStudentFromClassAction(detail.id, enrollmentId);
      if (!result.success) {
        setBanner({ tone: 'error', text: tClasses(`errors.${result.errorCode}`) });
        return;
      }
      setDetail((prev) => ({
        ...prev,
        studentCount: Math.max(0, prev.studentCount - 1),
        members: prev.members.map((m) =>
          m.enrollmentId === enrollmentId
            ? { ...m, status: 'REMOVED', removedAt: result.data.removedAt }
            : m,
        ),
      }));
      setBanner({ tone: 'success', text: tDetail('studentRemovedSuccess') });
      router.refresh();
    } catch {
      setBanner({ tone: 'error', text: tClasses('errors.INTERNAL_ERROR') });
    } finally {
      setBusyAction(null);
    }
  };

  const handleIssueDirectInvite = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busyAction) return;
    setBusyAction('issue-direct');
    setBanner(null);
    try {
      const result = await issueDirectStudentInviteAction(detail.id, {
        recipientEmail: recipientEmail.trim(),
        targetProfileId: targetProfileId || null,
        locale: inviteLocale,
        expiresInDays: Number(expiresInDays) || 7,
      });
      if (!result.success) {
        setBanner({ tone: 'error', text: tClasses(`errors.${result.errorCode}`) });
        return;
      }
      setIssuedDirectInvite(result.data);
      const linkedProfile = unlinkedCandidateProfiles.find(
        (p) => p.id === result.data.targetProfileId,
      );
      setDirectInvitations((prev) => [
        {
          invitationId: result.data.invitationId,
          recipientEmail: result.data.recipientEmail,
          targetProfileId: result.data.targetProfileId,
          targetProfileName: linkedProfile?.name ?? null,
          expiresAt: result.data.expiresAt,
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ]);
      setRecipientEmail('');
      setBanner({ tone: 'success', text: tDetail('inviteIssuedSuccess') });
      router.refresh();
    } catch {
      setBanner({ tone: 'error', text: tClasses('errors.INTERNAL_ERROR') });
    } finally {
      setBusyAction(null);
    }
  };

  const handleRotateJoinCode = async () => {
    if (busyAction) return;
    setBusyAction('rotate-code');
    setBanner(null);
    try {
      const result = await rotateClassJoinCodeAction(detail.id, {
        maxUses: Number(maxUses) || 15,
      });
      if (!result.success) {
        setBanner({ tone: 'error', text: tClasses(`errors.${result.errorCode}`) });
        return;
      }
      setIssuedClassCode(result.data);
      setDetail((prev) => ({
        ...prev,
        activeClassCode: {
          invitationId: result.data.invitationId,
          codeHint: result.data.codeHint,
          usedCount: 0,
          maxUses: result.data.maxUses,
          expiresAt: result.data.expiresAt,
        },
      }));
      setBanner({ tone: 'success', text: tDetail('codeRotatedSuccess') });
      router.refresh();
    } catch {
      setBanner({ tone: 'error', text: tClasses('errors.INTERNAL_ERROR') });
    } finally {
      setBusyAction(null);
    }
  };

  const handleRevokeInvitation = async (
    invitationId: string,
    kind: 'direct' | 'code',
  ) => {
    if (busyAction) return;
    setBusyAction(`revoke-${invitationId}`);
    setBanner(null);
    try {
      const result = await revokeClassInvitationAction(detail.id, invitationId);
      if (!result.success) {
        setBanner({ tone: 'error', text: tClasses(`errors.${result.errorCode}`) });
        return;
      }
      if (kind === 'direct') {
        setDirectInvitations((prev) =>
          prev.filter((inv) => inv.invitationId !== invitationId),
        );
        if (issuedDirectInvite?.invitationId === invitationId) {
          setIssuedDirectInvite(null);
        }
      } else {
        setIssuedClassCode(null);
        setDetail((prev) => ({ ...prev, activeClassCode: null }));
      }
      setBanner({ tone: 'success', text: tDetail('inviteRevokedSuccess') });
      router.refresh();
    } catch {
      setBanner({ tone: 'error', text: tClasses('errors.INTERNAL_ERROR') });
    } finally {
      setBusyAction(null);
    }
  };

  const handleResolveJoinRequest = async (
    requestId: string,
    decision: 'APPROVE' | 'REJECT',
  ) => {
    if (busyAction) return;
    setBusyAction(`req-${requestId}`);
    setBanner(null);
    try {
      const linkToProfileId =
        decision === 'APPROVE' ? requestProfileSelections[requestId] || null : null;
      const result = await resolveClassJoinRequestAction(detail.id, requestId, {
        decision,
        linkToProfileId,
      });
      if (!result.success) {
        setBanner({ tone: 'error', text: tClasses(`errors.${result.errorCode}`) });
        return;
      }
      setJoinRequests((prev) =>
        prev.map((r) =>
          r.requestId === requestId ? { ...r, status: result.data.status } : r,
        ),
      );
      setBanner({
        tone: 'success',
        text:
          decision === 'APPROVE'
            ? tDetail('requestApprovedSuccess')
            : tDetail('requestRejectedSuccess'),
      });
      router.refresh();
    } catch {
      setBanner({ tone: 'error', text: tClasses('errors.INTERNAL_ERROR') });
    } finally {
      setBusyAction(null);
    }
  };

  const subjectLabel =
    detail.subjectCode === 'OTHER' && detail.customSubjectLabel
      ? detail.customSubjectLabel
      : tClasses(`subjects.${detail.subjectCode}`);
  const displayTitle = detail.name;

  return (
    <div className="space-y-6">
      <div>
        <Link
          href={`/${locale}/tutor/classes`}
          className="inline-flex items-center gap-2 text-xs font-semibold text-slate-400 transition-colors hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>{tDetail('backToClasses')}</span>
        </Link>
      </div>

      {isArchived && (
        <div
          role="alert"
          className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs font-medium text-amber-200"
        >
          {tDetail('archivedBanner')}
        </div>
      )}

      {banner && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-xs font-medium ${
            banner.tone === 'success'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
              : 'border-rose-500/30 bg-rose-500/10 text-rose-200'
          }`}
        >
          {banner.text}
        </div>
      )}

      <header className="rounded-2xl border border-[#1E293B] bg-gradient-to-br from-[#152536] to-[#111A26] p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  isArchived
                    ? 'bg-slate-500/20 text-slate-300'
                    : 'bg-emerald-500/15 text-emerald-300'
                }`}
              >
                {tClasses(`statuses.${detail.status}`)}
              </span>
              <span className="rounded-full border border-[#243244] bg-[#0B131E] px-2.5 py-0.5 text-[11px] font-semibold text-[#38BDF8]">
                {tClasses(`classTypes.${detail.classType}`)}
              </span>
              <span className="rounded-full border border-[#243244] bg-[#0B131E] px-2.5 py-0.5 text-[11px] text-slate-300">
                {subjectLabel} · {detail.gradeLevel}
              </span>
            </div>

            <h1 className="mt-3 text-2xl font-extrabold text-white sm:text-3xl">
              {displayTitle}
            </h1>
            <p className="mt-3 text-xs text-slate-400">
              {tClasses('tutorList.capacityLabel', {
                current: activeMembers.length,
                max: detail.maxStudents,
              })}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/${locale}/tutor/classes/${detail.id}/lessons`}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-sky-500/30 bg-sky-500/10 px-3.5 text-xs font-semibold text-sky-300 hover:bg-sky-500/20"
            >
              <Calendar className="h-3.5 w-3.5" />
              <span>{tLessons('classTabBtn')}</span>
            </Link>
            <Link
              href={`/${locale}/tutor/classes/${detail.id}/reports`}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20"
            >
              <BarChart3 className="h-3.5 w-3.5" />
              <span>{tReports('classTabBtn')}</span>
            </Link>
            <Link
              href={`/${locale}/tutor/classes/${detail.id}/tuition`}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 text-xs font-semibold text-amber-300 hover:bg-amber-500/20"
            >
              <Wallet className="h-3.5 w-3.5" />
              <span>{tTuition('classTabBtn')}</span>
            </Link>
            <button
              type="button"
              onClick={() => setEditClassOpen(true)}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#1E293B] bg-[#0B131E] px-3.5 text-xs font-semibold text-slate-200 hover:border-[#334155] hover:text-white"
            >
              <Pencil className="h-3.5 w-3.5" />
              <span>{tDetail('editClass')}</span>
            </button>
            <button
              type="button"
              disabled={busyAction === 'invite-link' || isArchived}
              onClick={handleGetInviteLink}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#0EA5E9]/30 bg-[#0EA5E9]/10 px-3.5 text-xs font-semibold text-[#38BDF8] hover:bg-[#0EA5E9]/20 disabled:opacity-50"
            >
              <Link2 className="h-3.5 w-3.5" />
              <span>{isEn ? 'Get invite link / code' : 'Lấy link / mã mời'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Enroll Student Modal */}
      {enrollOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="enroll-student-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
        >
          <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#1E293B] bg-[#131E2B] p-6 text-slate-200 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#1E293B] pb-4">
              <h2 id="enroll-student-modal-title" className="text-lg font-extrabold text-white">
                {tEnroll('title')}
              </h2>
              <button
                type="button"
                onClick={() => setEnrollOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#1E293B] bg-[#0B131E] text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setEnrollTab('existing')}
                className={`h-9 rounded-xl border text-xs font-semibold transition-colors ${
                  enrollTab === 'existing'
                    ? 'border-[#0EA5E9] bg-[#0EA5E9]/15 text-[#38BDF8]'
                    : 'border-[#1E293B] bg-[#0B131E] text-slate-400 hover:text-white'
                }`}
              >
                {tEnroll('tabExisting')}
              </button>
              <button
                type="button"
                onClick={() => setEnrollTab('manual')}
                className={`h-9 rounded-xl border text-xs font-semibold transition-colors ${
                  enrollTab === 'manual'
                    ? 'border-[#0EA5E9] bg-[#0EA5E9]/15 text-[#38BDF8]'
                    : 'border-[#1E293B] bg-[#0B131E] text-slate-400 hover:text-white'
                }`}
              >
                {tEnroll('tabManual')}
              </button>
            </div>

            <form onSubmit={handleEnrollSubmit} className="mt-5 space-y-4">
              {enrollTab === 'existing' ? (
                availableStudents.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-[#334155] p-5 text-center text-xs text-slate-400">
                    {tEnroll('noAvailableProfiles')}
                  </p>
                ) : (
                  <div>
                    <label className="block text-xs font-semibold text-slate-300">
                      {tEnroll('selectProfileLabel')} *
                    </label>
                    <select
                      required
                      value={selectedProfileId}
                      onChange={(e) => setSelectedProfileId(e.target.value)}
                      className="mt-1.5 h-10 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-xs text-white outline-none focus:border-[#0EA5E9]"
                    >
                      {availableStudents.map((stu) => (
                        <option key={stu.id} value={stu.id}>
                          {stu.fullName}
                          {stu.contactEmail ? ` — ${stu.contactEmail}` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                )
              ) : (
                <>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-semibold text-slate-300">
                        {tEnroll('fullNameLabel')} *
                      </label>
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder={tEnroll('fullNamePlaceholder')}
                        className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-xs text-white outline-none focus:border-[#0EA5E9]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-300">
                        {tEnroll('displayNameLabel')}
                      </label>
                      <input
                        type="text"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder={tEnroll('displayNamePlaceholder')}
                        className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-xs text-white outline-none focus:border-[#0EA5E9]"
                      />
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-semibold text-slate-300">
                        {tEnroll('contactEmailLabel')}
                      </label>
                      <input
                        type="email"
                        value={contactEmail}
                        onChange={(e) => setContactEmail(e.target.value)}
                        placeholder={tEnroll('contactEmailPlaceholder')}
                        className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-xs text-white outline-none focus:border-[#0EA5E9]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-300">
                        {tEnroll('contactPhoneLabel')}
                      </label>
                      <input
                        type="text"
                        value={contactPhone}
                        onChange={(e) => setContactPhone(e.target.value)}
                        placeholder={tEnroll('contactPhonePlaceholder')}
                        className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-xs text-white outline-none focus:border-[#0EA5E9]"
                      />
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-300">
                        {tEnroll('gradeLevelLabel')}
                      </label>
                      <input
                        type="text"
                        value={gradeLevel}
                        onChange={(e) => setGradeLevel(e.target.value)}
                        placeholder={tEnroll('gradeLevelPlaceholder')}
                        className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-xs text-white outline-none focus:border-[#0EA5E9]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-300">
                        {tEnroll('proficiencyLevelLabel')}
                      </label>
                      <select
                        value={proficiencyLevel}
                        onChange={(e) =>
                          setProficiencyLevel(e.target.value as ProficiencyLevel)
                        }
                        className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-xs text-white outline-none focus:border-[#0EA5E9]"
                      >
                        {PROFICIENCY_LEVELS.map((lvl) => (
                          <option key={lvl} value={lvl}>
                            {tClasses(`proficiencyLevels.${lvl}`)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-300">
                        {tEnroll('proficiencyTagLabel')}
                      </label>
                      <input
                        type="text"
                        value={proficiencyTag}
                        onChange={(e) => setProficiencyTag(e.target.value)}
                        placeholder={tEnroll('proficiencyTagPlaceholder')}
                        className="mt-1 h-9 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-xs text-white outline-none focus:border-[#0EA5E9]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300">
                      {tEnroll('learningGoalsLabel')}
                    </label>
                    <textarea
                      rows={2}
                      value={learningGoals}
                      onChange={(e) => setLearningGoals(e.target.value)}
                      placeholder={tEnroll('learningGoalsPlaceholder')}
                      className="mt-1 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] p-2.5 text-xs text-white outline-none focus:border-[#0EA5E9]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300">
                      {tEnroll('tutorNotesLabel')}
                    </label>
                    <textarea
                      rows={2}
                      value={tutorNotes}
                      onChange={(e) => setTutorNotes(e.target.value)}
                      placeholder={tEnroll('tutorNotesPlaceholder')}
                      className="mt-1 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] p-2.5 text-xs text-white outline-none focus:border-[#0EA5E9]"
                    />
                  </div>
                </>
              )}

              <div className="flex items-center justify-end gap-2 border-t border-[#1E293B] pt-4">
                <button
                  type="button"
                  onClick={() => setEnrollOpen(false)}
                  className="h-9 rounded-xl border border-[#1E293B] bg-[#0B131E] px-4 text-xs font-semibold text-slate-300 hover:text-white"
                >
                  {tClasses('tutorList.form.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={
                    busyAction === 'enroll' ||
                    (enrollTab === 'existing' && availableStudents.length === 0)
                  }
                  className="h-9 rounded-xl bg-[#0EA5E9] px-5 text-xs font-bold text-white hover:bg-[#0284C7] disabled:opacity-50"
                >
                  {enrollTab === 'existing'
                    ? tEnroll('submitEnroll')
                    : tEnroll('submitCreateAndEnroll')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {editClassOpen && (
        <ClassFormModal
          mode="edit"
          initialClass={detail}
          onClose={() => setEditClassOpen(false)}
          onSubmitUpdate={updateClassAction}
          onSuccess={(updated) => {
            setDetail(updated);
            setEditClassOpen(false);
            setBanner({
              tone: 'success',
              text: tClasses('tutorList.classUpdatedSuccess'),
            });
            router.refresh();
          }}
        />
      )}
      <ClassAssignmentsSection classId={detail.id} locale={locale} />

      {inviteModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#1E293B] bg-[#131E2B] p-6 text-slate-200 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#1E293B] pb-3">
              <h2 className="text-base font-extrabold text-white">
                {isEn ? 'Class Invite Link & Code' : 'Link & Mã mời lớp học'}
              </h2>
              <button
                type="button"
                onClick={() => setInviteModal(null)}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#1E293B] bg-[#0B131E] text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300">
                  {isEn ? 'Invite Link' : 'Đường dẫn mời'}
                </label>
                <div className="mt-1 flex gap-2">
                  <input
                    type="text"
                    readOnly
                    value={inviteModal.inviteUrl}
                    onFocus={(e) => e.currentTarget.select()}
                    className="h-10 flex-1 rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={() => handleCopy('invite-link', inviteModal.inviteUrl)}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#0EA5E9] px-3 text-xs font-bold text-white hover:bg-[#0284C7]"
                  >
                    {copiedKey === 'invite-link' ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>{isEn ? 'Copy' : 'Sao chép'}</span>
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300">
                  {isEn ? 'Class Code' : 'Mã lớp'}
                </label>
                <div className="mt-1 flex gap-2">
                  <input
                    type="text"
                    readOnly
                    value={inviteModal.code}
                    onFocus={(e) => e.currentTarget.select()}
                    className="h-10 flex-1 rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 font-mono text-sm tracking-wider text-white"
                  />
                  <button
                    type="button"
                    onClick={() => handleCopy('invite-code', inviteModal.code)}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-xs font-semibold text-slate-200 hover:text-white"
                  >
                    {copiedKey === 'invite-code' ? (
                      <Check className="h-3.5 w-3.5 text-emerald-300" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>{isEn ? 'Copy' : 'Sao chép'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
