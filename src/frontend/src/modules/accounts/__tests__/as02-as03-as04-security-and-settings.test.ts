import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { decode, encode } from 'next-auth/jwt';
import type { AuthStatus, UserDTO } from '@/modules/accounts/contracts/auth-contract';
import { hashPassword, verifyPassword } from '@/modules/accounts/lib/password-hash';
import { getSessionDates } from '@/modules/accounts/lib/session-policy';

interface MemAccountUser {
  id: string;
  email: string | null;
  username: string | null;
  name: string | null;
  image: string | null;
  passwordHash: string | null;
  onboardingStatus: 'NOT_STARTED' | 'COMPLETE';
  roles: Set<string>;
}

interface MemSessionRow {
  id: string;
  sessionToken: string;
  userId: string;
  userAgentLabel: string | null;
  createdAt: Date;
  lastActivityAt: Date;
  expires: Date;
  absoluteExpiresAt: Date;
}

interface MemPreferenceRow {
  userId: string;
  activeWorkspaceRole: string | null;
  theme: string;
  timezone: string;
  dateFormat: string;
}

interface MemTutorProfileRow {
  userId: string;
  headline: string | null;
  bio: string | null;
  subjects: string[];
  yearsOfExperience: number | null;
  publicContactNote: string | null;
}

