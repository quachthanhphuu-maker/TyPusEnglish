import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthStatus, UserDTO } from '@/modules/accounts/contracts/auth-contract';
import { createInMemoryClassesDb } from '../../../../tests/classes/helpers/in-memory-classes-db';

function createExtendedClassesDb() {
  const base = createInMemoryClassesDb();
  const origClassCreate = base.prismaMock.class.create.bind(base.prismaMock.class);
  base.prismaMock.class.create = async (args: any) => {
    const created = await origClassCreate(args);
    const stored = base.getState().classes.get(created.id) as Record<string, unknown> | undefined;
    const zaloPhone = args?.data?.zaloPhone ?? null;
    const zaloGroupUrl = args?.data?.zaloGroupUrl ?? null;
    if (stored) {
      stored.zaloPhone = zaloPhone;
      stored.zaloGroupUrl = zaloGroupUrl;
    }
    return { ...created, zaloPhone, zaloGroupUrl };
  };

  const origFindUnique = base.prismaMock.classInvitation.findUnique.bind(
    base.prismaMock.classInvitation,
  );

  const extendedClient = {
    ...base.prismaMock,
    classInvitation: {
      ...base.prismaMock.classInvitation,
      async findUnique(args: any) {
        const res = await origFindUnique(args);
        if (!res) return null;
        const tutor = base.getState().users.get(res.class.ownerTutorId);
        return {
          ...res,
          class: {
            ...res.class,
            ownerTutor: {
              name: tutor?.name ?? null,
              username: tutor?.username ?? null,
            },
          },
        };
      },
      async findMany({ where }: any) {
        const state = base.getState();
        const now: Date | undefined = where?.expiresAt?.gt;
        return Array.from(state.invitations.values())
          .filter((inv) => {
            if (where?.classId !== undefined && inv.classId !== where.classId) return false;
            if (where?.ownerTutorId !== undefined && inv.ownerTutorId !== where.ownerTutorId) {
              return false;
            }
            if (where?.mode !== undefined && inv.mode !== where.mode) return false;
            if (where?.revokedAt === null && inv.revokedAt !== null) return false;
            if (where?.redeemedAt === null && inv.redeemedAt !== null) return false;
            if (where?.usedCount !== undefined && inv.usedCount !== where.usedCount) return false;
            if (now && !(inv.expiresAt > now)) return false;
            return true;
          })
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
          .map((inv) => ({
            ...inv,
            targetProfile: inv.targetProfileId
              ? { fullName: state.profiles.get(inv.targetProfileId)?.fullName ?? '' }
              : null,
          }));
      },
    },
  };

  return {
    ...base,
    prismaMock: extendedClient,
  };
}

const memDb = vi.hoisted(() => ({
  current: null as ReturnType<typeof createExtendedClassesDb> | null,
}));
const authMock = vi.hoisted(() => ({
  status: { status: 'unauthenticated' } as AuthStatus,
}));
const gmailMock = vi.hoisted(() => ({ send: vi.fn() }));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/db/prisma', () => ({
  get prisma() {
    return memDb.current!.prismaMock;
  },
}));
vi.mock('@/modules/accounts/auth', () => ({
  getAuthStatus: async () => authMock.status,
}));
vi.mock('@/modules/accounts/lib/gmail-api', () => ({
  sendGmailApiMessage: gmailMock.send,
}));
vi.mock('@/modules/accounts/lib/request-context', () => ({
  getAuthRequestContext: () => ({ clientIp: '198.51.100.42', locale: 'vi' }),
  createAuthRequestContext: () => ({ clientIp: '198.51.100.42', locale: 'vi' }),
  runWithAuthRequestContext: (_ctx: unknown, fn: () => unknown) => fn(),
}));

