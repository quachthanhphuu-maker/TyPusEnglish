export const USER_ROLES = [
  'tutor',
  'student',
  'parent',
  'independent_learner',
] as const;

export type UserRole = (typeof USER_ROLES)[number];
export type OnboardingStatus = 'NOT_STARTED' | 'COMPLETE';
export type AuthMethod = 'password' | 'google' | 'zalo';

export function canRemoveAuthMethod(methods: AuthMethod[], method: AuthMethod): boolean {
  return methods.includes(method) && methods.length > 1;
}

export type AuthErrorCode =
  | 'INVALID_EMAIL'
  | 'INVALID_CREDENTIALS'
  | 'EMAIL_NOT_VERIFIED'
  | 'USERNAME_UNAVAILABLE'
  | 'INVALID_USERNAME'
  | 'INVALID_PASSWORD'
  | 'AUTH_METHOD_CONFLICT'
  | 'AUTH_METHOD_REQUIRED'
  | 'TOKEN_INVALID'
  | 'TOKEN_EXPIRED'
  | 'RATE_LIMITED'
  | 'LINK_INVALID'
  | 'LINK_EXPIRED'
  | 'INVITATION_INVALID'
  | 'SESSION_EXPIRED'
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'INTERNAL_ERROR';

export interface UserDTO {
  id: string;
  email: string | null;
  username: string | null;
  name: string | null;
  authMethods: AuthMethod[];
  roles: UserRole[];
  onboardingStatus: OnboardingStatus;
  activeWorkspace: UserRole | null;
}

export interface SessionDTO {
  user: UserDTO;
  expiresAt: string;
}

export type AuthStatus =
  | { status: 'unauthenticated' }
  | { status: 'authenticated'; session: SessionDTO };

export interface AuthProfileRecord {
  id: string;
  email: string | null;
  username: string | null;
  name: string | null;
  onboardingStatus: OnboardingStatus;
  roles: Array<{ role: string }>;
  preference?: { activeWorkspaceRole: string | null } | null;
  passwordHash?: string | null;
  accounts?: Array<{ provider: string }>;
}

const databaseRoleToPublicRole: Record<string, UserRole> = {
  TUTOR: 'tutor',
  STUDENT: 'student',
  PARENT: 'parent',
  INDEPENDENT_LEARNER: 'independent_learner',
};

const publicRoleToPath: Record<UserRole, string> = {
  tutor: 'tutor',
  student: 'student',
  parent: 'parent',
  independent_learner: 'self-study',
};

export function toUserDTO(profile: AuthProfileRecord): UserDTO {
  const roles = Array.from(new Set(
    profile.roles
      .map(({ role }) => databaseRoleToPublicRole[role])
      .filter((role): role is UserRole => role !== undefined),
  ));
  const preferredRole = profile.preference?.activeWorkspaceRole
    ? databaseRoleToPublicRole[profile.preference.activeWorkspaceRole] ?? null
    : null;

  return {
    id: profile.id,
    email: profile.email,
    username: profile.username,
    name: profile.name,
    authMethods: Array.from(new Set([
      ...(profile.passwordHash ? ['password' as const] : []),
      ...(profile.accounts ?? [])
        .map(({ provider }) => provider)
        .filter((provider): provider is 'google' | 'zalo' => provider === 'google' || provider === 'zalo'),
    ])),
    roles,
    onboardingStatus: profile.onboardingStatus,
    activeWorkspace: preferredRole && roles.includes(preferredRole) ? preferredRole : null,
  };
}

export function getRoleLandingPath(
  roles: UserRole[],
  onboardingStatus: OnboardingStatus,
  activeWorkspace: UserRole | null,
  locale: 'vi' | 'en',
): string {
  if (roles.length === 0 || onboardingStatus === 'NOT_STARTED') {
    return `/${locale}/onboarding`;
  }
  if (roles.length > 1) {
    if (!activeWorkspace || !roles.includes(activeWorkspace)) {
      return `/${locale}/workspace`;
    }
    return `/${locale}/${publicRoleToPath[activeWorkspace]}`;
  }

  return `/${locale}/${publicRoleToPath[roles[0]]}`;
}

export function isSelfServiceRole(role: UserRole): boolean {
  return role === 'tutor' || role === 'independent_learner';
}

// === AS-02, AS-03, AS-04 Frozen Contracts ===
export type AccountActionErrorCode =
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'INVALID_CURRENT_PASSWORD'
  | 'INVALID_NEW_PASSWORD'
  | 'PASSWORD_NOT_SET'
  | 'SESSION_NOT_FOUND'
  | 'VALIDATION_ERROR'
  | 'RATE_LIMITED'
  | 'INTERNAL_ERROR';

export type AccountActionResult<T = void> =
  | { success: true; data: T }
  | {
      success: false;
      errorCode: AccountActionErrorCode;
      fieldErrors?: Partial<Record<string, string>>;
    };

export interface ChangePasswordInput {
  currentPassword: string;
  newPassword: string;
}

export interface ActiveSessionDTO {
  id: string;
  deviceLabel: string;
  createdAt: string;
  lastActivityAt: string;
  expiresAt: string;
  isCurrent: boolean;
}

export type ThemePreference = 'light' | 'dark' | 'system';
export type DateFormatPreference = 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD';

export interface TutorProfileDTO {
  headline: string | null;
  bio: string | null;
  subjects: string[];
  yearsOfExperience: number | null;
  publicContactNote: string | null;
}

export interface UserPreferencesDTO {
  theme: ThemePreference;
  timezone: string;
  dateFormat: DateFormatPreference;
}

export interface AccountSettingsDTO {
  userId: string;
  email: string | null;
  username: string | null;
  name: string | null;
  avatarUrl: string | null;
  roles: UserRole[];
  tutorProfile: TutorProfileDTO | null;
  preferences: UserPreferencesDTO;
}

export interface UpdatePersonalProfileInput {
  name: string;
  avatarUrl?: string | null;
}

export interface UpdateTutorProfileInput {
  headline?: string | null;
  bio?: string | null;
  subjects?: string[];
  yearsOfExperience?: number | null;
  publicContactNote?: string | null;
}

export interface UpdateUserPreferencesInput {
  theme?: ThemePreference;
  timezone?: string;
  dateFormat?: DateFormatPreference;
}
