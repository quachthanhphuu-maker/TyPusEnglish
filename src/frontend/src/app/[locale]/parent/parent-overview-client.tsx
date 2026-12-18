'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  ArrowRight,
  Award,
  BookOpen,
  CalendarCheck,
  CheckCircle2,
  ClipboardCheck,
  FileBarChart2,
  GraduationCap,
  HeartHandshake,
  KeyRound,
  Link2,
} from 'lucide-react';
import type {
  ParentChildOverviewBundleDTO,
  ParentErrorCode,
} from '@/modules/parents/contracts/parent-contract';
import {
  redeemParentInvitationAction,
  submitParentLinkRequestAction,
} from '@/modules/parents/actions';
import { ParentChildSwitcher } from './_components/parent-child-switcher';
import { KNOWN_PARENT_ERRORS } from './_components/parent-helpers';

interface ParentOverviewClientProps {
  locale: 'vi' | 'en';
  bundle: ParentChildOverviewBundleDTO | null;
}

export function ParentEmptyLinkPanel({ locale }: { locale: 'vi' | 'en' }) {
  const router = useRouter();
  const t = useTranslations('parents');
  const tPortal = useTranslations('parents.portal');
  const tInv = useTranslations('parents.invitePage');

  const [mode, setMode] = React.useState<'DIRECT' | 'CODE'>('DIRECT');
  const [tokenOrCode, setTokenOrCode] = React.useState('');
  const [relationshipLabel, setRelationshipLabel] = React.useState('');
  const [message, setMessage] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const handleLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    setNotice(null);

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
      setNotice(tInv('redeemSuccess'));
      router.push(`/${locale}/parent?linkId=${res.data.id}`);
      router.refresh();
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
    setNotice(tInv('requestSuccess'));
    setTokenOrCode('');
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-6 space-y-2">
        <div className="flex items-center gap-2 text-rose-400 text-xs font-bold uppercase tracking-wider">
          <HeartHandshake className="h-4 w-4" />
          <span>{tPortal('overviewTitle')}</span>
        </div>
        <h1 className="text-xl font-bold text-white sm:text-2xl font-heading">
          {tPortal('noChildrenTitle')}
        </h1>
        <p className="text-xs text-slate-400 max-w-2xl">
          {tPortal('noChildrenDesc')}
        </p>
      </div>

      <div className="max-w-xl rounded-2xl border border-[#1E293B] bg-[#131E2B] p-6 space-y-4">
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

        {notice && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{notice}</span>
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

        <form onSubmit={handleLink} className="space-y-3">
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
            className="h-10 w-full rounded-xl bg-sky-500 text-xs font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
          >
            {submitting
              ? t('common.saving')
              : mode === 'DIRECT'
                ? tInv('redeemBtn')
                : tInv('requestBtn')}
          </button>
        </form>
      </div>
    </div>
  );
}

export function ParentOverviewClient({
  locale,
  bundle,
}: ParentOverviewClientProps) {
  const t = useTranslations('parents');
  const tPortal = useTranslations('parents.portal');

  if (!bundle) {
    return <ParentEmptyLinkPanel locale={locale} />;
  }

  const child = bundle.selectedChild;
  const linkQuery = `?linkId=${encodeURIComponent(child.parentLinkId)}`;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white font-heading">
          {tPortal('overviewTitle')}
        </h1>
        <p className="mt-1 text-xs text-slate-400">
          {tPortal('overviewSubtitle', { student: child.studentName })}
        </p>
      </div>

      <ParentChildSwitcher
        locale={locale}
        childrenList={bundle.allLinkedChildren}
        selectedLinkId={child.parentLinkId}
        coParentsCount={bundle.coParentsCount}
        baseHref={`/${locale}/parent`}
      />

      {/* Enrolled Class & Tutor Card (07-009) */}
      <section className="rounded-2xl border border-[#1E293B] bg-gradient-to-br from-[#131E2B] to-[#0B131E] p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-sky-400">
            <GraduationCap className="h-4 w-4" />
            <span>{tPortal('classCardTitle')}</span>
          </div>
          <h2 className="text-lg font-bold text-white">
            {child.studentName} — {child.className}
          </h2>
          <p className="text-xs text-slate-300">
            {tPortal('tutorBy', { name: child.tutorName })}
            {child.tutorHeadline ? ` • ${child.tutorHeadline}` : ''}
          </p>
        </div>

        <span className="rounded-full border border-[#243244] bg-[#0B131E] px-3 py-1 text-[11px] font-semibold text-slate-300 self-start sm:self-center">
          {child.hasStudentAccount
            ? t('common.linkedAccount')
            : t('common.offlineProfile')}
        </span>
      </section>

      {/* Summary KPIs */}
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-5">
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4">
          <p className="text-[11px] text-slate-400">
            {tPortal('kpiAttendance')}
          </p>
          <p className="mt-1 text-2xl font-bold text-sky-300 tabular-nums">
            {child.attendanceRatePercent}%
          </p>
        </div>
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4">
          <p className="text-[11px] text-slate-400">
            {tPortal('kpiHomework')}
          </p>
          <p className="mt-1 text-2xl font-bold text-emerald-300 tabular-nums">
            {child.homeworkCompletionRatePercent}%
          </p>
        </div>
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4">
          <p className="text-[11px] text-slate-400">{tPortal('kpiAvgScore')}</p>
          <p className="mt-1 text-2xl font-bold text-white tabular-nums">
            {child.averagePublishedScorePercent !== null
              ? `${child.averagePublishedScorePercent}%`
              : '--'}
          </p>
        </div>
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4">
          <p className="text-[11px] text-slate-400">
            {tPortal('kpiUpcomingLessons')}
          </p>
          <p className="mt-1 text-2xl font-bold text-amber-300 tabular-nums">
            {child.upcomingLessonsCount}
          </p>
        </div>
        <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4 col-span-2 lg:col-span-1">
          <p className="text-[11px] text-slate-400">
            {tPortal('kpiUnreadReports')}
          </p>
          <p className="mt-1 text-2xl font-bold text-violet-300 tabular-nums">
            {child.unreadReportsCount}
          </p>
        </div>
      </div>

      {/* Quick Navigation Cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {[
          {
            href: `/${locale}/parent/attendance${linkQuery}`,
            label: tPortal('quickAttendance'),
            icon: CalendarCheck,
          },
          {
            href: `/${locale}/parent/assignments${linkQuery}`,
            label: tPortal('quickAssignments'),
            icon: ClipboardCheck,
          },
          {
            href: `/${locale}/parent/materials${linkQuery}`,
            label: tPortal('quickMaterials'),
            icon: BookOpen,
          },
          {
            href: `/${locale}/parent/progress${linkQuery}`,
            label: tPortal('quickProgress'),
            icon: Award,
          },
          {
            href: `/${locale}/parent/reports${linkQuery}`,
            label: tPortal('quickReports'),
            icon: FileBarChart2,
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.href}
              href={card.href}
              className="group rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4 flex items-center justify-between hover:border-sky-500/40 transition"
            >
              <span className="flex items-center gap-2.5 text-xs font-bold text-white">
                <Icon className="h-4 w-4 text-sky-400" />
                <span>{card.label}</span>
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-slate-400 group-hover:text-sky-300" />
            </Link>
          );
        })}
      </div>
    </div>
  );
}