import { GET as getInvitationPreviewRoute } from '@/app/api/v1/invitations/preview/route';
import {
  GET as getDirectInvitationsRoute,
  POST as postDirectInvitationRoute,
} from '@/app/api/v1/tutor/classes/[classId]/invitations/direct/route';
import {
  archiveClassAction,
  createClassAction,
  createStudentProfileAction,
  issueDirectStudentInviteAction,
  redeemDirectInvitationAction,
  revokeClassInvitationAction,
  rotateClassJoinCodeAction,
  updateClassAction,
} from '@/modules/classes/actions';
import {
  getStudentClassDetailQuery,
  getTutorClassDetailQuery,
  getTutorStudentProfileQuery,
  listClassDirectInvitationsQuery,
  listStudentClassesQuery,
  listTutorClassesQuery,
  previewDirectInvitationQuery,
} from '@/modules/classes/queries';
import { buildZaloPhoneUrl } from '@/modules/classes/validators/class-validators';
import { studentService, tutorService } from '@/services/api-client';

function extractToken(inviteUrl: string): string {
  return new URL(inviteUrl).searchParams.get('token')!;
}

const tutorAlpha: UserDTO = {
  id: 'tutor_alpha',
  email: 'alpha.tutor@example.test',
  username: 'tutor_alpha',
  name: 'Cô Lan Phương',
  authMethods: ['password'],
  roles: ['tutor'],
  onboardingStatus: 'COMPLETE',
  activeWorkspace: 'tutor',
};

const tutorBeta: UserDTO = {
  id: 'tutor_beta',
  email: 'beta.tutor@example.test',
  username: 'tutor_beta',
  name: 'Thầy Hoàng Minh',
  authMethods: ['password'],
  roles: ['tutor'],
  onboardingStatus: 'COMPLETE',
  activeWorkspace: 'tutor',
};

const studentViewer: UserDTO = {
  id: 'student_linh',
  email: 'linh.student@example.test',
  username: 'linh_student',
  name: 'Nguyễn Khánh Linh (Synthetic)',
  authMethods: ['password'],
  roles: ['student'],
  onboardingStatus: 'COMPLETE',
  activeWorkspace: 'student',
};

function signInAs(user: UserDTO) {
  authMock.status = {
    status: 'authenticated',
    session: {
      user,
      expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
    },
  };
}

