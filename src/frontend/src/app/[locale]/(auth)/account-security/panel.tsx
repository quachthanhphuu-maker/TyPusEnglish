'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { signIn, signOut } from 'next-auth/react';
import { useLocale, useTranslations } from 'next-intl';
import { KeyRound, Laptop, LogOut, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  addVerifiedEmailAction,
  changePasswordAction,
  revokeAllOtherSessionsAction,
  revokeSessionAction,
  unlinkOAuthAction,
} from '@/modules/accounts/actions';
import type {
  ActiveSessionDTO,
  AuthMethod,
} from '@/modules/accounts/contracts/auth-contract';

export function validateNewPasswordLength(password: string): boolean {
  return password.length >= 12 && password.length <= 128;
}

export default function AccountSecurityPanel({
  methods,
  email,
  sessions: initialSessions = [],
}: {
  methods: AuthMethod[];
  email: string | null;
  sessions?: ActiveSessionDTO[];
}) {
  const t = useTranslations('auth');
  const locale = useLocale() as 'vi' | 'en';
  const router = useRouter();

  const [busy, setBusy] = React.useState(false);
  const [notice, setNotice] = React.useState('');
  const [emailSent, setEmailSent] = React.useState(false);

  // AS-02 Change Password state
  const hasPassword = methods.includes('password');
  const [currentPassword, setCurrentPassword] = React.useState('');
  const [newPassword, setNewPassword] = React.useState('');
  const [passwordBusy, setPasswordBusy] = React.useState(false);
  const [passwordFeedback, setPasswordFeedback] = React.useState<{
    tone: 'success' | 'error';
    text: string;
  } | null>(null);

  // AS-03 Active Sessions state
  const [sessions, setSessions] = React.useState<ActiveSessionDTO[]>(initialSessions);
  const [sessionBusyId, setSessionBusyId] = React.useState<string | null>(null);
  const [sessionFeedback, setSessionFeedback] = React.useState<{
    tone: 'success' | 'error';
    text: string;
  } | null>(null);

  React.useEffect(() => {
    setSessions(initialSessions);
  }, [initialSessions]);

  const otherSessionsCount = sessions.filter((s) => !s.isCurrent).length;

  const formatDateTime = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return new Intl.DateTimeFormat(locale === 'en' ? 'en-US' : 'vi-VN', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(d);
  };

  async function unlink(provider: 'google' | 'zalo') {
    if (busy) return;
    setBusy(true);
    try {
      const ok = await unlinkOAuthAction(provider);
      if (!ok) {
        setNotice(t('errors.authMethodRequired'));
        return;
      }
      setNotice(t('providerUnlinked'));
      await signOut({ callbackUrl: `/${locale}/login` });
    } catch {
      setNotice(t('errors.internal'));
    } finally {
      setBusy(false);
    }
  }

  async function addEmail(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    const data = new FormData(event.currentTarget);
    try {
      setEmailSent(
        await addVerifiedEmailAction(String(data.get('email') ?? ''), locale),
      );
    } finally {
      setBusy(false);
    }
  }

  async function handlePasswordSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (passwordBusy) return;
    setPasswordFeedback(null);

    if (!currentPassword) {
      setPasswordFeedback({
        tone: 'error',
        text: t('security.currentPasswordRequired'),
      });
      return;
    }

    if (!validateNewPasswordLength(newPassword)) {
      setPasswordFeedback({
        tone: 'error',
        text: t('security.passwordLengthError'),
      });
      return;
    }

    setPasswordBusy(true);
    try {
      const result = await changePasswordAction({
        currentPassword,
        newPassword,
      });

      if (!result.success) {
        const fieldError =
          result.fieldErrors?.newPassword ?? result.fieldErrors?.currentPassword;
        setPasswordFeedback({
          tone: 'error',
          text: fieldError || t(`accountErrors.${result.errorCode}`),
        });
        return;
      }

      setCurrentPassword('');
      setNewPassword('');
      setPasswordFeedback({
        tone: 'success',
        text: t('security.passwordChangedSuccess'),
      });
      router.refresh();
    } catch {
      setPasswordFeedback({
        tone: 'error',
        text: t('accountErrors.INTERNAL_ERROR'),
      });
    } finally {
      setPasswordBusy(false);
    }
  }

  async function handleRevokeSession(sessionId: string) {
    if (sessionBusyId) return;
    setSessionBusyId(sessionId);
    setSessionFeedback(null);
    try {
      const result = await revokeSessionAction(sessionId);
      if (!result.success) {
        setSessionFeedback({
          tone: 'error',
          text: t(`accountErrors.${result.errorCode}`),
        });
        return;
      }

      if (result.data.signedOutCurrent) {
        await signOut({ callbackUrl: `/${locale}/login` });
        return;
      }

      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
      setSessionFeedback({
        tone: 'success',
        text: t('security.sessionRevokedSuccess'),
      });
      router.refresh();
    } catch {
      setSessionFeedback({
        tone: 'error',
        text: t('accountErrors.INTERNAL_ERROR'),
      });
    } finally {
      setSessionBusyId(null);
    }
  }

  async function handleRevokeAllOtherSessions() {
    if (sessionBusyId) return;
    setSessionBusyId('all-others');
    setSessionFeedback(null);
    try {
      const result = await revokeAllOtherSessionsAction();
      if (!result.success) {
        setSessionFeedback({
          tone: 'error',
          text: t(`accountErrors.${result.errorCode}`),
        });
        return;
      }

      setSessions((prev) => prev.filter((s) => s.isCurrent));
      setSessionFeedback({
        tone: 'success',
        text: t('security.allOtherSessionsRevokedSuccess', {
          count: result.data.revokedCount,
        }),
      });
      router.refresh();
    } catch {
      setSessionFeedback({
        tone: 'error',
        text: t('accountErrors.INTERNAL_ERROR'),
      });
    } finally {
      setSessionBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Linked OAuth Providers & Verified Email Section */}
      <section className="space-y-4 rounded-2xl border border-[#1E293B] bg-[#131E2B] p-6">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-[#38BDF8]" aria-hidden="true" />
          <h2 className="text-base font-bold text-white">
            {t('security.providersSectionTitle')}
          </h2>
        </div>
        <p className="text-xs text-slate-400">{t('securityDescription')}</p>

        <div className="grid gap-3 sm:grid-cols-2">
          <Button
            variant="outline"
            disabled={busy || methods.includes('google')}
            onClick={() =>
              signIn('google', { callbackUrl: `/${locale}/account-security` })
            }
            className="border-[#243244] bg-[#0B131E] text-slate-200 hover:bg-[#1E293B] hover:text-white"
          >
            {methods.includes('google') ? t('googleLinked') : t('linkGoogle')}
          </Button>
          <Button
            variant="outline"
            disabled={busy || methods.includes('zalo')}
            onClick={() =>
              signIn('zalo', { callbackUrl: `/${locale}/account-security` })
            }
            className="border-[#243244] bg-[#0B131E] text-slate-200 hover:bg-[#1E293B] hover:text-white"
          >
            {methods.includes('zalo') ? t('zaloLinked') : t('linkZalo')}
          </Button>
        </div>

        <p className="text-xs text-slate-300">
          {hasPassword ? t('passwordMethodLinked') : t('passwordMethodNotLinked')}
        </p>

        {!email && (
          <form className="flex flex-col gap-2 sm:flex-row" onSubmit={addEmail}>
            <input
              name="email"
              type="email"
              required
              maxLength={254}
              placeholder={t('emailLabel')}
              className="h-10 flex-1 rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-xs text-white placeholder:text-slate-500 outline-none focus:border-[#0EA5E9]"
            />
            <Button
              disabled={busy}
              className="rounded-xl bg-[#0EA5E9] text-xs font-bold text-white hover:bg-[#0284C7]"
            >
              {t('verifyAddedEmail')}
            </Button>
          </form>
        )}

        {emailSent && (
          <p role="status" className="text-xs text-emerald-300">
            {t('verificationSent')}
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          {methods.includes('google') && (
            <Button
              variant="destructive"
              size="sm"
              disabled={busy || methods.length <= 1}
              onClick={() => unlink('google')}
            >
              {t('unlinkGoogle')}
            </Button>
          )}
          {methods.includes('zalo') && (
            <Button
              variant="destructive"
              size="sm"
              disabled={busy || methods.length <= 1}
              onClick={() => unlink('zalo')}
            >
              {t('unlinkZalo')}
            </Button>
          )}
        </div>

        {notice && (
          <p role="status" className="text-xs text-amber-200">
            {notice}
          </p>
        )}
      </section>

      {/* AS-02: Change Password Section */}
      <section className="space-y-4 rounded-2xl border border-[#1E293B] bg-[#131E2B] p-6">
        <div>
          <div className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-[#38BDF8]" aria-hidden="true" />
            <h2 className="text-base font-bold text-white">
              {t('security.changePasswordTitle')}
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            {t('security.changePasswordDescription')}
          </p>
        </div>

        {!hasPassword && (
          <p className="rounded-xl border border-[#243244] bg-[#0B131E] px-4 py-3 text-xs text-slate-300">
            {t('security.passwordNotSetHint')}
          </p>
        )}

        {passwordFeedback && (
          <div
            role="status"
            className={`rounded-xl border px-4 py-3 text-xs font-medium ${
              passwordFeedback.tone === 'success'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                : 'border-rose-500/30 bg-rose-500/10 text-rose-200'
            }`}
          >
            {passwordFeedback.text}
          </div>
        )}

        <form onSubmit={handlePasswordSubmit} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="current-password-input"
                className="block text-xs font-semibold text-slate-300"
              >
                {t('security.currentPasswordLabel')}
              </label>
              <input
                id="current-password-input"
                name="currentPassword"
                type="password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder={t('security.currentPasswordPlaceholder')}
                className="mt-1.5 h-10 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-xs text-white placeholder:text-slate-500 outline-none focus:border-[#0EA5E9]"
              />
            </div>

            <div>
              <label
                htmlFor="new-password-input"
                className="block text-xs font-semibold text-slate-300"
              >
                {t('security.newPasswordLabel')}
              </label>
              <input
                id="new-password-input"
                name="newPassword"
                type="password"
                autoComplete="new-password"
                minLength={12}
                maxLength={128}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder={t('security.newPasswordPlaceholder')}
                className="mt-1.5 h-10 w-full rounded-xl border border-[#1E293B] bg-[#0B131E] px-3 text-xs text-white placeholder:text-slate-500 outline-none focus:border-[#0EA5E9]"
              />
              <p className="mt-1 text-[11px] text-slate-400">{t('passwordHint')}</p>
            </div>
          </div>

          <button
            type="submit"
            disabled={passwordBusy}
            className="inline-flex h-10 items-center justify-center rounded-xl bg-[#0EA5E9] px-5 text-xs font-bold text-white transition-colors hover:bg-[#0284C7] disabled:opacity-50"
          >
            {t('security.changePasswordSubmit')}
          </button>
        </form>
      </section>

      {/* AS-03: Active Sessions Section */}
      <section className="space-y-4 rounded-2xl border border-[#1E293B] bg-[#131E2B] p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Laptop className="h-5 w-5 text-[#38BDF8]" aria-hidden="true" />
              <h2 className="text-base font-bold text-white">
                {t('security.sessionsTitle')}
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              {t('security.sessionsDescription')}
            </p>
          </div>

          <button
            type="button"
            disabled={otherSessionsCount === 0 || sessionBusyId === 'all-others'}
            onClick={handleRevokeAllOtherSessions}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 text-xs font-semibold text-rose-300 transition-colors hover:bg-rose-500/20 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('security.revokeAllOtherSessions')}</span>
          </button>
        </div>

        {sessionFeedback && (
          <div
            role="status"
            className={`rounded-xl border px-4 py-3 text-xs font-medium ${
              sessionFeedback.tone === 'success'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                : 'border-rose-500/30 bg-rose-500/10 text-rose-200'
            }`}
          >
            {sessionFeedback.text}
          </div>
        )}

        {sessions.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[#334155] p-6 text-center text-xs text-slate-400">
            {t('security.noActiveSessions')}
          </p>
        ) : (
          <ul className="space-y-3">
            {sessions.map((session) => (
              <li
                key={session.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-[#243244] bg-[#0B131E] p-4 sm:flex-row sm:items-center"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-bold text-white">
                      {session.deviceLabel}
                    </p>
                    {session.isCurrent && (
                      <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-300">
                        {t('security.currentDeviceBadge')}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-slate-400">
                    {t('security.lastActivityLabel', {
                      date: formatDateTime(session.lastActivityAt),
                    })}{' '}
                    ·{' '}
                    {t('security.createdAtLabel', {
                      date: formatDateTime(session.createdAt),
                    })}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={sessionBusyId === session.id}
                  onClick={() => handleRevokeSession(session.id)}
                  className="inline-flex h-9 shrink-0 items-center justify-center rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/20 disabled:opacity-50"
                >
                  {t('security.revokeSession')}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
