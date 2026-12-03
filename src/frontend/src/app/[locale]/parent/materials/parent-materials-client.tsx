'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { ArrowLeft, HeartHandshake, Link2, ShieldCheck } from 'lucide-react';

interface ParentMaterialsClientProps {
  locale: 'vi' | 'en';
}

export function ParentMaterialsClient({ locale }: ParentMaterialsClientProps) {
  const t = useTranslations('materials.parent');

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-[#1E293B] bg-gradient-to-br from-[#131E2B] to-[#0B131E] p-6">
        <div className="flex items-center gap-2 text-rose-400 text-xs font-bold uppercase tracking-wider">
          <HeartHandshake className="h-4 w-4" />
          <span>{t('portalBadge')}</span>
        </div>
        <h1 className="text-xl font-bold text-white sm:text-2xl mt-1 font-heading">
          {t('title')}
        </h1>
        <p className="mt-1 text-xs text-slate-400 max-w-xl">{t('subtitle')}</p>
      </div>

      <div className="rounded-2xl border border-dashed border-amber-500/30 bg-[#131E2B] p-10 text-center space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-300">
          <Link2 className="h-6 w-6" />
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-3 py-1 text-[11px] font-semibold text-amber-300">
          {t('blockedBadge')}
        </span>

        <h2 className="text-base font-bold text-white max-w-lg mx-auto">
          {t('blockedTitle')}
        </h2>

        <p className="text-xs text-slate-300 max-w-xl mx-auto leading-relaxed">
          {t('blockedDescription')}
        </p>

        <div className="mx-auto max-w-lg flex items-start gap-2 rounded-xl border border-[#243244] bg-[#0B131E] p-3 text-left text-[11px] text-slate-400">
          <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400 mt-0.5" />
          <span>{t('blockedSecurityNote')}</span>
        </div>

        <div className="pt-2">
          <Link
            href={`/${locale}/parent`}
            className="inline-flex items-center gap-2 rounded-xl border border-[#243244] bg-[#0B131E] px-4 py-2 text-xs font-semibold text-slate-200 hover:border-[#334155] hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{t('backToParentPortal')}</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