describe('Module 02 Classes & Students — Preview Redaction, Direct Invites, Tutor Isolation, Race Protection, and API Client', () => {
  beforeEach(() => {
    process.env.AUTH_SECRET = 'test-classes-phase1-secret';
    process.env.NEXTAUTH_URL = 'http://localhost:3000';
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('NEXT_PUBLIC_USE_MOCK', 'false');
    gmailMock.send.mockResolvedValue({ id: 'gmail_msg_01' });

    memDb.current = createExtendedClassesDb();
    memDb.current.seedUser({
      id: tutorAlpha.id,
      name: tutorAlpha.name,
      username: tutorAlpha.username,
      email: tutorAlpha.email,
      roles: new Set(['TUTOR']),
    });
    memDb.current.seedUser({
      id: tutorBeta.id,
      name: tutorBeta.name,
      username: tutorBeta.username,
      email: tutorBeta.email,
      roles: new Set(['TUTOR']),
    });
    memDb.current.seedUser({
      id: studentViewer.id,
      name: studentViewer.name,
      username: studentViewer.username,
      email: studentViewer.email,
      emailVerified: new Date(),
      roles: new Set(['STUDENT']),
    });
    authMock.status = { status: 'unauthenticated' };
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
    delete process.env.AUTH_SECRET;
    delete process.env.NEXTAUTH_URL;
  });

  it('redacts raw tokens and full emails on previewDirectInvitationQuery and computes all status and viewerState combinations', async () => {
    signInAs(tutorAlpha);
    const createdClass = await createClassAction({
      name: 'IELTS Academic Intensive 11',
      subjectCode: 'OTHER',
      customSubjectLabel: 'IELTS Writing',
      gradeLevel: 'Lớp 11',
      proficiencyLevel: 'UPPER_INTERMEDIATE',
      proficiencyTag: 'IELTS 6.5',
      classType: 'SMALL_GROUP',
      maxStudents: 8,
    });
    expect(createdClass.success).toBe(true);
    if (!createdClass.success) return;

    const issued = await issueDirectStudentInviteAction(createdClass.data.id, {
      recipientEmail: 'linh.student@example.test',
      locale: 'vi',
      expiresInDays: 7,
    });
    expect(issued.success).toBe(true);
    if (!issued.success) return;
    const rawToken = extractToken(issued.data.inviteUrl);

    // 1. Unauthenticated viewer gets VALID + UNAUTHENTICATED + masked email hint, never raw token or unmasked email
    authMock.status = { status: 'unauthenticated' };
    const unauthPreview = await previewDirectInvitationQuery(rawToken);
    expect(unauthPreview).toEqual({
      status: 'VALID',
      viewerState: 'UNAUTHENTICATED',
      className: 'IELTS Academic Intensive 11',
      subjectCode: 'OTHER',
      customSubjectLabel: 'IELTS Writing',
      gradeLevel: 'Lớp 11',
      tutorName: 'Cô Lan Phương',
      recipientEmailHint: 'li***@example.test',
      expiresAt: issued.data.expiresAt,
    });
    expect(JSON.stringify(unauthPreview)).not.toContain(rawToken);
    expect(JSON.stringify(unauthPreview)).not.toContain('linh.student@example.test');
    expect(Object.keys(unauthPreview).sort()).toEqual([
      'className',
      'customSubjectLabel',
      'expiresAt',
      'gradeLevel',
      'recipientEmailHint',
      'status',
      'subjectCode',
      'tutorName',
      'viewerState',
    ]);

    // 2. Short 2-char local-part email masks to 1 visible character (never exposes full local-part)
    signInAs(tutorAlpha);
    const shortEmailInvite = await issueDirectStudentInviteAction(createdClass.data.id, {
      recipientEmail: 'ab@domain.com',
    });
    expect(shortEmailInvite.success).toBe(true);
    if (!shortEmailInvite.success) return;
    const shortPreview = await previewDirectInvitationQuery(
      extractToken(shortEmailInvite.data.inviteUrl),
    );
    expect(shortPreview.recipientEmailHint).toBe('a***@domain.com');
    expect(JSON.stringify(shortPreview)).not.toContain('ab@domain.com');

    // 3. Unverified Zalo account -> EMAIL_UNVERIFIED
    memDb.current!.seedUser({
      id: 'zalo_unverified',
      email: null,
      emailVerified: null,
      passwordHash: null,
      accounts: [{ provider: 'zalo' }],
      roles: new Set(),
    });
    signInAs({
      id: 'zalo_unverified',
      email: null,
      username: null,
      name: 'Zalo Learner',
      authMethods: ['zalo'],
      roles: [],
      onboardingStatus: 'NOT_STARTED',
      activeWorkspace: null,
    });
    const unverifiedPreview = await previewDirectInvitationQuery(rawToken);
    expect(unverifiedPreview.status).toBe('VALID');
    expect(unverifiedPreview.viewerState).toBe('EMAIL_UNVERIFIED');

    // 4. Verified mismatched email -> EMAIL_MISMATCH
    signInAs(tutorBeta);
    const mismatchPreview = await previewDirectInvitationQuery(rawToken);
    expect(mismatchPreview.status).toBe('VALID');
    expect(mismatchPreview.viewerState).toBe('EMAIL_MISMATCH');

    // 5. Verified matching recipient via GET /api/v1/invitations/preview -> READY_TO_REDEEM
    signInAs(studentViewer);
    const previewRes = await getInvitationPreviewRoute(
      new Request(`http://localhost:3000/api/v1/invitations/preview?token=${encodeURIComponent(rawToken)}`),
    );
    expect(previewRes.status).toBe(200);
    expect(previewRes.headers.get('cache-control')).toContain('private, no-store');
    const previewJson = await previewRes.json();
    expect(previewJson).toEqual({
      success: true,
      data: expect.objectContaining({
        status: 'VALID',
        viewerState: 'READY_TO_REDEEM',
        recipientEmailHint: 'li***@example.test',
      }),
    });

    // 6. Malformed and unknown tokens -> INVALID_OR_EXPIRED with all class/email fields null
    const invalidPreview = await previewDirectInvitationQuery('bad');
    expect(invalidPreview).toEqual({
      status: 'INVALID_OR_EXPIRED',
      viewerState: 'EMAIL_MISMATCH',
      className: null,
      subjectCode: null,
      customSubjectLabel: null,
      gradeLevel: null,
      tutorName: null,
      recipientEmailHint: null,
      expiresAt: null,
    });

    const unknownPreview = await previewDirectInvitationQuery('A'.repeat(43));
    expect(unknownPreview.status).toBe('INVALID_OR_EXPIRED');
    expect(unknownPreview.className).toBeNull();
    expect(unknownPreview.recipientEmailHint).toBeNull();

    // 7. Revoked invite -> REVOKED; Expired invite -> INVALID_OR_EXPIRED
    signInAs(tutorAlpha);
    await revokeClassInvitationAction(createdClass.data.id, shortEmailInvite.data.invitationId);
    const revokedPreview = await previewDirectInvitationQuery(
      extractToken(shortEmailInvite.data.inviteUrl),
    );
    expect(revokedPreview.status).toBe('REVOKED');

    // Expire another invite in memory and verify INVALID_OR_EXPIRED redaction
    const expiringInvite = await issueDirectStudentInviteAction(createdClass.data.id, {
      recipientEmail: 'expired.user@example.test',
      expiresInDays: 1,
    });
    expect(expiringInvite.success).toBe(true);
    if (!expiringInvite.success) return;
    memDb.current!.getState().invitations.get(expiringInvite.data.invitationId)!.expiresAt =
      new Date(Date.now() - 60_000);
    const expiredPreview = await previewDirectInvitationQuery(
      extractToken(expiringInvite.data.inviteUrl),
    );
    expect(expiredPreview.status).toBe('INVALID_OR_EXPIRED');
    expect(expiredPreview.className).toBeNull();
    expect(expiredPreview.recipientEmailHint).toBeNull();

    // 8. Redeemed invite -> ALREADY_REDEEMED; Archived class -> CLASS_ARCHIVED
    signInAs(studentViewer);
    const redeemed = await redeemDirectInvitationAction(rawToken, 'vi');
    expect(redeemed.success).toBe(true);
    const afterRedeemPreview = await previewDirectInvitationQuery(rawToken);
    expect(afterRedeemPreview.status).toBe('ALREADY_REDEEMED');

    signInAs(tutorAlpha);
    const preArchiveInvite = await issueDirectStudentInviteAction(createdClass.data.id, {
      recipientEmail: 'archive.check@example.test',
    });
    expect(preArchiveInvite.success).toBe(true);
    if (!preArchiveInvite.success) return;
    await archiveClassAction(createdClass.data.id);
    const archivedPreview = await previewDirectInvitationQuery(
      extractToken(preArchiveInvite.data.inviteUrl),
    );
    expect(archivedPreview.status).toBe('CLASS_ARCHIVED');
  });

  it('lists only active direct invitations for the owning tutor and enforces strict tutor isolation and role checks', async () => {
    signInAs(tutorAlpha);
    const clsRes = await createClassAction({
      name: 'Toán Tư Duy Nhóm 10',
      subjectCode: 'MATH',
      gradeLevel: 'Lớp 10',
      classType: 'SMALL_GROUP',
      maxStudents: 12,
    });
    expect(clsRes.success).toBe(true);
    if (!clsRes.success) return;
    const classId = clsRes.data.id;

    const profileRes = await createStudentProfileAction({
      fullName: 'Lê Gia Huy (Synthetic)',
      contactEmail: 'huy.student@example.test',
      gradeLevel: 'Lớp 10',
    });
    expect(profileRes.success).toBe(true);
    if (!profileRes.success) return;

    // Issue class code + two direct invites (one linked to manual profile, one later revoked)
    const codeRes = await rotateClassJoinCodeAction(classId, { maxUses: 10 });
    expect(codeRes.success).toBe(true);

    const activeInvite = await issueDirectStudentInviteAction(classId, {
      recipientEmail: 'huy.student@example.test',
      targetProfileId: profileRes.data.id,
    });
    const toRevokeInvite = await issueDirectStudentInviteAction(classId, {
      recipientEmail: 'other.student@example.test',
    });
    expect(activeInvite.success && toRevokeInvite.success).toBe(true);
    if (!activeInvite.success || !toRevokeInvite.success) return;

    await revokeClassInvitationAction(classId, toRevokeInvite.data.invitationId);

    // Owning tutor sees only the active direct invite (no CLASS_CODE, no revoked, no tokenHash)
    const directList = await listClassDirectInvitationsQuery(classId);
    expect(directList).toHaveLength(1);
    expect(directList[0]).toEqual({
      invitationId: activeInvite.data.invitationId,
      recipientEmail: 'huy.student@example.test',
      targetProfileId: profileRes.data.id,
      targetProfileName: 'Lê Gia Huy (Synthetic)',
      expiresAt: activeInvite.data.expiresAt,
      createdAt: expect.any(String),
    });
    expect('tokenHash' in (directList[0] as unknown as Record<string, unknown>)).toBe(false);

    // REST GET /api/v1/tutor/classes/[classId]/invitations/direct returns 200 for owning tutor
    const ownerGetRes = await getDirectInvitationsRoute(
      new Request(`http://localhost:3000/api/v1/tutor/classes/${classId}/invitations/direct`),
      { params: { classId } },
    );
    expect(ownerGetRes.status).toBe(200);
    const ownerGetBody = await ownerGetRes.json();
    expect(ownerGetBody.data).toHaveLength(1);

    // Tutor Beta is strictly isolated (404 CLASS_NOT_FOUND on class detail, student profile, and direct invites)
    signInAs(tutorBeta);
    await expect(getTutorClassDetailQuery(classId)).rejects.toMatchObject({
      code: 'CLASS_NOT_FOUND',
    });
    await expect(getTutorStudentProfileQuery(profileRes.data.id)).rejects.toMatchObject({
      code: 'STUDENT_PROFILE_NOT_FOUND',
    });
    const crossTutorRes = await getDirectInvitationsRoute(
      new Request(`http://localhost:3000/api/v1/tutor/classes/${classId}/invitations/direct`),
      { params: { classId } },
    );
    expect(crossTutorRes.status).toBe(404);
    await expect(crossTutorRes.json()).resolves.toEqual({
      success: false,
      errorCode: 'CLASS_NOT_FOUND',
    });

    // Student actor is denied with 403 FORBIDDEN on tutor direct-invitations route and cross-origin POST is rejected
    signInAs(studentViewer);
    const studentForbiddenRes = await getDirectInvitationsRoute(
      new Request(`http://localhost:3000/api/v1/tutor/classes/${classId}/invitations/direct`),
      { params: { classId } },
    );
    expect(studentForbiddenRes.status).toBe(403);

    signInAs(tutorAlpha);
    const csrfPostRes = await postDirectInvitationRoute(
      new Request(`http://localhost:3000/api/v1/tutor/classes/${classId}/invitations/direct`, {
        method: 'POST',
        headers: {
          host: 'localhost:3000',
          origin: 'https://evil.example.org',
          'content-type': 'application/json',
        },
        body: JSON.stringify({ recipientEmail: 'csrf@example.test' }),
      }),
      { params: { classId } },
    );
    expect(csrfPostRes.status).toBe(403);

    // Switching SMALL_GROUP -> ONE_TO_ONE revokes open CLASS_CODE automatically
    const converted = await updateClassAction(classId, { classType: 'ONE_TO_ONE' });
    expect(converted.success).toBe(true);
    if (converted.success) {
      expect(converted.data.classType).toBe('ONE_TO_ONE');
      expect(converted.data.maxStudents).toBe(1);
      expect(converted.data.activeClassCode).toBeNull();
    }
  });

  it('protects single-use direct invitations against concurrent replay and connects tutorService/studentService when NEXT_PUBLIC_USE_MOCK=false', async () => {
    signInAs(tutorAlpha);
    const cls = await createClassAction({
      name: '1:1 Speaking Coaching',
      subjectCode: 'ENGLISH',
      gradeLevel: 'Lớp 12',
      classType: 'ONE_TO_ONE',
    });
    expect(cls.success).toBe(true);
    if (!cls.success) return;

    const manualStudent = await createStudentProfileAction({
      fullName: 'Nguyễn Khánh Linh (Synthetic)',
      contactEmail: 'linh.student@example.test',
      gradeLevel: 'Lớp 12',
      initialClassId: cls.data.id,
    });
    expect(manualStudent.success).toBe(true);
    if (!manualStudent.success) return;

    const invite = await issueDirectStudentInviteAction(cls.data.id, {
      recipientEmail: 'linh.student@example.test',
      targetProfileId: manualStudent.data.id,
    });
    expect(invite.success).toBe(true);
    if (!invite.success) return;
    const token = extractToken(invite.data.inviteUrl);

    // Concurrent replay test through server action
    signInAs(studentViewer);
    const [attempt1, attempt2] = await Promise.all([
      redeemDirectInvitationAction(token, 'en'),
      redeemDirectInvitationAction(token, 'en'),
    ]);
    const outcomes = [attempt1, attempt2];
    expect(outcomes.filter((o) => o.success)).toHaveLength(1);
    expect(outcomes.filter((o) => !o.success && o.errorCode === 'INVITATION_INVALID')).toHaveLength(
      1,
    );

    // Verify studentService reads live backend data when NEXT_PUBLIC_USE_MOCK=false
    const myLegacyClasses = await studentService.getMyClasses();
    expect(myLegacyClasses).toHaveLength(1);
    expect(myLegacyClasses[0].id).toBe(cls.data.id);

    const myDetailedClasses = await studentService.getStudentClasses();
    expect(myDetailedClasses).toHaveLength(1);
    expect(myDetailedClasses[0].tutorName).toBe('Cô Lan Phương');

    const studentDetail = await studentService.getStudentClassDetail(cls.data.id);
    expect(studentDetail?.id).toBe(cls.data.id);
    expect(await studentService.getStudentClassDetail('cls_nonexistent')).toBeNull();

    // Verify tutorService reads live backend data when NEXT_PUBLIC_USE_MOCK=false
    signInAs(tutorAlpha);
    const tutorLegacy = await tutorService.getClasses();
    expect(tutorLegacy).toHaveLength(1);
    expect(tutorLegacy[0].name).toBe('1:1 Speaking Coaching');

    const tutorPage = await tutorService.listTutorClasses();
    expect(tutorPage.totalCount).toBe(1);
    const tutorDetail = await tutorService.getTutorClassDetail(cls.data.id);
    expect(tutorDetail?.members).toHaveLength(1);

    const studentsPage = await tutorService.listTutorStudents({ hasAccount: true });
    expect(studentsPage.totalCount).toBe(1);
    const profileDetail = await tutorService.getTutorStudentDetail(manualStudent.data.id);
    expect(profileDetail?.hasAccount).toBe(true);

    // Verify Modules 03-10 mocks remain intact when NEXT_PUBLIC_USE_MOCK=true
    vi.stubEnv('NEXT_PUBLIC_USE_MOCK', 'true');
    const mockLessons = await tutorService.getLessons();
    expect(mockLessons.length).toBeGreaterThan(0);
    const mockSchedule = await studentService.getSchedule();
    expect(mockSchedule.length).toBeGreaterThan(0);
  });

  it('validates, persists, and exposes class-level Zalo phone & group links strictly to owning tutor and active enrolled students', async () => {
    expect(buildZaloPhoneUrl('+84 912-345.678')).toBe('https://zalo.me/84912345678');
    expect(buildZaloPhoneUrl('0912 345 678')).toBe('https://zalo.me/0912345678');
    expect(buildZaloPhoneUrl('12345')).toBeNull();

    signInAs(tutorAlpha);

    // Reject javascript:, http://, non-Zalo domains, and invalid phone numbers
    for (const badUrl of [
      'javascript:alert(1)',
      'http://zalo.me/g/abc123',
      'https://evil.example/zalo.me',
      'https://zalo.me.attacker.test/g/abc123',
    ]) {
      const rejectedUrl = await createClassAction({
        name: 'Bad Zalo URL Class',
        subjectCode: 'ENGLISH',
        gradeLevel: 'Lớp 10',
        classType: 'SMALL_GROUP',
        zaloGroupUrl: badUrl,
      });
      expect(rejectedUrl.success).toBe(false);
      if (!rejectedUrl.success) {
        expect(rejectedUrl.errorCode).toBe('VALIDATION_ERROR');
      }
    }

    const rejectedPhone = await createClassAction({
      name: 'Bad Zalo Phone Class',
      subjectCode: 'ENGLISH',
      gradeLevel: 'Lớp 10',
      classType: 'SMALL_GROUP',
      zaloPhone: '123-abc',
    });
    expect(rejectedPhone.success).toBe(false);
    if (!rejectedPhone.success) {
      expect(rejectedPhone.errorCode).toBe('VALIDATION_ERROR');
    }

    // Create class with valid Zalo phone & zalo.me group link
    const created = await createClassAction({
      name: 'IELTS Zalo Cohort',
      subjectCode: 'ENGLISH',
      gradeLevel: 'Lớp 12',
      classType: 'SMALL_GROUP',
      zaloPhone: '+84 912-345.678',
      zaloGroupUrl: 'https://zalo.me/g/typuscohort12',
    });
    expect(created.success).toBe(true);
    if (!created.success) return;

    expect(created.data.zaloPhone).toBe('+84912345678');
    expect(created.data.tutorZaloUrl).toBe('https://zalo.me/84912345678');
    expect(created.data.zaloGroupUrl).toBe('https://zalo.me/g/typuscohort12');

    const tutorList = await listTutorClassesQuery();
    expect(tutorList.items[0]?.tutorZaloUrl).toBe('https://zalo.me/84912345678');
    expect(tutorList.items[0]?.zaloGroupUrl).toBe('https://zalo.me/g/typuscohort12');

    // Cross-tutor cannot read class Zalo details
    signInAs(tutorBeta);
    await expect(getTutorClassDetailQuery(created.data.id)).rejects.toMatchObject({
      code: 'CLASS_NOT_FOUND',
    });

    // Unenrolled student cannot read class Zalo details (anti-enumeration CLASS_NOT_FOUND)
    signInAs(studentViewer);
    await expect(getStudentClassDetailQuery(created.data.id)).rejects.toMatchObject({
      code: 'CLASS_NOT_FOUND',
    });

    // Enroll studentViewer via direct invite and verify StudentClassSummaryDTO & StudentClassDetailDTO expose Zalo links
    signInAs(tutorAlpha);
    const invite = await issueDirectStudentInviteAction(created.data.id, {
      recipientEmail: 'linh.student@example.test',
    });
    expect(invite.success).toBe(true);
    if (!invite.success) return;

    signInAs(studentViewer);
    const redeemed = await redeemDirectInvitationAction(
      extractToken(invite.data.inviteUrl),
      'vi',
    );
    expect(redeemed.success).toBe(true);

    const studentClasses = await listStudentClassesQuery();
    expect(studentClasses).toHaveLength(1);
    expect(studentClasses[0]?.zaloPhone).toBe('+84912345678');
    expect(studentClasses[0]?.tutorZaloUrl).toBe('https://zalo.me/84912345678');
    expect(studentClasses[0]?.zaloGroupUrl).toBe('https://zalo.me/g/typuscohort12');

    const studentDetail = await getStudentClassDetailQuery(created.data.id);
    expect(studentDetail.tutorZaloUrl).toBe('https://zalo.me/84912345678');
    expect(studentDetail.zaloGroupUrl).toBe('https://zalo.me/g/typuscohort12');

    // Update to chat.zalo.me URL and clear phone
    signInAs(tutorAlpha);
    const updated = await updateClassAction(created.data.id, {
      zaloPhone: '',
      zaloGroupUrl: 'https://chat.zalo.me/?g=updatedgroup99',
    });
    expect(updated.success).toBe(true);
    if (!updated.success) return;
    expect(updated.data.zaloPhone).toBeNull();
    expect(updated.data.tutorZaloUrl).toBeNull();
    expect(updated.data.zaloGroupUrl).toBe('https://chat.zalo.me/?g=updatedgroup99');
  });
});
