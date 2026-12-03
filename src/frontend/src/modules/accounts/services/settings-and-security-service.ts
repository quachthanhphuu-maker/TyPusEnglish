import 'server-only';

import { randomBytes } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { decode, encode } from 'next-auth/jwt';
import { prisma } from '@/lib/db/prisma';
import { authSessionCookieName } from '../auth';
import type {
  AccountActionResult,
  AccountSettingsDTO,
  ActiveSessionDTO,
  DateFormatPreference,
  ThemePreference,
  TutorProfileDTO,
  UserDTO,
  UserPreferencesDTO,
} from '../contracts/auth-contract';
import { toUserDTO } from '../contracts/auth-contract';
import { can } from '../lib/authorization';
import { validatePassword } from '../lib/credential-input';
import { hashPassword, verifyPassword } from '../lib/password-hash';
import { consumePersistentRateLimit } from '../lib/rate-limit';
import { getAuthRequestContext } from '../lib/request-context';
import {
  getSessionDates,
  getSessionExpiryReason,
  SESSION_INACTIVITY_MS,
} from '../lib/session-policy';
import { sanitizeUserAgentLabel } from '../lib/user-agent';
import {
  DATE_FORMAT_PREFERENCES,
  extractZodFieldErrors,
  isValidAccountTimezone,
  SessionIdSchema,
  THEME_PREFERENCES,
  UpdatePersonalProfileSchema,
  UpdateTutorProfileSchema,
  UpdateUserPreferencesSchema,
} from '../validators/account-validators';

const SESSION_COOKIE_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;
const SECURITY_WINDOW_MS = 15 * 60 * 1000;

const DEFAULT_PREFERENCES: UserPreferencesDTO = {
  theme: 'dark',
  timezone: 'Asia/Ho_Chi_Minh',
  dateFormat: 'DD/MM/YYYY',
};

function getAuthSecret(): string {
  return process.env.AUTH_SECRET ?? '';
}

function normalizeThemePreference(raw: string | null | undefined): ThemePreference {
  if (raw && (THEME_PREFERENCES as readonly string[]).includes(raw)) {
    return raw as ThemePreference;
  }
  return DEFAULT_PREFERENCES.theme;
}

function normalizeDateFormatPreference(
  raw: string | null | undefined,
): DateFormatPreference {
  if (raw && (DATE_FORMAT_PREFERENCES as readonly string[]).includes(raw)) {
    return raw as DateFormatPreference;
  }
  return DEFAULT_PREFERENCES.dateFormat;
}

function toUserPreferencesDTO(
  record:
    | {
        theme?: string | null;
        timezone?: string | null;
        dateFormat?: string | null;
      }
    | null
    | undefined,
): UserPreferencesDTO {
  return {
    theme: normalizeThemePreference(record?.theme),
    timezone:
      record?.timezone && isValidAccountTimezone(record.timezone)
        ? record.timezone
        : DEFAULT_PREFERENCES.timezone,
    dateFormat: normalizeDateFormatPreference(record?.dateFormat),
  };
}

function toTutorProfileDTO(
  record:
    | {
        headline: string | null;
        bio: string | null;
        subjects: string[];
        yearsOfExperience: number | null;
        publicContactNote: string | null;
      }
    | null
    | undefined,
): TutorProfileDTO | null {
  if (!record) return null;
  return {
    headline: record.headline,
    bio: record.bio,
    subjects: [...record.subjects],
    yearsOfExperience: record.yearsOfExperience,
    publicContactNote: record.publicContactNote,
  };
}

