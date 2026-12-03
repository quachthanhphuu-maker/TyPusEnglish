'use server';

import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { logoutCurrentSession } from './auth';
import type {
  AccountActionResult,
  AccountSettingsDTO,
  ChangePasswordInput,
  UpdatePersonalProfileInput,
  UpdateTutorProfileInput,
  UpdateUserPreferencesInput,
  UserDTO,
  UserPreferencesDTO,
  UserRole,
} from './contracts/auth-contract';
import { getRoleLandingPath } from './contracts/auth-contract';
import { getAuthStatus } from './auth';
import {
  createAuthRequestContext,
  runWithAuthRequestContext,
} from './lib/request-context';
import { grantSelfServiceRole, selectAuthorizedWorkspace } from './services/account-service';
import { registerCredentials, consumeAccountToken, requestPasswordReset, requestAdditionalEmailVerification, requestEmailVerification } from './services/credential-service';
import {
  changeAuthenticatedUserPassword,
  revokeAllOtherUserSessions,
  revokeUserSessionById,
  updatePersonalProfile,
  updateTutorProfile,
  updateUserPreferences,
} from './services/settings-and-security-service';
import { prisma } from '@/lib/db/prisma';
import { canRemoveAuthMethod } from './contracts/auth-contract';

type Locale = 'vi' | 'en';

export async function registerCredentialsAction(formData: FormData): Promise<'accepted' | 'invalid'> {
  const locale = getLocale(formData.get('locale'));
  return registerCredentials({
    email: formData.get('email'),
    username: formData.get('username'),
    password: formData.get('password'),
    locale,
  });
}

export async function verifyEmailAction(token: string): Promise<boolean> {
  return consumeAccountToken(token, 'VERIFY_EMAIL');
}

export async function resetPasswordAction(token: string, password: string): Promise<boolean> {
  return consumeAccountToken(token, 'RESET_PASSWORD', password);
}

export async function requestPasswordResetAction(formData: FormData): Promise<void> {
  await requestPasswordReset(formData.get('email'), getLocale(formData.get('locale')));
}

export async function requestEmailVerificationAction(formData: FormData): Promise<void> {
  await requestEmailVerification(formData.get('email'), getLocale(formData.get('locale')));
}

export async function unlinkOAuthAction(providerValue: string): Promise<boolean> {
  if (providerValue !== 'google' && providerValue !== 'zalo') return false;
  const status = await getAuthStatus();
  if (status.status !== 'authenticated') return false;
  try {
    return await prisma.$transaction(async (tx) => {
      const profile = await tx.user.findUnique({
        where: { id: status.session.user.id },
        select: { passwordHash: true, accounts: { select: { provider: true } } },
      });
      if (!profile) return false;
      const methods = [
        ...(profile.passwordHash ? ['password' as const] : []),
        ...profile.accounts
          .map(({ provider }) => provider)
          .filter((method): method is 'google' | 'zalo' => method === 'google' || method === 'zalo'),
      ];
      if (!canRemoveAuthMethod(methods, providerValue)) return false;
      const removed = await tx.account.deleteMany({ where: { userId: status.session.user.id, provider: providerValue } });
      if (removed.count !== 1) return false;
      await tx.session.deleteMany({ where: { userId: status.session.user.id } });
      return true;
    }, { isolationLevel: 'Serializable' });
  } catch {
    // A concurrent unlink can invalidate the serializable transaction; fail closed.
    return false;
  }
}

export async function addVerifiedEmailAction(email: string, localeValue: string): Promise<boolean> {
  const status = await getAuthStatus();
  if (status.status !== 'authenticated') return false;
  return requestAdditionalEmailVerification(status.session.user.id, email, localeValue === 'en' ? 'en' : 'vi');
}

function getLocale(value: FormDataEntryValue | null): Locale {
  return value === 'en' ? 'en' : 'vi';
}

function getRole(value: FormDataEntryValue | null): UserRole | null {
  if (
    value === 'tutor' ||
    value === 'student' ||
    value === 'parent' ||
    value === 'independent_learner'
  ) {
    return value;
  }
  return null;
}

export async function completeOnboardingAction(formData: FormData): Promise<void> {
  const locale = getLocale(formData.get('locale'));
  const role = getRole(formData.get('role'));
  const result = await getAuthStatus();
  if (result.status === 'unauthenticated') {
    redirect(`/${locale}/login`);
  }
  if (!role || (role !== 'tutor' && role !== 'independent_learner')) {
    redirect(`/${locale}/onboarding?error=FORBIDDEN`);
  }

  const user = await grantSelfServiceRole(result.session.user, role);
  redirect(getRoleLandingPath(user.roles, user.onboardingStatus, user.activeWorkspace, locale));
}

