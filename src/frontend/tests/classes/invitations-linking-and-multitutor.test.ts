import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createInMemoryClassesDb } from './helpers/in-memory-classes-db';
import type { UserDTO } from '@/modules/accounts/contracts/auth-contract';

const memDb = vi.hoisted(() => ({ current: null as ReturnType<typeof createInMemoryClassesDb> | null }));
const gmailMock = vi.hoisted(() => ({ send: vi.fn() }));

vi.mock('server-only', () => ({}));
vi.mock('@/modules/accounts/auth', () => ({
  getAuthStatus: vi.fn(),
}));
vi.mock('@/lib/db/prisma', () => ({
  get prisma() {
    return memDb.current!.prismaMock;
  },
}));
vi.mock('@/modules/accounts/lib/gmail-api', () => ({
  sendGmailApiMessage: gmailMock.send,
}));
vi.mock('@/modules/accounts/lib/request-context', () => ({
  getAuthRequestContext: () => ({ clientIp: '198.51.100.88', locale: 'vi' }),
  createAuthRequestContext: () => ({ clientIp: '198.51.100.88', locale: 'vi' }),
  runWithAuthRequestContext: (_ctx: unknown, fn: () => unknown) => fn(),
}));

import {
  createTutorClass,
  listStudentEnrolledClasses,
} from '@/modules/classes/services/class-service';
import { removeStudentFromClass } from '@/modules/classes/services/enrollment-service';
import {
  issueDirectStudentInvite,
  listTutorClassJoinRequests,
  redeemDirectStudentInvite,
  resolveTutorClassJoinRequest,
  revokeClassInvitation,
  rotateClassJoinCode,
  submitClassCodeJoinRequest,
} from '@/modules/classes/services/invitation-service';
import { createManualStudentProfile } from '@/modules/classes/services/student-profile-service';

function extractTokenFromUrl(inviteUrl: string): string {
  return new URL(inviteUrl).searchParams.get('token')!;
}

