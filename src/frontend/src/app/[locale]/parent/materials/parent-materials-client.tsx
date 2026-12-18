'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import { BookOpen, Download, FileText } from 'lucide-react';
import type { ParentChildOverviewBundleDTO } from '@/modules/parents/contracts/parent-contract';
import { ParentChildSwitcher } from '../_components/parent-child-switcher';
import { ParentEmptyLinkPanel } from '../parent-overview-client';

interface ParentMaterialsClientProps {
  locale: 'vi' | 'en';
  bundle: ParentChildOverviewBundleDTO | null;
}

export function ParentMaterialsClient({
  locale,
  bundle,
}: ParentMaterialsClientProps) {
  const tMat = useTranslations('parents.portal.materials');

  if (!bundle) {
    return <ParentEmptyLinkPanel locale={locale} />;
  }

  const child = bundle.selectedChild;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white font-heading">
          {tMat('pageTitle')}
        </h1>
        <p className="mt-1 text-xs text-slate-400">
          {tMat('pageSubtitle', { student: child.studentName })}
        </p>
      </div>

      <ParentChildSwitcher
        locale={locale}
        childrenList={bundle.allLinkedChildren}
        selectedLinkId={child.parentLinkId}
        coParentsCount={bundle.coParentsCount}
        baseHref={`/${locale}/parent/materials`}
      />

      {bundle.sharedMaterials.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#243244] bg-[#131E2B] p-12 text-center space-y-2">
          <BookOpen className="mx-auto h-8 w-8 text-slate-500" />
          <p className="text-sm font-bold text-white">{tMat('emptyTitle')}</p>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            {tMat('emptyDesc')}
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {bundle.sharedMaterials.map((mat) => {
            const href =
              mat.downloadUrl ??
              `/api/v1/materials/${encodeURIComponent(mat.id)}/download`;
            return (
              <article
                key={mat.id}
                className="rounded-2xl border border-[#1E293B] bg-[#131E2B] p-4 flex flex-col justify-between space-y-3"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 rounded bg-sky-500/15 px-2 py-0.5 text-[10px] font-bold text-sky-300">
                      <FileText className="h-3 w-3" />
                      <span>{mat.materialType}</span>
                    </span>
                    <span className="text-[10px] text-slate-400">
                      {mat.gradeLevel}
                    </span>
                  </div>
                  <h2 className="text-sm font-bold text-white line-clamp-2">
                    {mat.title}
                  </h2>
                  {mat.description && (
                    <p className="text-xs text-slate-400 line-clamp-2">
                      {mat.description}
                    </p>
                  )}
                </div>

                {(mat.downloadUrl || mat.fileName) && (
                  <a
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-[#243244] bg-[#0B131E] px-3 text-xs font-semibold text-sky-300 hover:border-sky-500/40"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{tMat('downloadBtn')}</span>
                  </a>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