export async function addWorkspaceAction(formData: FormData): Promise<void> {
  const locale = getLocale(formData.get('locale'));
  const role = getRole(formData.get('role'));
  const result = await getAuthStatus();
  if (result.status === 'unauthenticated') redirect(`/${locale}/login`);
  if (role !== 'tutor' && role !== 'independent_learner') {
    redirect(`/${locale}/workspace?error=FORBIDDEN`);
  }

  await grantSelfServiceRole(result.session.user, role);
  redirect(`/${locale}/workspace`);
}

export async function selectWorkspaceAction(formData: FormData): Promise<void> {
  const locale = getLocale(formData.get('locale'));
  const role = getRole(formData.get('role'));
  const result = await getAuthStatus();
  if (result.status === 'unauthenticated') redirect(`/${locale}/login`);
  if (!role) redirect(`/${locale}/workspace?error=FORBIDDEN`);

  const selected = await selectAuthorizedWorkspace(result.session.user.id, role);
  if (!selected) redirect(`/${locale}/workspace?error=FORBIDDEN`);
  redirect(getRoleLandingPath(result.session.user.roles, 'COMPLETE', role, locale));
}

export async function logoutAction(formData: FormData): Promise<void> {
  const locale = getLocale(formData.get('locale'));
  await logoutCurrentSession();
  redirect(`/${locale}/login`);
}

// === AS-02, AS-03, AS-04 Frozen Server Action Contracts ===
async function executeAuthenticatedAccountAction<T>(
  operation: (actor: UserDTO) => Promise<AccountActionResult<T>>,
  pathsToRevalidate: string[] = [],
): Promise<AccountActionResult<T>> {
  let requestHeaders: Headers;
  try {
    requestHeaders = headers();
  } catch {
    requestHeaders = new Headers();
  }

  const context = createAuthRequestContext(requestHeaders);
  try {
    const result = await runWithAuthRequestContext(context, async () => {
      const auth = await getAuthStatus();
      if (auth.status !== 'authenticated') {
        return { success: false, errorCode: 'UNAUTHENTICATED' } as const;
      }
      return operation(auth.session.user);
    });

    if (result.success) {
      for (const path of pathsToRevalidate) {
        try {
          revalidatePath(path);
        } catch {
          // Ignore revalidatePath no-op in isolated non-Next test runtimes.
        }
      }
    }
    return result;
  } catch {
    return { success: false, errorCode: 'INTERNAL_ERROR' };
  }
}

const ACCOUNT_SETTINGS_REVALIDATE_PATHS = [
  '/vi/settings',
  '/en/settings',
  '/vi/tutor',
  '/en/tutor',
  '/vi/student',
  '/en/student',
  '/vi/parent',
  '/en/parent',
  '/vi/self-study',
  '/en/self-study',
];

export async function changePasswordAction(
  input: ChangePasswordInput,
): Promise<AccountActionResult<{ rotated: boolean }>> {
  return executeAuthenticatedAccountAction(
    (actor) => changeAuthenticatedUserPassword(actor, input),
    ['/vi/settings', '/en/settings'],
  );
}

export async function revokeSessionAction(
  sessionId: string,
): Promise<AccountActionResult<{ revokedId: string; signedOutCurrent: boolean }>> {
  return executeAuthenticatedAccountAction(
    (actor) => revokeUserSessionById(actor, sessionId),
    ['/vi/settings', '/en/settings'],
  );
}

export async function revokeAllOtherSessionsAction(): Promise<
  AccountActionResult<{ revokedCount: number }>
> {
  return executeAuthenticatedAccountAction(
    (actor) => revokeAllOtherUserSessions(actor),
    ['/vi/settings', '/en/settings'],
  );
}

export async function updatePersonalProfileAction(
  input: UpdatePersonalProfileInput,
): Promise<AccountActionResult<AccountSettingsDTO>> {
  return executeAuthenticatedAccountAction(
    (actor) => updatePersonalProfile(actor, input),
    ACCOUNT_SETTINGS_REVALIDATE_PATHS,
  );
}

export async function updateTutorProfileAction(
  input: UpdateTutorProfileInput,
): Promise<AccountActionResult<AccountSettingsDTO>> {
  return executeAuthenticatedAccountAction(
    (actor) => updateTutorProfile(actor, input),
    ACCOUNT_SETTINGS_REVALIDATE_PATHS,
  );
}

export async function updateUserPreferencesAction(
  input: UpdateUserPreferencesInput,
): Promise<AccountActionResult<UserPreferencesDTO>> {
  return executeAuthenticatedAccountAction(
    (actor) => updateUserPreferences(actor, input),
    ACCOUNT_SETTINGS_REVALIDATE_PATHS,
  );
}