async function appendAccountAuditEventSafe(
  db: unknown,
  event: {
    actorUserId: string;
    action:
      | 'PASSWORD_CHANGED'
      | 'SESSION_REVOKED'
      | 'OTHER_SESSIONS_REVOKED'
      | 'PERSONAL_PROFILE_UPDATED'
      | 'TUTOR_PROFILE_UPDATED'
      | 'USER_PREFERENCES_UPDATED';
    targetType: 'USER' | 'SESSION' | 'TUTOR_PROFILE' | 'USER_PREFERENCE';
    targetId: string;
    metadata?: Prisma.InputJsonObject;
  },
): Promise<void> {
  const candidate = db as {
    auditEvent?: {
      create?: (args: { data: Record<string, unknown> }) => Promise<unknown>;
    };
  };
  if (typeof candidate?.auditEvent?.create !== 'function') {
    return;
  }
  await candidate.auditEvent.create({
    data: {
      actorUserId: event.actorUserId,
      module: 'ACCOUNTS',
      action: event.action,
      targetType: event.targetType,
      targetId: event.targetId,
      ...(event.metadata ? { metadata: event.metadata } : {}),
    },
  });
}

async function enforceAccountRateLimit(
  checks: Array<{ key: string; limit: number; windowMs: number }>,
  now = new Date(),
): Promise<'ALLOWED' | 'RATE_LIMITED' | 'MISCONFIGURED'> {
  const secret = getAuthSecret();
  if (!secret) return 'MISCONFIGURED';

  const results = await Promise.all(
    checks.map((check) =>
      consumePersistentRateLimit(
        prisma,
        check.key,
        secret,
        check.limit,
        check.windowMs,
        now,
      ),
    ),
  );
  return results.every(Boolean) ? 'ALLOWED' : 'RATE_LIMITED';
}

async function resolveCurrentRequestUserAgentLabel(): Promise<string | null> {
  const fromContext = getAuthRequestContext()?.userAgentLabel;
  if (fromContext) {
    return sanitizeUserAgentLabel(fromContext);
  }
  try {
    const { headers } = await import('next/headers');
    return sanitizeUserAgentLabel(headers().get('user-agent'));
  } catch {
    return null;
  }
}

export async function getCurrentSessionSid(): Promise<string | null> {
  const secret = getAuthSecret();
  if (!secret) return null;
  try {
    const { cookies } = await import('next/headers');
    const cookieStore = cookies();
    const rawCookie = cookieStore.get(authSessionCookieName)?.value;
    if (!rawCookie) return null;
    const decoded = (await decode({
      token: rawCookie,
      secret,
    })) as { sid?: unknown } | null;
    return typeof decoded?.sid === 'string' && decoded.sid.length > 0
      ? decoded.sid
      : null;
  } catch {
    return null;
  }
}

async function writeRotatedSessionCookie(params: {
  userId: string;
  sid: string;
  name: string | null;
  email: string | null;
}): Promise<void> {
  const secret = getAuthSecret();
  if (!secret) {
    throw new Error('AUTH_SECRET_MISSING');
  }

  const encodedJwt = await encode({
    token: {
      sub: params.userId,
      name: params.name,
      email: params.email,
      sid: params.sid,
    },
    secret,
    maxAge: SESSION_COOKIE_MAX_AGE_SECONDS,
  });

  const { cookies } = await import('next/headers');
  const cookieStore = cookies();
  cookieStore.set(authSessionCookieName, encodedJwt, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: process.env.NODE_ENV === 'production',
    maxAge: SESSION_COOKIE_MAX_AGE_SECONDS,
  });
}

async function clearCurrentSessionCookieSafe(): Promise<void> {
  try {
    const { cookies } = await import('next/headers');
    cookies().delete(authSessionCookieName);
  } catch {
    // Ignore when invoked outside Next.js cookie context.
  }
}

