'use client';

import * as React from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { HeartHandshake, Plus, Users } from 'lucide-react';
import type { ParentLinkedChildSummaryDTO } from '@/modules/parents/contracts/parent-contract';

interface ParentChildSwitcherProps {
  locale: 'vi' | 'en';
  childrenList: ParentLinkedChildSummaryDTO[];
  selectedLinkId: string;
  coParentsCount?: number;
  baseHref: string;
}

export function ParentChildSwitcher({
  locale,
  childrenList,
  selectedLinkId,
  coParentsCount,
  baseHref,
}: ParentChildSwitcherProps) {
  const tPortal = useTranslations('parents.portal');

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-[#1E293B] bg-[#131E2B] p-3.5 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 mr-1">
          <HeartHandshake className="h-4 w-4 text-rose-400" />
          <span>{tPortal('switcherLabel')}</span>
        </span>
        {childrenList.map((child) => {
          const active = child.parentLinkId === selectedLinkId;
          return (
            <Link
              key={child.parentLinkId}
              href={`${baseHref}?linkId=${encodeURIComponent(child.parentLinkId)}`}
              aria-current={active ? 'page' : undefined}
              className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                active
                  ? 'border-sky-500 bg-sky-500/15 text-sky-300'
                  : 'border-[#243244] bg-[#0B131E] text-slate-300 hover:border-[#334155] hover:text-white'
              }`}
            >
              <span>{child.studentName}</span>
              <span className="ml-1.5 text-[10px] text-slate-400">
                ({child.className})
              </span>
            </Link>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {typeof coParentsCount === 'number' && coParentsCount > 0 && (
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-300">
            <Users className="h-3 w-3 text-sky-400" />
            <span>{tPortal('coParentsBadge', { count: coParentsCount })}</span>
          </span>
        )}
        <Link
          href={`/${locale}/invite/parent`}
          className="inline-flex items-center gap-1 rounded-xl border border-[#243244] bg-[#0B131E] px-3 py-1.5 text-xs font-semibold text-sky-300 hover:border-sky-500/40"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{tPortal('linkAnotherBtn')}</span>
        </Link>
      </div>
    </div>
  );
}
