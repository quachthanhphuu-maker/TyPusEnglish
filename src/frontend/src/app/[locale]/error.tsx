'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { AlertTriangle, Home, RotateCcw } from 'lucide-react';
import { logClientErrorAction } from '@/modules/ops/actions';

export default function LocaleErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const params = useParams<{ locale?: string }>();
  const locale = params?.locale === 'en' ? 'en' : 'vi';
  const t = useTranslations('ops.errorBoundary');

  React.useEffect(() => {
    void logClientErrorAction({
      severity: 'ERROR',
      errorCode: error.name || 'CLIENT_RENDER_ERROR',
      message: error.message || 'Unhandled client boundary error',
      routePath:
        typeof window !== 'undefined' ? window.location.pathname : null,
    }).catch(() => undefined);
  }, [error]);

  return (
    <div className="flex min-h-[60vh] items-center justify-center p-6">
      <div className="w-full max-w-md rounded-2xl border border-rose-500/30 bg-[#131E2B] p-8 text-center space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-300">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <h1 className="text-lg font-bold text-white">{t('title')}</h1>
        <p className="text-xs text-slate-400 leading-relaxed">
          {t('description')}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-sky-500 px-4 text-xs font-bold text-slate-950 hover:bg-sky-400"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{t('retryBtn')}</span>
          </button>
          <Link
            href={`/${locale}`}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#243244] bg-[#0B131E] px-4 text-xs font-semibold text-slate-200 hover:text-white"
          >
            <Home className="h-3.5 w-3.5" />
            <span>{t('homeBtn')}</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