export async function changeAuthenticatedUserPassword(
  actor: UserDTO,
  rawInput: unknown,
): Promise<AccountActionResult<{ rotated: boolean }>> {
  if (!can(actor, 'account:update:self', { ownerId: actor.id })) {
    return { success: false, errorCode: 'FORBIDDEN' };
  }

  const clientIp = getAuthRequestContext()?.clientIp ?? 'unknown';
  const rateStatus = await enforceAccountRateLimit([
    { key: `change-password:${actor.id}`, limit: 10, windowMs: SECURITY_WINDOW_MS },
    { key: `change-password-ip:${clientIp}`, limit: 20, windowMs: SECURITY_WINDOW_MS },
  ]);
  if (rateStatus === 'MISCONFIGURED') {
    return { success: false, errorCode: 'INTERNAL_ERROR' };
  }
  if (rateStatus === 'RATE_LIMITED') {
    return { success: false, errorCode: 'RATE_LIMITED' };
  }

  const user = await prisma.user.findUnique({
    where: { id: actor.id },
    select: {
      id: true,
      email: true,
      name: true,
      passwordHash: true,
    },
  });
  if (!user) {
    return { success: false, errorCode: 'UNAUTHENTICATED' };
  }
  if (!user.passwordHash) {
    return { success: false, errorCode: 'PASSWORD_NOT_SET' };
  }

  const payload =
    rawInput && typeof rawInput === 'object'
      ? (rawInput as { currentPassword?: unknown; newPassword?: unknown })
      : {};

  const currentPassword =
    typeof payload.currentPassword === 'string' ? payload.currentPassword : '';
  const newPassword =
    typeof payload.newPassword === 'string' ? payload.newPassword : '';

  if (!currentPassword || !(await verifyPassword(user.passwordHash, currentPassword))) {
    return {
      success: false,
      errorCode: 'INVALID_CURRENT_PASSWORD',
      fieldErrors: { currentPassword: 'INVALID_CURRENT_PASSWORD' },
    };
  }

  if (!validatePassword(newPassword) || /\u0000/.test(newPassword)) {
    return {
      success: false,
      errorCode: 'INVALID_NEW_PASSWORD',
      fieldErrors: { newPassword: 'INVALID_NEW_PASSWORD' },
    };
  }

  const nextPasswordHash = await hashPassword(newPassword);
  const rotatedSid = randomBytes(32).toString('base64url');
  const userAgentLabel = await resolveCurrentRequestUserAgentLabel();
  const now = new Date();

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: actor.id },
      data: { passwordHash: nextPasswordHash },
    });
    await tx.session.deleteMany({
      where: { userId: actor.id },
    });
    await tx.session.create({
      data: {
        sessionToken: rotatedSid,
        userId: actor.id,
        ...(userAgentLabel ? { userAgentLabel } : {}),
        ...getSessionDates(now),
      },
    });
    await appendAccountAuditEventSafe(tx, {
      actorUserId: actor.id,
      action: 'PASSWORD_CHANGED',
      targetType: 'USER',
      targetId: actor.id,
    });
  });

  await writeRotatedSessionCookie({
    userId: actor.id,
    sid: rotatedSid,
    name: user.name,
    email: user.email,
  });

  return {
    success: true,
    data: { rotated: true },
  };
}

export async function listUserActiveSessions(
  actor: UserDTO,
  now = new Date(),
): Promise<ActiveSessionDTO[]> {
  if (!can(actor, 'account:read:self', { ownerId: actor.id })) {
    return [];
  }

  const currentSid = await getCurrentSessionSid();
  const rows = await prisma.session.findMany({
    where: {
      userId: actor.id,
      expires: { gt: now },
      absoluteExpiresAt: { gt: now },
      lastActivityAt: { gt: new Date(now.getTime() - SESSION_INACTIVITY_MS) },
    },
    orderBy: { lastActivityAt: 'desc' },
    select: {
      id: true,
      sessionToken: true,
      userAgentLabel: true,
      createdAt: true,
      lastActivityAt: true,
      expires: true,
      absoluteExpiresAt: true,
    },
  });

  return rows
    .filter((row) => getSessionExpiryReason(row, now) === null)
    .map((row): ActiveSessionDTO => {
      const effectiveExpiry =
        row.expires.getTime() < row.absoluteExpiresAt.getTime()
          ? row.expires
          : row.absoluteExpiresAt;
      return {
        id: row.id,
        deviceLabel: row.userAgentLabel || 'Web Session',
        createdAt: row.createdAt.toISOString(),
        lastActivityAt: row.lastActivityAt.toISOString(),
        expiresAt: effectiveExpiry.toISOString(),
        isCurrent: Boolean(currentSid && row.sessionToken === currentSid),
      };
    })
    .sort(
      (a, b) =>
        Number(b.isCurrent) - Number(a.isCurrent) ||
        b.lastActivityAt.localeCompare(a.lastActivityAt),
    );
}