function createInMemoryAccountsDb() {
  let seq = 100;
  const nextId = (prefix: string) => `${prefix}_${++seq}`;

  const users = new Map<string, MemAccountUser>();
  const sessions = new Map<string, MemSessionRow>();
  const preferences = new Map<string, MemPreferenceRow>();
  const tutorProfiles = new Map<string, MemTutorProfileRow>();
  const rateBuckets = new Map<string, number>();
  const auditEvents: Array<Record<string, unknown>> = [];

  const client: any = {
    async $queryRaw(strings: TemplateStringsArray, ...values: unknown[]) {
      const sql = strings.join('?');
      if (sql.includes('INSERT INTO "rate_limit_buckets"')) {
        const identifierHash = String(values[1]);
        const windowStart = (values[2] as Date).toISOString();
        const limit = Number(values[4]);
        const key = `${identifierHash}:${windowStart}`;
        const current = rateBuckets.get(key) ?? 0;
        if (current >= limit) return [];
        const next = current + 1;
        rateBuckets.set(key, next);
        return [{ count: next }];
      }
      throw new Error(`Unsupported SQL in accounts test: ${sql}`);
    },
    async $transaction<T>(fn: (tx: any) => Promise<T>): Promise<T> {
      return fn(client);
    },
    user: {
      async findUnique({ where }: any) {
        const u = users.get(where.id);
        if (!u) return null;
        const pref = preferences.get(u.id) ?? null;
        const tp = tutorProfiles.get(u.id) ?? null;
        return {
          ...u,
          roles: Array.from(u.roles).map((role) => ({ role })),
          preference: pref ? { ...pref } : null,
          tutorProfile: tp ? { ...tp, subjects: [...tp.subjects] } : null,
        };
      },
      async update({ where, data }: any) {
        const u = users.get(where.id);
        if (!u) throw new Error('User not found');
        if (data.passwordHash !== undefined) u.passwordHash = data.passwordHash;
        if (data.name !== undefined) u.name = data.name;
        if (data.image !== undefined) u.image = data.image;
        return { ...u };
      },
    },
    userRole: {
      async findUnique({ where }: any) {
        const { userId, role } = where.userId_role;
        const u = users.get(userId);
        if (!u || !u.roles.has(role)) return null;
        return { id: `role_${userId}_${role}`, userId, role };
      },
    },
    session: {
      async create({ data }: any) {
        const row: MemSessionRow = {
          id: data.id ?? nextId('sess'),
          sessionToken: data.sessionToken,
          userId: data.userId,
          userAgentLabel: data.userAgentLabel ?? null,
          createdAt: data.createdAt,
          lastActivityAt: data.lastActivityAt,
          expires: data.expires,
          absoluteExpiresAt: data.absoluteExpiresAt,
        };
        sessions.set(row.id, row);
        return { ...row };
      },
      async findUnique({ where }: any) {
        if (where.id) {
          const row = sessions.get(where.id);
          return row ? { ...row } : null;
        }
        if (where.sessionToken) {
          const row = Array.from(sessions.values()).find(
            (s) => s.sessionToken === where.sessionToken,
          );
          return row ? { ...row } : null;
        }
        return null;
      },
      async findMany({ where }: any) {
        return Array.from(sessions.values())
          .filter((s) => {
            if (where.userId && s.userId !== where.userId) return false;
            if (where.expires?.gt && !(s.expires > where.expires.gt)) return false;
            if (
              where.absoluteExpiresAt?.gt &&
              !(s.absoluteExpiresAt > where.absoluteExpiresAt.gt)
            ) {
              return false;
            }
            if (where.lastActivityAt?.gt && !(s.lastActivityAt > where.lastActivityAt.gt)) {
              return false;
            }
            return true;
          })
          .sort((a, b) => b.lastActivityAt.getTime() - a.lastActivityAt.getTime())
          .map((s) => ({ ...s }));
      },
      async deleteMany({ where }: any) {
        let count = 0;
        for (const [id, row] of Array.from(sessions.entries())) {
          if (where.id !== undefined && row.id !== where.id) continue;
          if (where.userId !== undefined && row.userId !== where.userId) continue;
          if (where.sessionToken !== undefined) {
            if (typeof where.sessionToken === 'string' && row.sessionToken !== where.sessionToken) {
              continue;
            }
            if (
              where.sessionToken?.not !== undefined &&
              row.sessionToken === where.sessionToken.not
            ) {
              continue;
            }
          }
          sessions.delete(id);
          count += 1;
        }
        return { count };
      },
    },
    userPreference: {
      async upsert({ where, create, update }: any) {
        const existing = preferences.get(where.userId);
        if (!existing) {
          const created: MemPreferenceRow = {
            userId: where.userId,
            activeWorkspaceRole: create.activeWorkspaceRole ?? null,
            theme: create.theme ?? 'dark',
            timezone: create.timezone ?? 'Asia/Ho_Chi_Minh',
            dateFormat: create.dateFormat ?? 'DD/MM/YYYY',
          };
          preferences.set(where.userId, created);
          return { ...created };
        }
        if (update.activeWorkspaceRole !== undefined) {
          existing.activeWorkspaceRole = update.activeWorkspaceRole;
        }
        if (update.theme !== undefined) existing.theme = update.theme;
        if (update.timezone !== undefined) existing.timezone = update.timezone;
        if (update.dateFormat !== undefined) existing.dateFormat = update.dateFormat;
        return { ...existing };
      },
    },
    tutorProfile: {
      async upsert({ where, create, update }: any) {
        const existing = tutorProfiles.get(where.userId);
        if (!existing) {
          const created: MemTutorProfileRow = {
            userId: where.userId,
            headline: create.headline ?? null,
            bio: create.bio ?? null,
            subjects: [...(create.subjects ?? [])],
            yearsOfExperience: create.yearsOfExperience ?? null,
            publicContactNote: create.publicContactNote ?? null,
          };
          tutorProfiles.set(where.userId, created);
          return { ...created, subjects: [...created.subjects] };
        }
        if (update.headline !== undefined) existing.headline = update.headline;
        if (update.bio !== undefined) existing.bio = update.bio;
        if (update.subjects !== undefined) existing.subjects = [...update.subjects];
        if (update.yearsOfExperience !== undefined) {
          existing.yearsOfExperience = update.yearsOfExperience;
        }
        if (update.publicContactNote !== undefined) {
          existing.publicContactNote = update.publicContactNote;
        }
        return { ...existing, subjects: [...existing.subjects] };
      },
    },
    auditEvent: {
      async create({ data }: any) {
        auditEvents.push(data);
        return { id: nextId('aud'), ...data };
      },
    },
  };

  return {
    prismaMock: client,
    users,
    sessions,
    preferences,
    tutorProfiles,
    auditEvents,
  };
}

