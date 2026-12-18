'use client';

import * as React from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  FileBarChart2,
} from 'lucide-react';
import type { ParentChildOverviewBundleDTO } from '@/modules/parents/contracts/parent-contract';
import { ParentChildSwitcher } from '../_components/parent-child-switcher';
import { ParentEmptyLinkPanel } from '../parent-overview-client';
import { formatParentShortDate } from '../_components/parent-helpers';

interface ParentReportsClientProps {
  locale: 'vi' | 'en';
  bundle: ParentChildOverviewBundleDTO | null;
}

export function ParentReportsClient({
  locale,
  bundle,
}: ParentReportsClientProps) {
  const tRep = useTranslations('reports');
  const tParentRep = useTranslations('parents.portal.reports');

  if (!bundle) {
    return <ParentEmptyLinkPanel locale={locale} />;
  }

  const child = bundle.selectedChild;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white font-heading">
          {tParentRep('pageTitle')}
        </h1>
        <p className="mt-1 text-xs text-slate-400">
          {tParentRep('pageSubtitle')}
        </p>
      </div>

      <ParentChildSwitcher
        locale={locale}
        childrenList={bundle.allLinkedChildren}
        selectedLinkId={child.parentLinkId}
        coParentsCount={bundle.coParentsCount}
        baseHref={`/${locale}/parent/reports`}
      />

      {bundle.publishedReports.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#243244] bg-[#131E2B] p-12 text-center space-y-2">
          <FileBarChart2 className="mx-auto h-8 w-8 text-slate-500" />
          <p className="text-sm font-bold text-white">
            {tParentRep('emptyTitle')}
          </p>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            {tParentRep('emptyDesc')}
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {bundle.publishedReports.map((rep) => (
            <article
              key={rep.id}
              className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-5 flex flex-col justify-between space-y-3"
            >
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="rounded-md bg-sky-500/15 px-2.5 py-0.5 text-[10px] font-bold text-sky-300">
                    {tRep(`periodTypes.${rep.periodType}`)}
                  </span>
                  {rep.acknowledgedAt ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-300">
                      <CheckCircle2 className="h-3 w-3" />
                      <span>
                        {tParentRep('acknowledgedBadge', {
                          date: formatParentShortDate(
                            rep.acknowledgedAt,
                            locale,
                          ),
                        })}
                      </span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-bold text-amber-300">
                      <Clock className="h-3 w-3" />
                      <span>{tParentRep('unreadBadge')}</span>
                    </span>
                  )}
                </div>

                <div>
                  <h2 className="text-sm font-bold text-white">
                    {rep.className}
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    {formatParentShortDate(rep.periodStart, locale)} –{' '}
                    {formatParentShortDate(rep.periodEnd, locale)}
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-2 rounded-xl border border-[#1E293B] bg-[#0B131E] p-2.5 text-center">
                  <div>
                    <p className="text-[10px] text-slate-400">
                      {tRep('detail.metricAttendance')}
                    </p>
                    <p className="text-xs font-bold text-sky-300 tabular-nums">
                      {rep.attendanceRatePercent}%
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-400">
                      {tRep('detail.metricHomework')}
                    </p>
                    <p className="text-xs font-bold text-emerald-300 tabular-nums">
                      {rep.homeworkCompletionRatePercent}%
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-400">
                      {tRep('detail.metricAvgScore')}
                    </p>
                    <p className="text-xs font-bold text-white tabular-nums">
                      {rep.averageScorePercent !== null
                        ? `${rep.averageScorePercent}%`
                        : tRep('common.noScore')}
                    </p>
                  </div>
                </div>

                {rep.tutorCommentsPreview && (
                  <p className="text-xs text-slate-300 line-clamp-2">
                    {rep.tutorCommentsPreview}
                  </p>
                )}
              </div>

              <div className="pt-2 border-t border-[#1E293B] flex justify-end">
                <Link
                  href={`/${locale}/parent/reports/${rep.id}?linkId=${encodeURIComponent(child.parentLinkId)}`}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#243244] bg-[#0B131E] px-3 py-1.5 text-xs font-semibold text-sky-300 hover:border-sky-500/40"
                >
                  <span>{tParentRep('openReportBtn')}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