export async function revokeUserSessionById(
  actor: UserDTO,
  rawSessionId: unknown,
): Promise<AccountActionResult<{ revokedId: string; signedOutCurrent: boolean }>> {
  if (!can(actor, 'session:manage:self', { ownerId: actor.id })) {
    return { success: false, errorCode: 'FORBIDDEN' };
  }

  const parsedId = SessionIdSchema.safeParse(rawSessionId);
  if (!parsedId.success) {
    return {
      success: false,
      errorCode: 'VALIDATION_ERROR',
      fieldErrors: { sessionId: 'INVALID_ID' },
    };
  }
  const sessionId = parsedId.data;

  const rateStatus = await enforceAccountRateLimit([
    { key: `revoke-session:${actor.id}`, limit: 30, windowMs: SECURITY_WINDOW_MS },
  ]);
  if (rateStatus === 'MISCONFIGURED') {
    return { success: false, errorCode: 'INTERNAL_ERROR' };
  }
  if (rateStatus === 'RATE_LIMITED') {
    return { success: false, errorCode: 'RATE_LIMITED' };
  }

  const targetSession = await prisma.session.findUnique({
    where: { id: sessionId },
    select: {
      id: true,
      userId: true,
      sessionToken: true,
    },
  });

  if (!targetSession) {
    return { success: false, errorCode: 'SESSION_NOT_FOUND' };
  }

  if (
    targetSession.userId !== actor.id ||
    !can(actor, 'session:manage:self', { ownerId: targetSession.userId })
  ) {
    return { success: false, errorCode: 'FORBIDDEN' };
  }

  const currentSid = await getCurrentSessionSid();
  const deleted = await prisma.session.deleteMany({
    where: {
      id: sessionId,
      userId: actor.id,
    },
  });

  if (deleted.count === 0) {
    return { success: false, errorCode: 'SESSION_NOT_FOUND' };
  }

  const signedOutCurrent = Boolean(
    currentSid && targetSession.sessionToken === currentSid,
  );
  if (signedOutCurrent) {
    await clearCurrentSessionCookieSafe();
  }

  await appendAccountAuditEventSafe(prisma, {
    actorUserId: actor.id,
    action: 'SESSION_REVOKED',
    targetType: 'SESSION',
    targetId: sessionId,
    metadata: { signedOutCurrent },
  });

  return {
    success: true,
    data: {
      revokedId: sessionId,
      signedOutCurrent,
    },
  };
}

export async function revokeAllOtherUserSessions(
  actor: UserDTO,
): Promise<AccountActionResult<{ revokedCount: number }>> {
  if (!can(actor, 'session:manage:self', { ownerId: actor.id })) {
    return { success: false, errorCode: 'FORBIDDEN' };
  }

  const rateStatus = await enforceAccountRateLimit([
    { key: `revoke-other-sessions:${actor.id}`, limit: 20, windowMs: SECURITY_WINDOW_MS },
  ]);
  if (rateStatus === 'MISCONFIGURED') {
    return { success: false, errorCode: 'INTERNAL_ERROR' };
  }
  if (rateStatus === 'RATE_LIMITED') {
    return { success: false, errorCode: 'RATE_LIMITED' };
  }

  const currentSid = await getCurrentSessionSid();
  const deleted = await prisma.session.deleteMany({
    where: currentSid
      ? {
          userId: actor.id,
          sessionToken: { not: currentSid },
        }
      : { userId: actor.id },
  });

  await appendAccountAuditEventSafe(prisma, {
    actorUserId: actor.id,
    action: 'OTHER_SESSIONS_REVOKED',
    targetType: 'USER',
    targetId: actor.id,
    metadata: { revokedCount: deleted.count },
  });

  return {
    success: true,
    data: {
      revokedCount: deleted.count,
    },
  };
}