const mem = vi.hoisted(() => ({
  current: null as ReturnType<typeof createInMemoryAccountsDb> | null,
}));
const authState = vi.hoisted(() => ({
  status: { status: 'unauthenticated' } as AuthStatus,
  cookieJar: new Map<string, string>(),
  requestHeaders: new Headers(),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/db/prisma', () => ({
  get prisma() {
    return mem.current!.prismaMock;
  },
}));
vi.mock('next/headers', () => ({
  headers: () => authState.requestHeaders,
  cookies: () => ({
    get: (name: string) => {
      const value = authState.cookieJar.get(name);
      return value !== undefined ? { name, value } : undefined;
    },
    set: (name: string, value: string) => {
      authState.cookieJar.set(name, value);
    },
    delete: (name: string) => {
      authState.cookieJar.delete(name);
    },
  }),
}));
vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
}));
vi.mock('@/modules/accounts/auth', () => ({
  authSessionCookieName: 'next-auth.session-token',
  getAuthStatus: async () => authState.status,
  logoutCurrentSession: vi.fn(),
}));

import {
  changePasswordAction,
  revokeAllOtherSessionsAction,
  revokeSessionAction,
  updatePersonalProfileAction,
  updateTutorProfileAction,
  updateUserPreferencesAction,
} from '@/modules/accounts/actions';
import { sanitizeUserAgentLabel } from '@/modules/accounts/lib/user-agent';
import {
  getAccountSettingsQuery,
  listActiveSessionsQuery,
} from '@/modules/accounts/queries';
import { createJwtSession } from '@/modules/accounts/services/credential-service';

const COOKIE_NAME = 'next-auth.session-token';
const TEST_SECRET = 'test-accounts-phase2-secret-32-chars-minimum!';

const tutorUser: UserDTO = {
  id: 'user_tutor_01',
  email: 'tutor.one@example.test',
  username: 'tutor_one',
  name: 'Thầy Minh Khoa (Synthetic)',
  authMethods: ['password'],
  roles: ['tutor'],
  onboardingStatus: 'COMPLETE',
  activeWorkspace: 'tutor',
};

const studentUser: UserDTO = {
  id: 'user_student_01',
  email: 'student.one@example.test',
  username: 'student_one',
  name: 'Lê Thảo Nguyên (Synthetic)',
  authMethods: ['password'],
  roles: ['student'],
  onboardingStatus: 'COMPLETE',
  activeWorkspace: 'student',
};

async function setSessionCookieForSid(user: UserDTO, sid: string) {
  const jwt = await encode({
    token: {
      sub: user.id,
      email: user.email,
      name: user.name,
      sid,
    },
    secret: TEST_SECRET,
    maxAge: 7 * 24 * 60 * 60,
  });
  authState.cookieJar.set(COOKIE_NAME, jwt);
}

function signIn(user: UserDTO) {
  authState.status = {
    status: 'authenticated',
    session: {
      user,
      expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
    },
  };
}

