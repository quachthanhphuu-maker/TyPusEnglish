import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { ArrowLeft, Settings, ShieldCheck } from 'lucide-react';
import { getAuthStatus } from '@/modules/accounts/auth';
import { getRoleLandingPath } from '@/modules/accounts/contracts/auth-contract';
import { listActiveSessionsQuery } from '@/modules/accounts/queries';
import AccountSecurityPanel from './panel';

export default async function AccountSecurityPage({
  params,
}: {
  params: { locale: string };
}) {
  const locale = params.locale === 'en' ? 'en' : 'vi';
  const status = await getAuthStatus();
  if (status.status !== 'authenticated') {
    redirect(`/${locale}/login`);
  }

  const [t, sessions] = await Promise.all([
    getTranslations('auth'),
    listActiveSessionsQuery().catch(() => []),
  ]);

  const user = status.session.user;
  const workspacePath = getRoleLandingPath(
    user.roles,
    user.onboardingStatus,
    user.activeWorkspace,
    locale,
  );

  return (
    <div className="min-h-screen w-full bg-[#0B131E] px-4 py-10 text-slate-200">
      <main className="mx-auto max-w-3xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href={workspacePath}
            className="inline-flex items-center gap-2 text-xs font-semibold text-slate-400 transition-colors hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>{t('security.backToWorkspace')}</span>
          </Link>

          <Link
            href={`/${locale}/settings`}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#1E293B] bg-[#131E2B] px-3.5 text-xs font-semibold text-slate-200 hover:border-[#334155] hover:text-white"
          >
            <Settings className="h-3.5 w-3.5 text-[#38BDF8]" aria-hidden="true" />
            <span>{t('security.goToSettings')}</span>
          </Link>
        </div>

        <header className="rounded-2xl border border-[#1E293B] bg-gradient-to-br from-[#152536] to-[#111A26] p-6">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-[#38BDF8]">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            <span>TyPusEnglish</span>
          </div>
          <h1 className="mt-2 text-2xl font-extrabold text-white sm:text-3xl">
            {t('securityTitle')}
          </h1>
          <p className="mt-1.5 text-sm text-slate-400">{t('security.subtitle')}</p>
        </header>

        <AccountSecurityPanel
          methods={user.authMethods}
          email={user.email}
          sessions={sessions}
        />
      </main>
    </div>
  );
}