export async function getAccountSettingsForActor(
  actor: UserDTO,
): Promise<AccountSettingsDTO | null> {
  if (!can(actor, 'account:read:self', { ownerId: actor.id })) {
    return null;
  }

  const record = await prisma.user.findUnique({
    where: { id: actor.id },
    select: {
      id: true,
      email: true,
      username: true,
      name: true,
      image: true,
      onboardingStatus: true,
      roles: { select: { role: true } },
      preference: {
        select: {
          activeWorkspaceRole: true,
          theme: true,
          timezone: true,
          dateFormat: true,
        },
      },
      tutorProfile: {
        select: {
          headline: true,
          bio: true,
          subjects: true,
          yearsOfExperience: true,
          publicContactNote: true,
        },
      },
    },
  });

  if (!record) return null;

  const publicUser = toUserDTO({
    id: record.id,
    email: record.email,
    username: record.username,
    name: record.name,
    onboardingStatus: record.onboardingStatus,
    roles: record.roles,
    preference: record.preference
      ? { activeWorkspaceRole: record.preference.activeWorkspaceRole }
      : null,
  });

  const isTutor = publicUser.roles.includes('tutor');

  return {
    userId: record.id,
    email: record.email,
    username: record.username,
    name: record.name,
    avatarUrl: record.image,
    roles: publicUser.roles,
    tutorProfile: isTutor ? toTutorProfileDTO(record.tutorProfile) : null,
    preferences: toUserPreferencesDTO(record.preference),
  };
}

export async function updatePersonalProfile(
  actor: UserDTO,
  rawInput: unknown,
): Promise<AccountActionResult<AccountSettingsDTO>> {
  if (!can(actor, 'account:update:self', { ownerId: actor.id })) {
    return { success: false, errorCode: 'FORBIDDEN' };
  }

  const parsed = UpdatePersonalProfileSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      errorCode: 'VALIDATION_ERROR',
      fieldErrors: extractZodFieldErrors(parsed.error),
    };
  }

  const rateStatus = await enforceAccountRateLimit([
    { key: `account-profile:${actor.id}`, limit: 30, windowMs: SECURITY_WINDOW_MS },
  ]);
  if (rateStatus === 'MISCONFIGURED') {
    return { success: false, errorCode: 'INTERNAL_ERROR' };
  }
  if (rateStatus === 'RATE_LIMITED') {
    return { success: false, errorCode: 'RATE_LIMITED' };
  }

  await prisma.user.update({
    where: { id: actor.id },
    data: {
      name: parsed.data.name,
      ...(parsed.data.avatarUrl !== undefined ? { image: parsed.data.avatarUrl } : {}),
    },
  });

  await appendAccountAuditEventSafe(prisma, {
    actorUserId: actor.id,
    action: 'PERSONAL_PROFILE_UPDATED',
    targetType: 'USER',
    targetId: actor.id,
  });

  const settings = await getAccountSettingsForActor(actor);
  if (!settings) {
    return { success: false, errorCode: 'UNAUTHENTICATED' };
  }

  return {
    success: true,
    data: settings,
  };
}

