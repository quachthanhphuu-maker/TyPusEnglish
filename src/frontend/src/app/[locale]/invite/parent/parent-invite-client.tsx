'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  ArrowRight,
  CheckCircle2,
  HeartHandshake,
  KeyRound,
  Link2,
} from 'lucide-react';
import type { ParentErrorCode } from '@/modules/parents/contracts/parent-contract';
import {
  redeemParentInvitationAction,
  submitParentLinkRequestAction,
} from '@/modules/parents/actions';
import { KNOWN_PARENT_ERRORS } from '../../parent/_components/parent-helpers';

interface ParentInviteClientProps {
  locale: 'vi' | 'en';
  initialToken: string;
  initialCode: string;
  viewer: {
    isAuthenticated: boolean;
    email: string | null;
    name: string | null;
  };
}

export function ParentInviteClient({
  locale,
  initialToken,
  initialCode,
  viewer,
}: ParentInviteClientProps) {
  const router = useRouter();
  const t = useTranslations('parents');
  const tInv = useTranslations('parents.invitePage');

  const [mode, setMode] = React.useState<'DIRECT' | 'CODE'>(
    initialCode && !initialToken ? 'CODE' : 'DIRECT',
  );
  const [tokenOrCode, setTokenOrCode] = React.useState(
    initialToken || initialCode || '',
  );
  const [relationshipLabel, setRelationshipLabel] = React.useState('');
  const [message, setMessage] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);
  const [successMsg, setSuccessMsg] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    if (mode === 'DIRECT') {
      const res = await redeemParentInvitationAction({
        tokenOrCode: tokenOrCode.trim(),
        relationshipLabel: relationshipLabel.trim() || null,
      });
      setSubmitting(false);
      if (!res.success) {
        const safe: ParentErrorCode = KNOWN_PARENT_ERRORS.includes(res.errorCode)
          ? res.errorCode
          : 'INTERNAL_ERROR';
        setErrorMsg(t(`errors.${safe}`));
        return;
      }
      setSuccessMsg(tInv('redeemSuccess'));
      router.push(`/${locale}/parent?linkId=${res.data.id}`);
      return;
    }

    const res = await submitParentLinkRequestAction({
      linkCode: tokenOrCode.trim(),
      relationshipLabel: relationshipLabel.trim() || null,
      message: message.trim() || null,
    });
    setSubmitting(false);

    if (!res.success) {
      const safe: ParentErrorCode = KNOWN_PARENT_ERRORS.includes(res.errorCode)
        ? res.errorCode
        : 'INTERNAL_ERROR';
      setErrorMsg(t(`errors.${safe}`));
      return;
    }

    setSuccessMsg(tInv('requestSuccess'));
  };

  return (
    <div className="mx-auto max-w-xl px-4 py-10 space-y-6">
      <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-6 space-y-2">
        <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-rose-400">
          <HeartHandshake className="h-4 w-4" />
          <span>{tInv('badge')}</span>
        </div>
        <h1 className="text-xl font-bold text-white sm:text-2xl font-heading">
          {tInv('title')}
        </h1>
        <p className="text-xs text-slate-400 leading-relaxed">
          {tInv('subtitle')}
        </p>
      </div>

      {!viewer.isAuthenticated ? (
        <div className="rounded-2xl border border-amber-500/30 bg-[#131E2B] p-6 space-y-4 text-center">
          <KeyRound className="mx-auto h-8 w-8 text-amber-300" />
          <h2 className="text-base font-bold text-white">
            {tInv('signInRequiredTitle')}
          </h2>
          <p className="text-xs text-slate-300">{tInv('signInRequiredDesc')}</p>
          <Link
            href={`/${locale}/login?callbackUrl=${encodeURIComponent(
              `/${locale}/invite/parent${
                tokenOrCode ? `?token=${encodeURIComponent(tokenOrCode)}` : ''
              }`,
            )}`}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-sky-500 px-5 text-xs font-bold text-slate-950 hover:bg-sky-400"
          >
            <span>{tInv('signInBtn')}</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      ) : (
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-6 space-y-5">
          {viewer.email && (
            <p className="text-xs text-slate-400">
              {tInv('signedInAs', { email: viewer.email })}
            </p>
          )}

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setMode('DIRECT')}
              className={`h-10 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 ${
                mode === 'DIRECT'
                  ? 'border-sky-500 bg-sky-500/15 text-sky-300'
                  : 'border-[#243244] bg-[#0B131E] text-slate-300'
              }`}
            >
              <Link2 className="h-3.5 w-3.5" />
              <span>{tInv('tabDirect')}</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('CODE')}
              className={`h-10 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 ${
                mode === 'CODE'
                  ? 'border-sky-500 bg-sky-500/15 text-sky-300'
                  : 'border-[#243244] bg-[#0B131E] text-slate-300'
              }`}
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span>{tInv('tabCode')}</span>
            </button>
          </div>

          {successMsg && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-300 flex items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{successMsg}</span>
              </span>
              <Link
                href={`/${locale}/parent`}
                className="font-bold underline shrink-0"
              >
                {tInv('goToPortalBtn')}
              </Link>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300"
            >
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                {tInv('tokenLabel')}
              </label>
              <input
                type="text"
                required
                value={tokenOrCode}
                onChange={(e) => setTokenOrCode(e.target.value)}
                placeholder={tInv('tokenPlaceholder')}
                className="h-10 w-full rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs text-white"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                {tInv('relationshipLabel')}
              </label>
              <input
                type="text"
                value={relationshipLabel}
                onChange={(e) => setRelationshipLabel(e.target.value)}
                placeholder={tInv('relationshipPlaceholder')}
                className="h-10 w-full rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs text-white"
              />
            </div>

            {mode === 'CODE' && (
              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  {tInv('messageLabel')}
                </label>
                <textarea
                  rows={2}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder={tInv('messagePlaceholder')}
                  className="w-full rounded-xl border border-[#243244] bg-[#0B131E] p-2.5 text-xs text-white"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="h-10 w-full rounded-xl bg-gradient-to-r from-[#0EA5E9] to-[#0284C7] text-xs font-bold text-white hover:opacity-95 disabled:opacity-50"
            >
              {submitting
                ? t('common.saving')
                : mode === 'DIRECT'
                  ? tInv('redeemBtn')
                  : tInv('requestBtn')}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