describe('Invitations, Account Linking to Manual Profiles, Race Conditions, and Multi-Tutor Students (02-006, 02-007, 02-011)', () => {
  const tutorEnglish: UserDTO = {
    id: 'tutor_eng',
    email: 'eng.tutor@example.test',
    username: 'tutor_eng',
    name: 'Cô Mai Anh',
    authMethods: ['password'],
    roles: ['tutor'],
    onboardingStatus: 'COMPLETE',
    activeWorkspace: 'tutor',
  };

  const tutorMath: UserDTO = {
    id: 'tutor_math',
    email: 'math.tutor@example.test',
    username: 'tutor_math',
    name: 'Thầy Quốc Tuấn',
    authMethods: ['password'],
    roles: ['tutor'],
    onboardingStatus: 'COMPLETE',
    activeWorkspace: 'tutor',
  };

  beforeEach(() => {
    process.env.AUTH_SECRET = 'test-secret-invitations';
    process.env.NEXTAUTH_URL = 'http://localhost:3000';
    gmailMock.send.mockResolvedValue({ id: 'msg_1' });
    memDb.current = createInMemoryClassesDb();
    memDb.current.seedUser({ id: tutorEnglish.id, name: tutorEnglish.name, roles: new Set(['TUTOR']) });
    memDb.current.seedUser({ id: tutorMath.id, name: tutorMath.name, roles: new Set(['TUTOR']) });
  });

  afterEach(() => {
    vi.clearAllMocks();
    delete process.env.AUTH_SECRET;
    delete process.env.NEXTAUTH_URL;
  });

  it('links a Google OAuth roleless account to an existing manual profile in a 1:1 class and blocks concurrent replay (02-006, 02-007)', async () => {
    const oneToOne = await createTutorClass(tutorEnglish, {
      name: 'Kèm 1:1 IELTS Speaking',
      subjectCode: 'ENGLISH',
      gradeLevel: 'Lớp 11',
      classType: 'ONE_TO_ONE',
    });

    // Tutor creates manual profile BEFORE the student ever creates an account and enrolls them
    const manualProfile = await createManualStudentProfile(tutorEnglish, {
      fullName: 'Phạm Minh Châu (Synthetic)',
      gradeLevel: 'Lớp 11',
      tutorNotes: 'Đã học 4 buổi offline trước khi mở tài khoản',
      initialClassId: oneToOne.id,
    });

    const issued = await issueDirectStudentInvite(tutorEnglish, oneToOne.id, {
      recipientEmail: 'chau.student@example.test',
      targetProfileId: manualProfile.id,
      locale: 'vi',
    });
    const rawToken = extractTokenFromUrl(issued.inviteUrl);

    // Note: Google OAuth user has emailVerified = null in NextAuth v4 default GoogleProvider!
    memDb.current!.seedUser({
      id: 'user_chau_google',
      name: 'Minh Châu',
      email: 'chau.student@example.test',
      emailVerified: null,
      passwordHash: null,
      accounts: [{ provider: 'google' }],
      onboardingStatus: 'NOT_STARTED',
      roles: new Set(),
    });

    const rolelessGoogleActor: UserDTO = {
      id: 'user_chau_google',
      email: 'chau.student@example.test',
      username: null,
      name: 'Minh Châu',
      authMethods: ['google'],
      roles: [],
      onboardingStatus: 'NOT_STARTED',
      activeWorkspace: null,
    };

    // Fire 2 simultaneous redeem calls with the same single-use token
    const [r1, r2] = await Promise.allSettled([
      redeemDirectStudentInvite(rolelessGoogleActor, { token: rawToken }, 'vi'),
      redeemDirectStudentInvite(rolelessGoogleActor, { token: rawToken }, 'vi'),
    ]);

    const successes = [r1, r2].filter(
      (r): r is PromiseFulfilledResult<Awaited<ReturnType<typeof redeemDirectStudentInvite>>> =>
        r.status === 'fulfilled',
    );
    const failures = [r1, r2].filter((r): r is PromiseRejectedResult => r.status === 'rejected');

    expect(successes).toHaveLength(1);
    expect(failures).toHaveLength(1);
    expect(failures[0].reason).toMatchObject({ code: 'INVITATION_INVALID' });

    // Existing manual profile was preserved (no duplicate created!) and linked to user_chau_google
    expect(successes[0].value.studentProfileId).toBe(manualProfile.id);
    expect(memDb.current!.getState().profiles.size).toBe(1);
    const updatedUser = memDb.current!.getState().users.get('user_chau_google')!;
    expect(updatedUser.roles.has('STUDENT')).toBe(true);
    expect(updatedUser.onboardingStatus).toBe('COMPLETE');
    expect(updatedUser.activeWorkspaceRole).toBe('STUDENT');
  });

  it('rejects Zalo accounts without verified email, mismatched emails, revoked invites, and rate-limit abuse', async () => {
    const cls = await createTutorClass(tutorEnglish, {
      name: 'Lớp Nhóm Tiếng Anh 9',
      subjectCode: 'ENGLISH',
      gradeLevel: 'Lớp 9',
      classType: 'SMALL_GROUP',
    });

    const invite = await issueDirectStudentInvite(tutorEnglish, cls.id, {
      recipientEmail: 'target.student@example.test',
    });
    const rawToken = extractTokenFromUrl(invite.inviteUrl);

    // 1. Zalo user without an email gets EMAIL_VERIFICATION_REQUIRED
    memDb.current!.seedUser({
      id: 'user_zalo_no_email',
      email: null,
      emailVerified: null,
      passwordHash: null,
      accounts: [{ provider: 'zalo' }],
      roles: new Set(),
    });
    const zaloActor: UserDTO = {
      id: 'user_zalo_no_email',
      email: null,
      username: null,
      name: 'Zalo Learner',
      authMethods: ['zalo'],
      roles: [],
      onboardingStatus: 'NOT_STARTED',
      activeWorkspace: null,
    };
    await expect(
      redeemDirectStudentInvite(zaloActor, { token: rawToken }),
    ).rejects.toMatchObject({ code: 'EMAIL_VERIFICATION_REQUIRED' });

    // 2. Wrong verified email gets generic INVITATION_INVALID (no info disclosure)
    memDb.current!.seedUser({
      id: 'user_wrong_email',
      email: 'someone.else@example.test',
      emailVerified: new Date(),
      roles: new Set(),
    });
    const wrongEmailActor: UserDTO = {
      id: 'user_wrong_email',
      email: 'someone.else@example.test',
      username: 'wrong',
      name: 'Wrong Recipient',
      authMethods: ['password'],
      roles: [],
      onboardingStatus: 'NOT_STARTED',
      activeWorkspace: null,
    };
    await expect(
      redeemDirectStudentInvite(wrongEmailActor, { token: rawToken }),
    ).rejects.toMatchObject({ code: 'INVITATION_INVALID' });

    // 3. Revoking invitation blocks even the intended verified recipient
    await revokeClassInvitation(tutorEnglish, cls.id, invite.invitationId);
    memDb.current!.seedUser({
      id: 'user_intended',
      email: 'target.student@example.test',
      emailVerified: new Date(),
      roles: new Set(),
    });
    const intendedActor: UserDTO = {
      id: 'user_intended',
      email: 'target.student@example.test',
      username: 'intended',
      name: 'Intended Student',
      authMethods: ['password'],
      roles: [],
      onboardingStatus: 'NOT_STARTED',
      activeWorkspace: null,
    };
    await expect(
      redeemDirectStudentInvite(intendedActor, { token: rawToken }),
    ).rejects.toMatchObject({ code: 'INVITATION_INVALID' });

    // 4. Repeated invalid class code guesses trigger RATE_LIMITED after 10 attempts per user
    for (let i = 0; i < 9; i += 1) {
      await expect(
        submitClassCodeJoinRequest(intendedActor, { code: 'ABCDEFGH' }),
      ).rejects.toMatchObject({ code: 'INVITATION_INVALID' });
    }
    // 10th attempt still allowed by limit=10 (returns INVITATION_INVALID), 11th hits RATE_LIMITED
    await expect(
      submitClassCodeJoinRequest(intendedActor, { code: 'ABCDEFGH' }),
    ).rejects.toMatchObject({ code: 'INVITATION_INVALID' });
    await expect(
      submitClassCodeJoinRequest(intendedActor, { code: 'ABCDEFGH' }),
    ).rejects.toMatchObject({ code: 'RATE_LIMITED' });
  });

  it('supports CLASS_CODE join requests, candidate profile suggestions, Tutor approval linking, and multi-tutor students (02-006, 02-007, 02-011)', async () => {
    const oneToOne = await createTutorClass(tutorEnglish, {
      name: '1:1 Không Dùng Mã Chung',
      subjectCode: 'ENGLISH',
      gradeLevel: 'Lớp 10',
      classType: 'ONE_TO_ONE',
    });
    const oneToOneCode = await rotateClassJoinCode(tutorEnglish, oneToOne.id);
    expect(oneToOneCode.maxUses).toBe(1);
    expect(oneToOneCode.joinCode.length).toBeGreaterThanOrEqual(6);

    const englishGroup = await createTutorClass(tutorEnglish, {
      name: 'Lớp Nhóm IELTS 10A',
      subjectCode: 'ENGLISH',
      gradeLevel: 'Lớp 10',
      classType: 'SMALL_GROUP',
    });
    const mathGroup = await createTutorClass(tutorMath, {
      name: 'Lớp Nhóm Toán Hình 10',
      subjectCode: 'MATH',
      gradeLevel: 'Lớp 10',
      classType: 'SMALL_GROUP',
    });

    // Tutor English has a pre-existing manual profile for Hoàng Nam
    const manualNamInEnglish = await createManualStudentProfile(tutorEnglish, {
      fullName: 'Đỗ Hoàng Nam (Synthetic)',
      contactEmail: 'nam.multi@example.test',
      gradeLevel: 'Lớp 10',
    });

    // Rotate code twice: first code must be invalidated immediately!
    const firstCode = await rotateClassJoinCode(tutorEnglish, englishGroup.id);
    const activeCode = await rotateClassJoinCode(tutorEnglish, englishGroup.id);
    expect(activeCode.joinCode).not.toBe(firstCode.joinCode);

    memDb.current!.seedUser({
      id: 'user_nam',
      name: 'Đỗ Hoàng Nam',
      email: 'nam.multi@example.test',
      emailVerified: new Date(),
      onboardingStatus: 'NOT_STARTED',
      roles: new Set(),
    });
    const namInitialActor: UserDTO = {
      id: 'user_nam',
      email: 'nam.multi@example.test',
      username: 'hoangnam',
      name: 'Đỗ Hoàng Nam',
      authMethods: ['password'],
      roles: [],
      onboardingStatus: 'NOT_STARTED',
      activeWorkspace: null,
    };

    // Old rotated code is rejected
    await expect(
      submitClassCodeJoinRequest(namInitialActor, { code: firstCode.joinCode }),
    ).rejects.toMatchObject({ code: 'INVITATION_INVALID' });

    // Current code creates a PENDING join request (and retry is idempotent)
    const req1 = await submitClassCodeJoinRequest(namInitialActor, {
      code: activeCode.joinCode,
      studentNote: 'Em Nam học ca tối thứ 3-5 ạ',
    });
    const reqRetry = await submitClassCodeJoinRequest(namInitialActor, {
      code: activeCode.joinCode,
    });
    expect(reqRetry.requestId).toBe(req1.requestId);
    // Role STUDENT is NOT granted before Tutor approves!
    expect(memDb.current!.getState().users.get('user_nam')!.roles.has('STUDENT')).toBe(false);

    // Tutor English lists join requests and sees manualNamInEnglish suggested as candidate!
    const pendingList = await listTutorClassJoinRequests(
      tutorEnglish,
      englishGroup.id,
      'PENDING',
    );
    expect(pendingList).toHaveLength(1);
    expect(pendingList[0].candidateManualProfiles.map((c) => c.profileId)).toContain(
      manualNamInEnglish.id,
    );

    // Tutor English approves and links to manualNamInEnglish
    const resolution = await resolveTutorClassJoinRequest(
      tutorEnglish,
      englishGroup.id,
      req1.requestId,
      {
        decision: 'APPROVE',
        linkToProfileId: manualNamInEnglish.id,
      },
    );
    expect(resolution.status).toBe('APPROVED');
    expect(resolution.studentProfileId).toBe(manualNamInEnglish.id);
    expect(memDb.current!.getState().users.get('user_nam')!.roles.has('STUDENT')).toBe(true);

    // Now the SAME student joins Tutor Math's class via Direct Invite (02-011 Multi-Tutor!)
    const mathInvite = await issueDirectStudentInvite(tutorMath, mathGroup.id, {
      recipientEmail: 'nam.multi@example.test',
    });
    const namStudentActor: UserDTO = {
      ...namInitialActor,
      roles: ['student'],
      onboardingStatus: 'COMPLETE',
      activeWorkspace: 'student',
    };
    const mathRedeem = await redeemDirectStudentInvite(
      namStudentActor,
      { token: extractTokenFromUrl(mathInvite.inviteUrl) },
      'vi',
    );
    expect(mathRedeem.studentProfileId).not.toBe(manualNamInEnglish.id);

    // Student sees BOTH classes from two independent Tutors!
    const myClasses = await listStudentEnrolledClasses(namStudentActor);
    expect(myClasses).toHaveLength(2);
    expect(myClasses.map((c) => c.tutorName).sort()).toEqual(['Cô Mai Anh', 'Thầy Quốc Tuấn']);

    // Removing student from Tutor English's class keeps Tutor Math's class active!
    await removeStudentFromClass(tutorEnglish, englishGroup.id, resolution.enrollmentId!);
    const remainingClasses = await listStudentEnrolledClasses(namStudentActor);
    expect(remainingClasses).toHaveLength(1);
    expect(remainingClasses[0].id).toBe(mathGroup.id);
    expect(remainingClasses[0].tutorName).toBe('Thầy Quốc Tuấn');
  });
});