export async function updateTutorProfile(
  actor: UserDTO,
  rawInput: unknown,
): Promise<AccountActionResult<AccountSettingsDTO>> {
  if (!can(actor, 'tutor_profile:update:self', { ownerId: actor.id })) {
    return { success: false, errorCode: 'FORBIDDEN' };
  }

  // Re-verify TUTOR role membership server-side in PostgreSQL before any mutation.
  const persistedTutorRole = await prisma.userRole.findUnique({
    where: {
      userId_role: {
        userId: actor.id,
        role: 'TUTOR',
      },
    },
    select: { id: true },
  });
  if (!persistedTutorRole) {
    return { success: false, errorCode: 'FORBIDDEN' };
  }

  const parsed = UpdateTutorProfileSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      errorCode: 'VALIDATION_ERROR',
      fieldErrors: extractZodFieldErrors(parsed.error),
    };
  }

  const rateStatus = await enforceAccountRateLimit([
    { key: `tutor-profile:${actor.id}`, limit: 30, windowMs: SECURITY_WINDOW_MS },
  ]);
  if (rateStatus === 'MISCONFIGURED') {
    return { success: false, errorCode: 'INTERNAL_ERROR' };
  }
  if (rateStatus === 'RATE_LIMITED') {
    return { success: false, errorCode: 'RATE_LIMITED' };
  }

  const input = parsed.data;
  await prisma.tutorProfile.upsert({
    where: { userId: actor.id },
    create: {
      userId: actor.id,
      headline: input.headline ?? null,
      bio: input.bio ?? null,
      subjects: input.subjects ?? [],
      yearsOfExperience: input.yearsOfExperience ?? null,
      publicContactNote: input.publicContactNote ?? null,
    },
    update: {
      ...(input.headline !== undefined ? { headline: input.headline } : {}),
      ...(input.bio !== undefined ? { bio: input.bio } : {}),
      ...(input.subjects !== undefined ? { subjects: input.subjects } : {}),
      ...(input.yearsOfExperience !== undefined
        ? { yearsOfExperience: input.yearsOfExperience }
        : {}),
      ...(input.publicContactNote !== undefined
        ? { publicContactNote: input.publicContactNote }
        : {}),
    },
  });

  await appendAccountAuditEventSafe(prisma, {
    actorUserId: actor.id,
    action: 'TUTOR_PROFILE_UPDATED',
    targetType: 'TUTOR_PROFILE',
    targetId: actor.id,
  });

  const settings = await getAccountSettingsForActor(actor);
  if (!settings) {
    return { success: false, errorCode: 'UNAUTHENTICATED' };
  }

  return {
    success: true,
    data: settings,
  };
}

export async function updateUserPreferences(
  actor: UserDTO,
  rawInput: unknown,
): Promise<AccountActionResult<UserPreferencesDTO>> {
  if (!can(actor, 'account:update:self', { ownerId: actor.id })) {
    return { success: false, errorCode: 'FORBIDDEN' };
  }

  const parsed = UpdateUserPreferencesSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      errorCode: 'VALIDATION_ERROR',
      fieldErrors: extractZodFieldErrors(parsed.error),
    };
  }

  const rateStatus = await enforceAccountRateLimit([
    { key: `user-preferences:${actor.id}`, limit: 30, windowMs: SECURITY_WINDOW_MS },
  ]);
  if (rateStatus === 'MISCONFIGURED') {
    return { success: false, errorCode: 'INTERNAL_ERROR' };
  }
  if (rateStatus === 'RATE_LIMITED') {
    return { success: false, errorCode: 'RATE_LIMITED' };
  }

  const input = parsed.data;
  const saved = await prisma.userPreference.upsert({
    where: { userId: actor.id },
    create: {
      userId: actor.id,
      theme: input.theme ?? DEFAULT_PREFERENCES.theme,
      timezone: input.timezone ?? DEFAULT_PREFERENCES.timezone,
      dateFormat: input.dateFormat ?? DEFAULT_PREFERENCES.dateFormat,
    },
    update: {
      ...(input.theme !== undefined ? { theme: input.theme } : {}),
      ...(input.timezone !== undefined ? { timezone: input.timezone } : {}),
      ...(input.dateFormat !== undefined ? { dateFormat: input.dateFormat } : {}),
    },
    select: {
      theme: true,
      timezone: true,
      dateFormat: true,
    },
  });

  await appendAccountAuditEventSafe(prisma, {
    actorUserId: actor.id,
    action: 'USER_PREFERENCES_UPDATED',
    targetType: 'USER_PREFERENCE',
    targetId: actor.id,
  });

  return {
    success: true,
    data: toUserPreferencesDTO(saved),
  };
}
