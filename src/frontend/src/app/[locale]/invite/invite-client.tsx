'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { signOut } from 'next-auth/react';
import { useTranslations } from 'next-intl';
import {
  AlertTriangle,
  Archive,
  ArrowRight,
  CheckCircle2,
  Clock,
  GraduationCap,
  KeyRound,
  Link2,
  LogIn,
  MailWarning,
  ShieldAlert,
  SwitchCamera,
  UserPlus,
} from 'lucide-react';
import { Logo } from '@/components/brand/logo';
import type {
  ClassCodeInvitationPreviewDTO,
  DirectInvitationPreviewDTO,
} from '@/modules/classes/contracts/class-contract';
import {
  joinClassByCodeAction,
  redeemDirectInvitationAction,
} from '@/modules/classes/actions';

interface InviteViewerInfo {
  isAuthenticated: boolean;
  email: string | null;
  name: string | null;
}

interface InviteClientProps {
  locale: 'vi' | 'en';
  token: string;
  initialCode?: string;
  preview: DirectInvitationPreviewDTO | null;
  codePreview?: ClassCodeInvitationPreviewDTO | null;
  viewer: InviteViewerInfo;
}

export function InviteClient({
  locale,
  token,
  initialCode = '',
  preview,
  codePreview = null,
  viewer,
}: InviteClientProps) {
  const router = useRouter();
  const isEn = locale === 'en';
  const tClasses = useTranslations('classes');
  const tInvite = useTranslations('classes.invite');

  const [activeTab, setActiveTab] = React.useState<'direct' | 'code'>(
    token ? 'direct' : 'code',
  );

  // Direct invite redemption state
  const [redeeming, setRedeeming] = React.useState(false);
  const [redeemedSuccess, setRedeemedSuccess] = React.useState(false);
  const [directError, setDirectError] = React.useState<string | null>(null);

  // Class code join state
  const [joinCode, setJoinCode] = React.useState(initialCode);
  const [fullName, setFullName] = React.useState(viewer.name ?? '');
  const [contactPhone, setContactPhone] = React.useState('');
  const [studentNote, setStudentNote] = React.useState('');
  const [submittingCode, setSubmittingCode] = React.useState(false);
  const [joinedByCodeSuccess, setJoinedByCodeSuccess] = React.useState(false);
  const [codeError, setCodeError] = React.useState<string | null>(null);

  const returnPath = token
    ? `/${locale}/invite?token=${encodeURIComponent(token)}`
    : joinCode.trim()
      ? `/${locale}/invite?code=${encodeURIComponent(joinCode.trim())}`
      : `/${locale}/invite`;
  const loginHref = `/${locale}/login?callbackUrl=${encodeURIComponent(returnPath)}`;
  const registerHref = `/${locale}/register?callbackUrl=${encodeURIComponent(returnPath)}`;

  const formatDate = (iso: string | null) => {
    if (!iso) return null;
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return new Intl.DateTimeFormat(isEn ? 'en-US' : 'vi-VN', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    }).format(d);
  };

  const handleRedeemDirect = async () => {
    if (!token || redeeming) return;
    setRedeeming(true);
    setDirectError(null);
    try {
      const result = await redeemDirectInvitationAction(token, locale);
      if (!result.success) {
        setDirectError(tClasses(`errors.${result.errorCode}`));
        return;
      }
      setRedeemedSuccess(true);
      const target =
        result.data.redirectPath || `/${locale}/student/classes/${result.data.classId}`;
      router.push(target);
      router.refresh();
    } catch {
      setDirectError(tClasses('errors.INTERNAL_ERROR'));
    } finally {
      setRedeeming(false);
    }
  };

  const handleSwitchAccount = async () => {
    await signOut({ callbackUrl: loginHref });
  };

  const handleCodeSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submittingCode) return;
    setSubmittingCode(true);
    setCodeError(null);
    try {
      const result = await joinClassByCodeAction(
        {
          code: joinCode.trim(),
          fullName: fullName.trim() || null,
          contactPhone: contactPhone.trim() || null,
          studentNote: studentNote.trim() || null,
        },
        locale,
      );
      if (!result.success) {
        setCodeError(tClasses(`errors.${result.errorCode}`));
        return;
      }
      setJoinedByCodeSuccess(true);
      const target =
        result.data.redirectPath || `/${locale}/student/classes/${result.data.classId}`;
      router.push(target);
      router.refresh();
    } catch {
      setCodeError(tClasses('errors.INTERNAL_ERROR'));
    } finally {
      setSubmittingCode(false);
    }
  };

  const renderPreviewSummary = (data: DirectInvitationPreviewDTO) => {
    if (!data.className && !data.tutorName) return null;
    const subjectLabel =
      data.subjectCode === 'OTHER' && data.customSubjectLabel
        ? data.customSubjectLabel
        : data.subjectCode
          ? tClasses(`subjects.${data.subjectCode}`)
          : null;

    return (
      <div className="rounded-xl border border-[#243244] bg-[#0B131E] p-5 space-y-2.5">
        <p className="text-[11px] font-bold uppercase tracking-wider text-[#38BDF8]">
          {tInvite('previewCardTitle')}
        </p>
        {data.className && (
          <h2 className="text-xl font-extrabold text-white">{data.className}</h2>
        )}
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
          {subjectLabel && (
            <span className="rounded-full bg-violet-400/15 px-2.5 py-0.5 font-semibold text-violet-200">
              {subjectLabel}
            </span>
          )}
          {data.gradeLevel && (
            <span className="rounded-full border border-[#1E293B] bg-[#131E2B] px-2.5 py-0.5">
              {tInvite('gradeLabel', { grade: data.gradeLevel })}
            </span>
          )}
          {data.tutorName && (
            <span className="rounded-full border border-[#1E293B] bg-[#131E2B] px-2.5 py-0.5 font-medium text-sky-200">
              {tInvite('tutorBy', { name: data.tutorName })}
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-4 pt-1 text-xs text-slate-400">
          {data.recipientEmailHint && (
            <span>{tInvite('recipientHintLabel', { email: data.recipientEmailHint })}</span>
          )}
          {data.expiresAt && (
            <span>{tInvite('expiresLabel', { date: formatDate(data.expiresAt) ?? '' })}</span>
          )}
        </div>
      </div>
    );
  };

  const renderDirectInviteContent = () => {
    if (!preview) {
      return (
        <div className="rounded-xl border border-dashed border-[#334155] bg-[#0B131E] p-6 text-center space-y-3">
          <Link2 className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
          <p className="text-sm font-semibold text-white">
            {tInvite('invalidOrExpiredTitle')}
          </p>
          <p className="text-xs text-slate-400">{tInvite('invalidOrExpiredDescription')}</p>
          <button
            type="button"
            onClick={() => setActiveTab('code')}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#0EA5E9] px-4 text-xs font-bold text-white hover:bg-[#0284C7]"
          >
            <KeyRound className="h-4 w-4" />
            <span>{tInvite('tabCode')}</span>
          </button>
        </div>
      );
    }

    if (redeemedSuccess) {
      return (
        <div
          role="status"
          className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-6 text-center space-y-2"
        >
          <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-300" aria-hidden="true" />
          <h2 className="text-lg font-extrabold text-white">
            {tInvite('redeemSuccessTitle')}
          </h2>
          <p className="text-xs text-emerald-200">{tInvite('redeemSuccessRedirecting')}</p>
        </div>
      );
    }

    if (preview.status === 'INVALID_OR_EXPIRED') {
      return (
        <div className="space-y-4">
          <div
            role="alert"
            className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-5 space-y-2"
          >
            <div className="flex items-center gap-2 text-amber-300">
              <Clock className="h-5 w-5 shrink-0" aria-hidden="true" />
              <h2 className="text-base font-bold text-white">
                {tInvite('invalidOrExpiredTitle')}
              </h2>
            </div>
            <p className="text-xs text-slate-300">
              {tInvite('invalidOrExpiredDescription')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('code')}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#0EA5E9]/30 bg-[#0EA5E9]/10 px-4 text-xs font-semibold text-[#38BDF8] hover:bg-[#0EA5E9]/20"
          >
            <KeyRound className="h-4 w-4" />
            <span>{tInvite('tabCode')}</span>
          </button>
        </div>
      );
    }

    if (preview.status === 'REVOKED') {
      return (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-5 space-y-2"
        >
          <div className="flex items-center gap-2 text-rose-300">
            <ShieldAlert className="h-5 w-5 shrink-0" aria-hidden="true" />
            <h2 className="text-base font-bold text-white">{tInvite('revokedTitle')}</h2>
          </div>
          <p className="text-xs text-slate-300">{tInvite('revokedDescription')}</p>
        </div>
      );
    }

    if (preview.status === 'ALREADY_REDEEMED') {
      return (
        <div className="space-y-4">
          {renderPreviewSummary(preview)}
          <div className="rounded-xl border border-[#243244] bg-[#0B131E] p-5 space-y-3">
            <div className="flex items-center gap-2 text-sky-300">
              <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
              <h2 className="text-base font-bold text-white">
                {tInvite('alreadyRedeemedTitle')}
              </h2>
            </div>
            <p className="text-xs text-slate-300">
              {tInvite('alreadyRedeemedDescription')}
            </p>
            <Link
              href={`/${locale}/student/classes`}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#0EA5E9] px-4 text-xs font-bold text-white hover:bg-[#0284C7]"
            >
              <span>{tInvite('goToMyClasses')}</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      );
    }

    if (preview.status === 'CLASS_ARCHIVED') {
      return (
        <div className="space-y-4">
          {renderPreviewSummary(preview)}
          <div
            role="alert"
            className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-5 space-y-2"
          >
            <div className="flex items-center gap-2 text-amber-300">
              <Archive className="h-5 w-5 shrink-0" aria-hidden="true" />
              <h2 className="text-base font-bold text-white">
                {tInvite('classArchivedTitle')}
              </h2>
            </div>
            <p className="text-xs text-slate-300">{tInvite('classArchivedDescription')}</p>
          </div>
        </div>
      );
    }

    // preview.status === 'VALID' -> branch on viewerState
    return (
      <div className="space-y-5">
        {renderPreviewSummary(preview)}

        {directError && (
          <div
            role="alert"
            className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs font-medium text-rose-200"
          >
            {directError}
          </div>
        )}

        {preview.viewerState === 'UNAUTHENTICATED' && (
          <div className="rounded-xl border border-[#243244] bg-[#0B131E] p-5 space-y-4">
            <div>
              <h3 className="text-base font-bold text-white">
                {tInvite('unauthenticatedTitle')}
              </h3>
              <p className="mt-1 text-xs text-slate-400">
                {tInvite('unauthenticatedDescription')}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Link
                href={loginHref}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#0EA5E9] px-5 text-xs font-bold text-white hover:bg-[#0284C7]"
              >
                <LogIn className="h-4 w-4" aria-hidden="true" />
                <span>{tInvite('signInToAccept')}</span>
              </Link>
              <Link
                href={registerHref}
                className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#1E293B] bg-[#131E2B] px-4 text-xs font-semibold text-slate-200 hover:border-[#334155] hover:text-white"
              >
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                <span>{tInvite('createAccountLink')}</span>
              </Link>
            </div>
          </div>
        )}

        {preview.viewerState === 'EMAIL_UNVERIFIED' && (
          <div
            role="alert"
            className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-5 space-y-4"
          >
            <div className="flex items-start gap-3">
              <MailWarning
                className="mt-0.5 h-5 w-5 shrink-0 text-amber-300"
                aria-hidden="true"
              />
              <div>
                <h3 className="text-base font-bold text-white">
                  {tInvite('emailUnverifiedTitle')}
                </h3>
                <p className="mt-1 text-xs text-slate-300">
                  {tInvite('emailUnverifiedDescription')}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Link
                href={`/${locale}/account-security`}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#0EA5E9] px-4 text-xs font-bold text-white hover:bg-[#0284C7]"
              >
                <span>{tInvite('goToAccountSecurity')}</span>
              </Link>
              <Link
                href={`/${locale}/verify-request`}
                className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#1E293B] bg-[#0B131E] px-4 text-xs font-semibold text-slate-200 hover:text-white"
              >
                <span>{tInvite('resendVerificationLink')}</span>
              </Link>
            </div>
          </div>
        )}

        {preview.viewerState === 'EMAIL_MISMATCH' && (
          <div
            role="alert"
            className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-5 space-y-4"
          >
            <div className="flex items-start gap-3">
              <AlertTriangle
                className="mt-0.5 h-5 w-5 shrink-0 text-amber-300"
                aria-hidden="true"
              />
              <div>
                <h3 className="text-base font-bold text-white">
                  {tInvite('emailMismatchTitle')}
                </h3>
                <p className="mt-1 text-xs text-slate-300">
                  {tInvite('emailMismatchDescription', {
                    hint: preview.recipientEmailHint ?? '—',
                  })}
                </p>
                {viewer.email && (
                  <p className="mt-2 text-xs font-medium text-amber-200">
                    {tInvite('currentSignedInAs', { email: viewer.email })}
                  </p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={handleSwitchAccount}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#0EA5E9] px-4 text-xs font-bold text-white hover:bg-[#0284C7]"
            >
              <SwitchCamera className="h-4 w-4" aria-hidden="true" />
              <span>{tInvite('switchAccountBtn')}</span>
            </button>
          </div>
        )}

        {preview.viewerState === 'READY_TO_REDEEM' && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-5 space-y-4">
            <div>
              <h3 className="text-base font-bold text-white">{tInvite('readyTitle')}</h3>
              <p className="mt-1 text-xs text-slate-300">{tInvite('readyDescription')}</p>
            </div>
            <button
              type="button"
              disabled={redeeming}
              onClick={handleRedeemDirect}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#0EA5E9] px-5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#0284C7] disabled:opacity-50 sm:w-auto"
            >
              <GraduationCap className="h-4 w-4" aria-hidden="true" />
              <span>
                {redeeming ? tInvite('accepting') : tInvite('acceptInviteBtn')}
              </span>
            </button>
          </div>
        )}
      </div>
    );
  };

  const renderCodePreviewCard = (data: ClassCodeInvitationPreviewDTO) => {
    if (!data.className) {
      return (
        <div
          role="alert"
          className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-200"
        >
          {tInvite('invalidOrExpiredDescription')}
        </div>
      );
    }

    const subjectLabel =
      data.subjectCode === 'OTHER' && data.customSubjectLabel
        ? data.customSubjectLabel
        : data.subjectCode
          ? tClasses(`subjects.${data.subjectCode}`)
          : null;

    return (
      <div className="rounded-xl border border-[#243244] bg-[#0B131E] p-5 space-y-2.5">
        <p className="text-[11px] font-bold uppercase tracking-wider text-[#38BDF8]">
          {tInvite('previewCardTitle')}
        </p>
        <h2 className="text-xl font-extrabold text-white">{data.className}</h2>
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
          {subjectLabel && (
            <span className="rounded-full bg-violet-400/15 px-2.5 py-0.5 font-semibold text-violet-200">
              {subjectLabel}
            </span>
          )}
          {data.gradeLevel && (
            <span className="rounded-full border border-[#1E293B] bg-[#131E2B] px-2.5 py-0.5">
              {tInvite('gradeLabel', { grade: data.gradeLevel })}
            </span>
          )}
          {data.classType && (
            <span className="rounded-full border border-[#1E293B] bg-[#131E2B] px-2.5 py-0.5 font-semibold text-[#38BDF8]">
              {tClasses(`classTypes.${data.classType}`)}
            </span>
          )}
          {data.tutorName && (
            <span className="rounded-full border border-[#1E293B] bg-[#131E2B] px-2.5 py-0.5 font-medium text-sky-200">
              {tInvite('tutorBy', { name: data.tutorName })}
            </span>
          )}
        </div>
        {data.revoked && (
          <p className="text-xs font-semibold text-rose-300">{tInvite('revokedDescription')}</p>
        )}
        {!data.revoked && data.expired && (
          <p className="text-xs font-semibold text-amber-300">
            {tInvite('invalidOrExpiredDescription')}
          </p>
        )}
        {!data.revoked && !data.expired && data.isFull && (
          <p className="text-xs font-semibold text-amber-300">
            {tClasses('errors.CLASS_CAPACITY_REACHED')}
          </p>
        )}
      </div>
    );
  };

  const renderCodeContent = () => {
    if (joinedByCodeSuccess) {
      return (
        <div
          role="status"
          className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-6 text-center space-y-3"
        >
          <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-300" aria-hidden="true" />
          <h2 className="text-lg font-extrabold text-white">
            {tInvite('redeemSuccessTitle')}
          </h2>
          <p className="mx-auto max-w-md text-xs text-emerald-200">
            {tInvite('redeemSuccessRedirecting')}
          </p>
          <Link
            href={`/${locale}/student/classes`}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#0EA5E9] px-4 text-xs font-bold text-white hover:bg-[#0284C7]"
          >
            <span>{tInvite('goToMyClasses')}</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      );
    }

    return (
      <div className="space-y-4">
        <div>
          <h2 className="text-base font-bold text-white">
            {tInvite('codeSectionTitle')}
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            {tInvite('codeSectionDescription')}
          </p>
        </div>

        {codePreview && renderCodePreviewCard(codePreview)}

        {codeError && (
          <div
            role="alert"
            className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs font-medium text-rose-200"
          >
            {codeError}
          </div>
        )}

        {!viewer.isAuthenticated ? (
          <div className="rounded-xl border border-[#243244] bg-[#0B131E] p-5 space-y-4">
            <p className="text-xs text-slate-300">{tInvite('signInForCodePrompt')}</p>
            <div className="flex flex-wrap items-center gap-3">
              <Link
                href={loginHref}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#0EA5E9] px-5 text-xs font-bold text-white hover:bg-[#0284C7]"
              >
                <LogIn className="h-4 w-4" />
                <span>{tInvite('signInToAccept')}</span>
              </Link>
              <Link
                href={registerHref}
                className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#1E293B] bg-[#131E2B] px-4 text-xs font-semibold text-slate-200 hover:text-white"
              >
                <UserPlus className="h-4 w-4" />
                <span>{tInvite('createAccountLink')}</span>
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleCodeSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300">
                {tInvite('codeInputLabel')} *
              </label>
              <input
                type="text"
                required
                maxLength={32}
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder={tInvite('codeInputPlaceholder')}
                className="mt-1.5 h-11 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3.5 font-mono text-sm uppercase tracking-wider text-white placeholder:font-sans placeholder:normal-case placeholder:tracking-normal placeholder:text-slate-500 outline-none focus:border-[#0EA5E9]"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-300">
                  {isEn ? 'Full name *' : 'Họ và tên *'}
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder={isEn ? 'Enter your full name' : 'Nhập họ và tên của bạn'}
                  className="mt-1.5 h-10 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-xs text-white placeholder:text-slate-500 outline-none focus:border-[#0EA5E9]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300">
                  {isEn ? 'Phone number (optional)' : 'Số điện thoại (tùy chọn)'}
                </label>
                <input
                  type="tel"
                  maxLength={20}
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder={isEn ? 'e.g. 0901234567' : 'VD: 0901234567'}
                  className="mt-1.5 h-10 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-xs text-white placeholder:text-slate-500 outline-none focus:border-[#0EA5E9]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300">
                {tInvite('studentNoteLabel')}
              </label>
              <textarea
                rows={3}
                maxLength={300}
                value={studentNote}
                onChange={(e) => setStudentNote(e.target.value)}
                placeholder={tInvite('studentNotePlaceholder')}
                className="mt-1.5 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] p-3 text-xs text-white placeholder:text-slate-500 outline-none focus:border-[#0EA5E9]"
              />
            </div>

            <button
              type="submit"
              disabled={
                submittingCode ||
                !joinCode.trim() ||
                !fullName.trim() ||
                Boolean(codePreview && !codePreview.valid)
              }
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#0EA5E9] px-5 text-xs font-bold text-white transition-colors hover:bg-[#0284C7] disabled:opacity-50 sm:w-auto"
            >
              <KeyRound className="h-4 w-4" />
              <span>
                {submittingCode
                  ? tInvite('submittingCode')
                  : isEn
                    ? 'Join class'
                    : 'Tham gia lớp học'}
              </span>
            </button>
          </form>
        )}
      </div>
    );
  };

  return (
    <div className="min-h-screen w-full bg-[#0B131E] px-4 py-10 text-slate-200">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex items-center justify-between">
          <Logo href={`/${locale}`} size="sm" dark />
          {viewer.isAuthenticated && (
            <Link
              href={`/${locale}/student/classes`}
              className="text-xs font-semibold text-[#38BDF8] hover:underline"
            >
              {tInvite('goToMyClasses')}
            </Link>
          )}
        </div>

        <main className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-6 sm:p-8 shadow-xl space-y-6">
          <header>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#38BDF8]">
              {tInvite('portalBadge')}
            </p>
            <h1 className="mt-2 text-2xl font-extrabold text-white sm:text-3xl">
              {tInvite('pageTitle')}
            </h1>
            <p className="mt-1.5 text-sm text-slate-400">{tInvite('pageSubtitle')}</p>
          </header>

          <div className="grid grid-cols-2 gap-2 rounded-xl border border-[#1E293B] bg-[#0B131E] p-1">
            <button
              type="button"
              onClick={() => setActiveTab('direct')}
              className={`flex h-10 items-center justify-center gap-2 rounded-lg text-xs font-bold transition-colors ${
                activeTab === 'direct'
                  ? 'bg-[#0EA5E9] text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tInvite('tabDirect')}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('code')}
              className={`flex h-10 items-center justify-center gap-2 rounded-lg text-xs font-bold transition-colors ${
                activeTab === 'code'
                  ? 'bg-[#0EA5E9] text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tInvite('tabCode')}</span>
            </button>
          </div>

          {activeTab === 'direct' ? renderDirectInviteContent() : renderCodeContent()}
        </main>
      </div>
    </div>
  );
}
