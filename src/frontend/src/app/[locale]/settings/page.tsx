import { redirect } from 'next/navigation';
import { getAuthStatus } from '@/modules/accounts/auth';
import {
  getRoleLandingPath,
  type AccountSettingsDTO,
} from '@/modules/accounts/contracts/auth-contract';
import { getAccountSettingsQuery } from '@/modules/accounts/queries';
import { SettingsClient } from './settings-client';

export default async function SettingsPage({
  params,
  searchParams,
}: {
  params: { locale: string };
  searchParams?: { tab?: string };
}) {
  const locale = params.locale === 'en' ? 'en' : 'vi';
  const status = await getAuthStatus();
  if (status.status !== 'authenticated') {
    redirect(`/${locale}/login`);
  }

  const user = status.session.user;
  const queriedSettings = await getAccountSettingsQuery().catch(() => null);

  const initialSettings: AccountSettingsDTO = queriedSettings ?? {
    userId: user.id,
    email: user.email,
    username: user.username,
    name: user.name,
    avatarUrl: null,
    roles: user.roles,
    tutorProfile: user.roles.includes('tutor')
      ? {
          headline: null,
          bio: null,
          subjects: [],
          yearsOfExperience: null,
          publicContactNote: null,
        }
      : null,
    preferences: {
      theme: 'dark',
      timezone: 'Asia/Ho_Chi_Minh',
      dateFormat: 'DD/MM/YYYY',
    },
  };

  const workspacePath = getRoleLandingPath(
    user.roles,
    user.onboardingStatus,
    user.activeWorkspace,
    locale,
  );

  const requestedTab =
    searchParams?.tab === 'tutor' && initialSettings.roles.includes('tutor')
      ? 'tutor'
      : searchParams?.tab === 'preferences'
        ? 'preferences'
        : 'personal';

  return (
    <SettingsClient
      locale={locale}
      initialSettings={initialSettings}
      workspacePath={workspacePath}
      initialTab={requestedTab}
    />
  );
}
