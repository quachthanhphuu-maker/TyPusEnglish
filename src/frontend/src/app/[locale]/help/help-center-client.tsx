'use client';

import * as React from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import {
  ArrowRight,
  BookOpenCheck,
  Bug,
  CheckCircle2,
  X,
} from 'lucide-react';
import {
  FEEDBACK_CATEGORIES,
  GUIDE_AUDIENCE_ROLES,
  type FeedbackCategory,
  type GuideAudienceRole,
  type RoleOnboardingGuideSectionDTO,
  type UserFeedbackReportDTO,
} from '@/modules/ops/contracts/ops-contract';
import { submitUserFeedbackAction } from '@/modules/ops/actions';

interface HelpCenterClientProps {
  locale: 'vi' | 'en';
  guides: RoleOnboardingGuideSectionDTO[];
  initialMyReports: UserFeedbackReportDTO[];
}

export function HelpCenterClient({
  locale,
  guides,
  initialMyReports,
}: HelpCenterClientProps) {
  const tHelp = useTranslations('help');
  const tOps = useTranslations('ops');

  const [role, setRole] = React.useState<GuideAudienceRole>('tutor');
  const [reports, setReports] =
    React.useState<UserFeedbackReportDTO[]>(initialMyReports);

  const [category, setCategory] = React.useState<FeedbackCategory>('BUG_REPORT');
  const [title, setTitle] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const activeGuide = guides.find((g) => g.role === role) ?? guides[0];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    setNotice(null);

    const res = await submitUserFeedbackAction({
      category,
      title: title.trim(),
      description: description.trim(),
      pagePath:
        typeof window !== 'undefined'
          ? window.location.pathname
          : `/${locale}/help`,
    });
    setSubmitting(false);

    if (!res.success) {
      setErrorMsg(tOps('errors.INTERNAL_ERROR'));
      return;
    }

    setReports((prev) => [res.data, ...prev]);
    setTitle('');
    setDescription('');
    setNotice(tHelp('submittedSuccess'));
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 space-y-8">
      <div className="rounded-2xl border border-[#1E293B] bg-gradient-to-br from-[#131E2B] to-[#0B131E] p-6">
        <div className="flex items-center gap-2 text-sky-400 text-xs font-bold uppercase tracking-wider">
          <BookOpenCheck className="h-4 w-4" />
          <span>TyPusEnglish</span>
        </div>
        <h1 className="mt-1 text-2xl font-bold text-white font-heading">
          {tHelp('pageTitle')}
        </h1>
        <p className="mt-1 text-xs text-slate-400 max-w-2xl">
          {tHelp('pageSubtitle')}
        </p>
      </div>

      {/* Role Switcher & Onboarding Guides (11-012) */}
      <section className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {GUIDE_AUDIENCE_ROLES.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRole(r)}
              className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
                role === r
                  ? 'bg-sky-500 text-slate-950'
                  : 'border border-[#1E293B] bg-[#131E2B] text-slate-300 hover:text-white'
              }`}
            >
              {tHelp(`roles.${r}`)}
            </button>
          ))}
        </div>

        {activeGuide && (
          <div className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-4">
            <h2 className="text-base font-bold text-white">
              {locale === 'en' ? activeGuide.titleEn : activeGuide.titleVi}
            </h2>
            <div className="grid gap-3 md:grid-cols-2">
              {activeGuide.steps.map((step) => (
                <div
                  key={step.stepNumber}
                  className="rounded-xl border border-[#1E293B] bg-[#0B131E] p-4 flex flex-col justify-between space-y-3"
                >
                  <div className="space-y-1">
                    <span className="text-[10px] font-bold text-sky-400">
                      #{step.stepNumber}
                    </span>
                    <h3 className="text-xs font-bold text-white">
                      {locale === 'en' ? step.headingEn : step.headingVi}
                    </h3>
                    <p className="text-[11px] text-slate-300 leading-relaxed">
                      {locale === 'en'
                        ? step.descriptionEn
                        : step.descriptionVi}
                    </p>
                  </div>
                  <Link
                    href={step.targetHref.replace('{locale}', locale)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-400 hover:text-sky-300"
                  >
                    <span>{tHelp('openStepBtn')}</span>
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Bug Report & Feedback Form (11-013) */}
      <div className="grid gap-6 lg:grid-cols-2">
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-3"
        >
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <Bug className="h-4 w-4 text-amber-400" />
            <span>{tHelp('feedbackFormTitle')}</span>
          </h2>

          {notice && (
            <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{notice}</span>
              </span>
              <button type="button" onClick={() => setNotice(null)} aria-label={tOps('common.dismiss')}>
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300"
            >
              {errorMsg}
            </div>
          )}

          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              {tHelp('categoryLabel')}
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as FeedbackCategory)}
              className="h-9 w-full rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs text-white"
            >
              {FEEDBACK_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {tOps(`feedbackCategories.${cat}`)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              {tHelp('titleLabel')}
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={tHelp('titlePlaceholder')}
              className="h-9 w-full rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs text-white"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              {tHelp('descriptionLabel')}
            </label>
            <textarea
              rows={4}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={tHelp('descriptionPlaceholder')}
              className="w-full rounded-xl border border-[#243244] bg-[#0B131E] p-3 text-xs text-white"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="h-10 w-full rounded-xl bg-sky-500 text-xs font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
          >
            {submitting ? tOps('common.saving') : tHelp('submitBtn')}
          </button>
        </form>

        <section className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 space-y-3">
          <h2 className="text-sm font-bold text-white">
            {tHelp('myReportsTitle', { count: reports.length })}
          </h2>

          {reports.length === 0 ? (
            <p className="text-xs text-slate-400">{tHelp('myReportsEmpty')}</p>
          ) : (
            <div className="space-y-2.5">
              {reports.map((rep) => (
                <div
                  key={rep.id}
                  className="rounded-xl border border-[#1E293B] bg-[#0B131E] p-3 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-white">{rep.title}</span>
                    <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                      {tOps(`feedbackStatuses.${rep.status}`)}
                    </span>
                  </div>
                  <p className="text-slate-300">{rep.description}</p>
                  {rep.resolutionNote && (
                    <p className="text-emerald-300 pt-1">{rep.resolutionNote}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