describe('Module 01 Accounts — AS-02 Password Change, AS-03 Session Controls, and AS-04 Settings', () => {
  beforeEach(async () => {
    process.env.AUTH_SECRET = TEST_SECRET;
    mem.current = createInMemoryAccountsDb();
    authState.cookieJar.clear();
    authState.requestHeaders = new Headers({
      'x-real-ip': '203.0.113.55',
      'user-agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    });
    authState.status = { status: 'unauthenticated' };

    const initialHash = await hashPassword('CorrectOldPass#123');
    mem.current.users.set(tutorUser.id, {
      id: tutorUser.id,
      email: tutorUser.email,
      username: tutorUser.username,
      name: tutorUser.name,
      image: 'https://cdn.example.test/avatars/tutor.png',
      passwordHash: initialHash,
      onboardingStatus: 'COMPLETE',
      roles: new Set(['TUTOR']),
    });
    mem.current.users.set(studentUser.id, {
      id: studentUser.id,
      email: studentUser.email,
      username: studentUser.username,
      name: studentUser.name,
      image: null,
      passwordHash: initialHash,
      onboardingStatus: 'COMPLETE',
      roles: new Set(['STUDENT']),
    });
  });

  afterEach(() => {
    vi.clearAllMocks();
    delete process.env.AUTH_SECRET;
  });

  it('AS-02: rejects unauthenticated, passwordless, wrong currentPassword, and invalid newPassword; rotates session sid & cookie on valid password change', async () => {
    // 1. Unauthenticated
    await expect(
      changePasswordAction({
        currentPassword: 'CorrectOldPass#123',
        newPassword: 'BrandNewSecurePassword!456',
      }),
    ).resolves.toEqual({ success: false, errorCode: 'UNAUTHENTICATED' });

    // Seed two active sessions for tutor + one session for another user
    const now = new Date();
    await mem.current!.prismaMock.session.create({
      data: {
        id: 'sess_tutor_current',
        sessionToken: 'sid_old_current',
        userId: tutorUser.id,
        userAgentLabel: 'Chrome on Windows',
        ...getSessionDates(now),
      },
    });
    await mem.current!.prismaMock.session.create({
      data: {
        id: 'sess_tutor_tablet',
        sessionToken: 'sid_old_tablet',
        userId: tutorUser.id,
        userAgentLabel: 'Safari on iOS',
        ...getSessionDates(now),
      },
    });
    await mem.current!.prismaMock.session.create({
      data: {
        id: 'sess_other_student',
        sessionToken: 'sid_student_keep',
        userId: studentUser.id,
        userAgentLabel: 'Firefox on macOS',
        ...getSessionDates(now),
      },
    });

    signIn(tutorUser);
    await setSessionCookieForSid(tutorUser, 'sid_old_current');

    // 2. Wrong currentPassword leaves passwordHash and sessions unchanged
    const wrongCurrent = await changePasswordAction({
      currentPassword: 'WrongPassword!999',
      newPassword: 'BrandNewSecurePassword!456',
    });
    expect(wrongCurrent).toEqual({
      success: false,
      errorCode: 'INVALID_CURRENT_PASSWORD',
      fieldErrors: { currentPassword: 'INVALID_CURRENT_PASSWORD' },
    });
    expect(mem.current!.sessions.has('sess_tutor_current')).toBe(true);
    expect(mem.current!.sessions.has('sess_tutor_tablet')).toBe(true);

    // 3. Too-short newPassword rejected with INVALID_NEW_PASSWORD
    const shortNew = await changePasswordAction({
      currentPassword: 'CorrectOldPass#123',
      newPassword: 'short',
    });
    expect(shortNew).toEqual({
      success: false,
      errorCode: 'INVALID_NEW_PASSWORD',
      fieldErrors: { newPassword: 'INVALID_NEW_PASSWORD' },
    });

    // 4. OAuth-only account without passwordHash returns PASSWORD_NOT_SET
    mem.current!.users.set('oauth_only_user', {
      id: 'oauth_only_user',
      email: 'oauth@example.test',
      username: null,
      name: 'OAuth User',
      image: null,
      passwordHash: null,
      onboardingStatus: 'COMPLETE',
      roles: new Set(['INDEPENDENT_LEARNER']),
    });
    signIn({
      id: 'oauth_only_user',
      email: 'oauth@example.test',
      username: null,
      name: 'OAuth User',
      authMethods: ['google'],
      roles: ['independent_learner'],
      onboardingStatus: 'COMPLETE',
      activeWorkspace: 'independent_learner',
    });
    await expect(
      changePasswordAction({
        currentPassword: 'AnyPassword#123',
        newPassword: 'BrandNewSecurePassword!456',
      }),
    ).resolves.toEqual({ success: false, errorCode: 'PASSWORD_NOT_SET' });

    // 5. Valid password change updates Argon2id hash, revokes all prior tutor sessions, creates 1 rotated session, and re-encodes cookie
    signIn(tutorUser);
    const changed = await changePasswordAction({
      currentPassword: 'CorrectOldPass#123',
      newPassword: 'BrandNewSecurePassword!456',
    });
    expect(changed).toEqual({ success: true, data: { rotated: true } });

    const updatedTutor = mem.current!.users.get(tutorUser.id)!;
    expect(await verifyPassword(updatedTutor.passwordHash!, 'BrandNewSecurePassword!456')).toBe(
      true,
    );
    expect(await verifyPassword(updatedTutor.passwordHash!, 'CorrectOldPass#123')).toBe(false);

    const tutorSessionsAfter = Array.from(mem.current!.sessions.values()).filter(
      (s) => s.userId === tutorUser.id,
    );
    expect(tutorSessionsAfter).toHaveLength(1);
    expect(tutorSessionsAfter[0].sessionToken).not.toBe('sid_old_current');
    expect(tutorSessionsAfter[0].sessionToken).not.toBe('sid_old_tablet');
    expect(tutorSessionsAfter[0].userAgentLabel).toBe('Chrome on Windows');

    // Unrelated student's session is untouched
    expect(mem.current!.sessions.has('sess_other_student')).toBe(true);

    // Cookie was re-encoded with rotated sid so current browser tab stays signed in
    const rotatedCookie = authState.cookieJar.get(COOKIE_NAME);
    expect(rotatedCookie).toBeTruthy();
    const decodedPayload = (await decode({
      token: rotatedCookie!,
      secret: TEST_SECRET,
    })) as { sub?: string; sid?: string } | null;
    expect(decodedPayload?.sub).toBe(tutorUser.id);
    expect(decodedPayload?.sid).toBe(tutorSessionsAfter[0].sessionToken);
  });

  it('AS-03: records sanitized userAgentLabel, enforces DTO allowlist on listActiveSessionsQuery, denies revoking another user session, and clears cookie when revoking current session', async () => {
    expect(
      sanitizeUserAgentLabel(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) Version/17.4 Mobile/15E148 Safari/604.1 198.51.100.9',
      ),
    ).toBe('Safari on iOS');
    expect(sanitizeUserAgentLabel('')).toBeNull();

    signIn(tutorUser);
    const nowMs = Date.now();
    const currentSid = await createJwtSession(tutorUser.id, new Date(nowMs - 60 * 60 * 1000));
    await setSessionCookieForSid(tutorUser, currentSid);

    authState.requestHeaders = new Headers({
      'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14.4; rv:128.0) Gecko/20100101 Firefox/128.0',
    });
    await createJwtSession(tutorUser.id, new Date(nowMs - 2 * 60 * 60 * 1000));

    // Also create a session belonging to studentUser
    const studentSid = await createJwtSession(studentUser.id, new Date(nowMs - 90 * 60 * 1000));
    const studentSessionRow = Array.from(mem.current!.sessions.values()).find(
      (s) => s.sessionToken === studentSid,
    )!;

    const listed = await listActiveSessionsQuery();
    expect(listed).toHaveLength(2);
    expect(listed[0].isCurrent).toBe(true);
    expect(listed[0].deviceLabel).toBe('Chrome on Windows');
    expect(listed[1].isCurrent).toBe(false);
    expect(listed[1].deviceLabel).toBe('Firefox on macOS');

    // Verify strict ActiveSessionDTO allowlist (never expose sessionToken or userId)
    for (const item of listed) {
      expect(Object.keys(item).sort()).toEqual([
        'createdAt',
        'deviceLabel',
        'expiresAt',
        'id',
        'isCurrent',
        'lastActivityAt',
      ]);
      expect(JSON.stringify(item)).not.toContain(currentSid);
    }

    // Ownership denial: tutorUser CANNOT revoke studentUser's session!
    const crossRevoke = await revokeSessionAction(studentSessionRow.id);
    expect(crossRevoke).toEqual({ success: false, errorCode: 'FORBIDDEN' });
    expect(mem.current!.sessions.has(studentSessionRow.id)).toBe(true);

    // revokeAllOtherSessionsAction deletes only tutorUser's non-current sessions
    const revokedOthers = await revokeAllOtherSessionsAction();
    expect(revokedOthers).toEqual({ success: true, data: { revokedCount: 1 } });
    expect(mem.current!.sessions.has(studentSessionRow.id)).toBe(true);
    expect(authState.cookieJar.has(COOKIE_NAME)).toBe(true);

    // Revoking current session signs out current tab and clears cookie
    const revokeCurrent = await revokeSessionAction(listed[0].id);
    expect(revokeCurrent).toEqual({
      success: true,
      data: { revokedId: listed[0].id, signedOutCurrent: true },
    });
    expect(authState.cookieJar.has(COOKIE_NAME)).toBe(false);
  });

  it('AS-04: enforces AccountSettingsDTO allowlist, validates profile & preference inputs, and blocks non-tutors from updateTutorProfileAction', async () => {
    signIn(studentUser);
    mem.current!.preferences.set(studentUser.id, {
      userId: studentUser.id,
      activeWorkspaceRole: 'STUDENT',
      theme: 'dark',
      timezone: 'Asia/Ho_Chi_Minh',
      dateFormat: 'DD/MM/YYYY',
    });

    // 1. Strict DTO allowlist on getAccountSettingsQuery (no passwordHash, no provider secrets)
    const initialSettings = await getAccountSettingsQuery();
    expect(initialSettings).not.toBeNull();
    expect(Object.keys(initialSettings!).sort()).toEqual([
      'avatarUrl',
      'email',
      'name',
      'preferences',
      'roles',
      'tutorProfile',
      'userId',
      'username',
    ]);
    expect(JSON.stringify(initialSettings)).not.toContain('argon2');
    expect(initialSettings!.tutorProfile).toBeNull();

    // 2. Non-tutor calling updateTutorProfileAction is denied with FORBIDDEN (no role escalation)
    const deniedTutorUpdate = await updateTutorProfileAction({
      headline: 'Attempting Escalation',
      subjects: ['English'],
    });
    expect(deniedTutorUpdate).toEqual({ success: false, errorCode: 'FORBIDDEN' });
    expect(mem.current!.tutorProfiles.has(studentUser.id)).toBe(false);

    // Even if session DTO is forged with 'tutor' role while DB user_roles lacks TUTOR, DB check denies it!
    signIn({ ...studentUser, roles: ['student', 'tutor'] });
    await expect(
      updateTutorProfileAction({ headline: 'Forged Session Role' }),
    ).resolves.toEqual({ success: false, errorCode: 'FORBIDDEN' });

    // 3. Personal profile validation rejects unsafe javascript: avatarUrl and saves valid profile
    signIn(studentUser);
    const badAvatar = await updatePersonalProfileAction({
      name: 'Lê Thảo Nguyên',
      avatarUrl: 'javascript:alert(1)',
    });
    expect(badAvatar).toEqual({
      success: false,
      errorCode: 'VALIDATION_ERROR',
      fieldErrors: { avatarUrl: 'INVALID_AVATAR_URL' },
    });

    const updatedPersonal = await updatePersonalProfileAction({
      name: '  Lê Thảo Nguyên Updated  ',
      avatarUrl: 'https://cdn.example.test/avatars/nguyen.webp',
    });
    expect(updatedPersonal.success).toBe(true);
    if (updatedPersonal.success) {
      expect(updatedPersonal.data.name).toBe('Lê Thảo Nguyên Updated');
      expect(updatedPersonal.data.avatarUrl).toBe(
        'https://cdn.example.test/avatars/nguyen.webp',
      );
    }

    // 4. Preferences validation rejects invalid timezone and preserves activeWorkspaceRole on valid update
    const badTz = await updateUserPreferencesAction({
      timezone: 'Mars/Olympus_Mons',
    });
    expect(badTz).toEqual({
      success: false,
      errorCode: 'VALIDATION_ERROR',
      fieldErrors: { timezone: 'INVALID_TIMEZONE' },
    });

    const savedPrefs = await updateUserPreferencesAction({
      theme: 'light',
      timezone: 'Asia/Tokyo',
      dateFormat: 'YYYY-MM-DD',
    });
    expect(savedPrefs).toEqual({
      success: true,
      data: {
        theme: 'light',
        timezone: 'Asia/Tokyo',
        dateFormat: 'YYYY-MM-DD',
      },
    });
    expect(mem.current!.preferences.get(studentUser.id)?.activeWorkspaceRole).toBe('STUDENT');

    // 5. Authorized tutor updates TutorProfile cleanly (deduplicating subjects)
    signIn(tutorUser);
    const savedTutor = await updateTutorProfileAction({
      headline: '  IELTS 8.5 & Academic Writing Coach  ',
      bio: '10 năm kinh nghiệm luyện thi IELTS.\nChuyên Writing & Speaking.',
      subjects: ['English', 'IELTS Writing', 'english'],
      yearsOfExperience: 10,
      publicContactNote: 'Liên hệ qua lớp học trên hệ thống.',
    });
    expect(savedTutor.success).toBe(true);
    if (savedTutor.success) {
      expect(savedTutor.data.tutorProfile).toEqual({
        headline: 'IELTS 8.5 & Academic Writing Coach',
        bio: '10 năm kinh nghiệm luyện thi IELTS.\nChuyên Writing & Speaking.',
        subjects: ['English', 'IELTS Writing'],
        yearsOfExperience: 10,
        publicContactNote: 'Liên hệ qua lớp học trên hệ thống.',
      });
    }
  });
});
