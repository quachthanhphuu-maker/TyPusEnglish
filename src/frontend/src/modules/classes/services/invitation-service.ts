import 'server-only';

import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db/prisma';
import { getAuthStatus } from '@/modules/accounts/auth';
import type { UserDTO } from '@/modules/accounts/contracts/auth-contract';
import { sendGmailApiMessage } from '@/lib/gmail-api';
import {
  ensureDefaultWorkspacePreference,
  grantVerifiedInvitationRole,
  verifyInvitationRecipientEmail,
} from '@/modules/accounts/public-api';
import type {
  ActiveDirectInviteSummaryDTO,
  ClassCodeInvitationPreviewDTO,
  ClassInviteLinkDTO,
  ClassJoinRequestResolutionDTO,
  ClassJoinRequestTutorDTO,
  DirectInvitationPreviewDTO,
  DirectInvitationPreviewStatus,
  DirectInvitationViewerState,
  IssuedClassCodeDTO,
  IssuedDirectInviteDTO,
  JoinRequestStatus,
  RedeemedInvitationResultDTO,
  SubmittedJoinRequestDTO,
} from '../contracts/class-contract';
import { canClass } from '../lib/authorization';
import { ClassDomainError } from '../lib/errors';
import {
  buildClassCodeHint,
  generateClassJoinCode,
  generateDirectInviteToken,
  hashInvitationSecret,
  normalizeClassJoinCode,
} from '../lib/invitation-crypto';
import {
  maskRecipientEmailHint,
  toActiveDirectInviteSummaryDTO,
  toClassJoinRequestTutorDTO,
} from '../mappers/class-dto-mapper';
import { findClassHeaderById, lockClassForUpdate } from '../repositories/class-repository';
import { findEnrollmentByClassAndProfile } from '../repositories/enrollment-repository';
import {
  appendClassAuditEvent,
  claimDirectInvitationAtomic,
  consumeClassCodeSlotAtomic,
  createClassInvitationRecord,
  createClassJoinRequestRecord,
  findActiveClassCodeForClass,
  findClassCodePreviewByTokenHash,
  findClassInvitationByIdInClass,
  findClassInvitationByTokenHash,
  findDirectInvitationPreviewByTokenHash,
  findJoinRequestByIdInClass,
  findPendingJoinRequestForStudent,
  listActiveDirectInvitationsForClass,
  listJoinRequestsForClass,
  markJoinRequestResolvedAtomic,
  revokeActiveClassCodes,
  revokeConflictingDirectInvites,
  revokeInvitationByIdRecord,
} from '../repositories/invitation-repository';
import {
  createStudentProfileRecord,
  findCandidateManualProfilesForJoinRequest,
  findStudentProfileByTutorAndUser,
  findStudentProfileHeader,
  linkAccountToManualProfileAtomic,
} from '../repositories/student-profile-repository';
import {
  IssueDirectInviteSchema,
  RedeemDirectInviteSchema,
  ResolveJoinRequestSchema,
  ResourceIdSchema,
  RotateClassCodeSchema,
  SubmitClassCodeJoinSchema,
  parseClassInput,
} from '../validators/class-validators';
import { enforceClassesRateLimit, getClientIpFromContext } from './actor-context';
import { enrollProfileInLockedClassTx } from './enrollment-service';

const DAY_MS = 24 * 60 * 60 * 1000;
const INVITE_REDEEM_WINDOW_MS = 15 * 60 * 1000;
const INVITE_ISSUE_WINDOW_MS = 60 * 60 * 1000;

function buildDirectInviteUrl(rawToken: string, locale: 'vi' | 'en'): string {
  const baseUrl = process.env.NEXTAUTH_URL || 'http://localhost:3000';
  const url = new URL(`/${locale}/invite`, baseUrl);
  url.searchParams.set('token', rawToken);
  return url.toString();
}

async function deliverDirectInvitationEmailSafe(params: {
  recipientEmail: string;
  inviteUrl: string;
  className: string;
  locale: 'vi' | 'en';
  expiresInDays: number;
}): Promise<void> {
  if (!process.env.NEXTAUTH_URL) {
    return;
  }

  const isVi = params.locale === 'vi';
  const subject = isVi
    ? `Lời mời tham gia lớp học trên TyPusEnglish`
    : `Invitation to join a TyPusEnglish class`;
  const text = isVi
    ? `Bạn nhận được lời mời tham gia lớp "${params.className}" trên TyPusEnglish.\nMở liên kết này bằng tài khoản có email ${params.recipientEmail}: ${params.inviteUrl}\nLời mời có hiệu lực trong ${params.expiresInDays} ngày và chỉ sử dụng một lần.`
    : `You have been invited to join "${params.className}" on TyPusEnglish.\nOpen this link signed in with ${params.recipientEmail}: ${params.inviteUrl}\nThis single-use link expires in ${params.expiresInDays} days.`;

  if (process.env.NODE_ENV !== 'production') {
    console.info(`[Classes Dev Invite] (${params.recipientEmail}): ${params.inviteUrl}`);
  }

  try {
    await sendGmailApiMessage({
      to: params.recipientEmail,
      subject,
      text,
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (/^GMAIL_/.test(error.message) || error.message === 'EMAIL_APP_URL_NOT_CONFIGURED')
    ) {
      console.error('Class invitation email delivery failed:', error.message);
      return;
    }
    throw error;
  }
}

async function resolveOrLinkStudentProfileTx(
  tx: Prisma.TransactionClient,
  params: {
    ownerTutorId: string;
    studentUserId: string;
    fallbackFullName: string;
    fallbackEmail: string | null;
    targetProfileId: string | null;
    strictInvalidOnAlreadyLinkedOtherUser: boolean;
    now: Date;
  },
): Promise<string> {
  const existingProfileForUser = await findStudentProfileByTutorAndUser(
    tx,
    params.ownerTutorId,
    params.studentUserId,
  );

  if (params.targetProfileId) {
    const targetProfile = await findStudentProfileHeader(
      tx,
      params.targetProfileId,
      params.ownerTutorId,
    );
    if (!targetProfile) {
      throw new ClassDomainError('STUDENT_PROFILE_NOT_FOUND');
    }
    if (targetProfile.status !== 'ACTIVE') {
      throw new ClassDomainError('STUDENT_PROFILE_ARCHIVED');
    }
    if (targetProfile.userId && targetProfile.userId !== params.studentUserId) {
      throw new ClassDomainError(
        params.strictInvalidOnAlreadyLinkedOtherUser
          ? 'INVITATION_INVALID'
          : 'PROFILE_ALREADY_LINKED',
      );
    }
    if (existingProfileForUser && existingProfileForUser.id !== targetProfile.id) {
      throw new ClassDomainError('PROFILE_LINK_CONFLICT');
    }

    if (!targetProfile.userId) {
      const linked = await linkAccountToManualProfileAtomic(
        tx,
        targetProfile.id,
        params.ownerTutorId,
        params.studentUserId,
        params.now,
      );
      if (!linked) {
        throw new ClassDomainError(
          params.strictInvalidOnAlreadyLinkedOtherUser
            ? 'INVITATION_INVALID'
            : 'PROFILE_ALREADY_LINKED',
        );
      }
    }

    return targetProfile.id;
  }

  if (existingProfileForUser) {
    if (existingProfileForUser.status !== 'ACTIVE') {
      throw new ClassDomainError('STUDENT_PROFILE_ARCHIVED');
    }
    return existingProfileForUser.id;
  }

  const created = await createStudentProfileRecord(tx, {
    ownerTutorId: params.ownerTutorId,
    userId: params.studentUserId,
    fullName: params.fallbackFullName,
    displayName: null,
    contactEmail: params.fallbackEmail,
    contactPhone: null,
    gradeLevel: null,
    proficiencyLevel: 'UNSPECIFIED',
    proficiencyTag: null,
    learningGoals: null,
    tutorNotes: null,
    linkedAt: params.now,
  });
  return created.id;
}

export async function issueDirectStudentInvite(
  actor: UserDTO,
  rawClassId: unknown,
  rawInput: unknown,
): Promise<IssuedDirectInviteDTO> {
  const classId = parseClassInput(ResourceIdSchema, rawClassId);
  const input = parseClassInput(IssueDirectInviteSchema, rawInput);
  if (!actor.roles.includes('tutor')) {
    throw new ClassDomainError('FORBIDDEN');
  }

  await enforceClassesRateLimit([
    { key: `class-invite-issue:${actor.id}`, limit: 30, windowMs: INVITE_ISSUE_WINDOW_MS },
    {
      key: `class-invite-issue-ip:${getClientIpFromContext()}`,
      limit: 60,
      windowMs: INVITE_ISSUE_WINDOW_MS,
    },
  ]);

  const now = new Date();
  const expiresAt = new Date(now.getTime() + input.expiresInDays * DAY_MS);
  const rawToken = generateDirectInviteToken();
  const tokenHash = hashInvitationSecret(rawToken);

  const { invitation, className } = await prisma.$transaction(async (tx) => {
    const locked = await lockClassForUpdate(tx, classId);
    if (!locked || locked.owner_tutor_id !== actor.id) {
      throw new ClassDomainError('CLASS_NOT_FOUND');
    }
    if (locked.status !== 'ACTIVE') {
      throw new ClassDomainError('CLASS_ARCHIVED');
    }
    if (
      !canClass(actor, 'invitation:manage', {
        ownerTutorId: locked.owner_tutor_id,
        classStatus: locked.status,
      })
    ) {
      throw new ClassDomainError('FORBIDDEN');
    }

    const cls = await tx.class.findUnique({
      where: { id: classId },
      select: { name: true },
    });
    if (!cls) {
      throw new ClassDomainError('CLASS_NOT_FOUND');
    }

    if (input.targetProfileId) {
      const targetProfile = await findStudentProfileHeader(
        tx,
        input.targetProfileId,
        actor.id,
      );
      if (!targetProfile) {
        throw new ClassDomainError('STUDENT_PROFILE_NOT_FOUND');
      }
      if (targetProfile.status !== 'ACTIVE') {
        throw new ClassDomainError('STUDENT_PROFILE_ARCHIVED');
      }
      if (targetProfile.userId) {
        throw new ClassDomainError('PROFILE_ALREADY_LINKED');
      }
    }

    await revokeConflictingDirectInvites(
      tx,
      classId,
      input.recipientEmail,
      input.targetProfileId,
      now,
    );

    const created = await createClassInvitationRecord(tx, {
      classId,
      ownerTutorId: actor.id,
      mode: 'DIRECT_INVITE',
      tokenHash,
      targetProfileId: input.targetProfileId,
      recipientEmail: input.recipientEmail,
      maxUses: 1,
      expiresAt,
      createdById: actor.id,
    });

    await appendClassAuditEvent(tx, {
      actorUserId: actor.id,
      action: 'DIRECT_INVITE_ISSUED',
      targetType: 'INVITATION',
      targetId: created.id,
      metadata: {
        classId,
        hasTargetProfile: Boolean(input.targetProfileId),
      },
    });

    return { invitation: created, className: cls.name };
  });

  const inviteUrl = buildDirectInviteUrl(rawToken, input.locale);
  await deliverDirectInvitationEmailSafe({
    recipientEmail: input.recipientEmail,
    inviteUrl,
    className,
    locale: input.locale,
    expiresInDays: input.expiresInDays,
  });

  return {
    invitationId: invitation.id,
    inviteUrl,
    recipientEmail: input.recipientEmail,
    targetProfileId: invitation.targetProfileId,
    expiresAt: invitation.expiresAt.toISOString(),
  };
}

export async function rotateClassJoinCode(
  actor: UserDTO,
  rawClassId: unknown,
  rawInput: unknown = {},
): Promise<IssuedClassCodeDTO> {
  const classId = parseClassInput(ResourceIdSchema, rawClassId);
  const input = parseClassInput(RotateClassCodeSchema, rawInput ?? {});
  if (!actor.roles.includes('tutor')) {
    throw new ClassDomainError('FORBIDDEN');
  }

  await enforceClassesRateLimit([
    { key: `class-code-rotate:${actor.id}`, limit: 20, windowMs: INVITE_ISSUE_WINDOW_MS },
  ]);

  const now = new Date();
  const expiresAt = new Date(now.getTime() + input.expiresInDays * DAY_MS);
  const joinCode = generateClassJoinCode();
  const tokenHash = hashInvitationSecret(joinCode);
  const codeHint = buildClassCodeHint(joinCode);

  const created = await prisma.$transaction(async (tx) => {
    const locked = await lockClassForUpdate(tx, classId);
    if (!locked || locked.owner_tutor_id !== actor.id) {
      throw new ClassDomainError('CLASS_NOT_FOUND');
    }
    if (locked.status !== 'ACTIVE') {
      throw new ClassDomainError('CLASS_ARCHIVED');
    }
    if (
      !canClass(actor, 'invitation:manage', {
        ownerTutorId: locked.owner_tutor_id,
        classStatus: locked.status,
      })
    ) {
      throw new ClassDomainError('FORBIDDEN');
    }
    const effectiveMaxUses =
      locked.class_type === 'ONE_TO_ONE' ? 1 : input.maxUses;

    await revokeActiveClassCodes(tx, classId, now);

    const record = await createClassInvitationRecord(tx, {
      classId,
      ownerTutorId: actor.id,
      mode: 'CLASS_CODE',
      tokenHash,
      codeHint: joinCode,
      maxUses: effectiveMaxUses,
      expiresAt,
      createdById: actor.id,
    });

    await appendClassAuditEvent(tx, {
      actorUserId: actor.id,
      action: 'CLASS_CODE_ROTATED',
      targetType: 'INVITATION',
      targetId: record.id,
      metadata: { classId, maxUses: effectiveMaxUses },
    });

    return record;
  });

  return {
    invitationId: created.id,
    joinCode,
    codeHint,
    maxUses: created.maxUses,
    expiresAt: created.expiresAt.toISOString(),
  };
}

export async function getOrCreateClassInviteLink(
  actor: UserDTO,
  rawClassId: unknown,
): Promise<ClassInviteLinkDTO> {
  const classId = parseClassInput(ResourceIdSchema, rawClassId);
  if (!actor.roles.includes('tutor')) {
    throw new ClassDomainError('FORBIDDEN');
  }

  const now = new Date();

  return prisma.$transaction(async (tx) => {
    const locked = await lockClassForUpdate(tx, classId);
    if (!locked || locked.owner_tutor_id !== actor.id) {
      throw new ClassDomainError('CLASS_NOT_FOUND');
    }
    if (locked.status !== 'ACTIVE') {
      throw new ClassDomainError('CLASS_ARCHIVED');
    }
    if (
      !canClass(actor, 'invitation:manage', {
        ownerTutorId: locked.owner_tutor_id,
        classStatus: locked.status,
      })
    ) {
      throw new ClassDomainError('FORBIDDEN');
    }

    const existing = await findActiveClassCodeForClass(tx, classId, actor.id, now);
    if (existing && existing.usedCount < existing.maxUses && existing.codeHint) {
      const normalized = normalizeClassJoinCode(existing.codeHint);
      if (normalized && hashInvitationSecret(normalized) === existing.tokenHash) {
        return {
          invitationId: existing.id,
          code: normalized,
          invitePath: `/invite?code=${normalized}`,
          expiresAt: existing.expiresAt.toISOString(),
        };
      }
    }

    const joinCode = generateClassJoinCode();
    const tokenHash = hashInvitationSecret(joinCode);
    const expiresAt = new Date(now.getTime() + 30 * DAY_MS);
    const maxUses =
      locked.class_type === 'ONE_TO_ONE' ? 1 : Math.max(locked.max_students, 30);

    await revokeActiveClassCodes(tx, classId, now);

    const record = await createClassInvitationRecord(tx, {
      classId,
      ownerTutorId: actor.id,
      mode: 'CLASS_CODE',
      tokenHash,
      codeHint: joinCode,
      maxUses,
      expiresAt,
      createdById: actor.id,
    });

    await appendClassAuditEvent(tx, {
      actorUserId: actor.id,
      action: 'CLASS_CODE_ROTATED',
      targetType: 'INVITATION',
      targetId: record.id,
      metadata: { classId, maxUses },
    });

    return {
      invitationId: record.id,
      code: joinCode,
      invitePath: `/invite?code=${joinCode}`,
      expiresAt: record.expiresAt.toISOString(),
    };
  });
}

export async function revokeClassInvitation(
  actor: UserDTO,
  rawClassId: unknown,
  rawInvitationId: unknown,
): Promise<{ id: string; revokedAt: string }> {
  const classId = parseClassInput(ResourceIdSchema, rawClassId);
  const invitationId = parseClassInput(ResourceIdSchema, rawInvitationId);
  if (!actor.roles.includes('tutor')) {
    throw new ClassDomainError('FORBIDDEN');
  }

  const classHeader = await findClassHeaderById(prisma, classId);
  if (!classHeader || classHeader.ownerTutorId !== actor.id) {
    throw new ClassDomainError('CLASS_NOT_FOUND');
  }
  if (classHeader.status !== 'ACTIVE') {
    throw new ClassDomainError('CLASS_ARCHIVED');
  }
  if (
    !canClass(actor, 'invitation:manage', {
      ownerTutorId: classHeader.ownerTutorId,
      classStatus: classHeader.status,
    })
  ) {
    throw new ClassDomainError('FORBIDDEN');
  }

  const now = new Date();
  return prisma.$transaction(async (tx) => {
    const existing = await findClassInvitationByIdInClass(
      tx,
      invitationId,
      classId,
      actor.id,
    );
    if (!existing) {
      throw new ClassDomainError('INVITATION_NOT_FOUND');
    }
    if (existing.revokedAt) {
      return { id: existing.id, revokedAt: existing.revokedAt.toISOString() };
    }

    const revoked = await revokeInvitationByIdRecord(tx, existing.id, now);
    await appendClassAuditEvent(tx, {
      actorUserId: actor.id,
      action: 'INVITATION_REVOKED',
      targetType: 'INVITATION',
      targetId: existing.id,
      metadata: { classId, mode: existing.mode },
    });

    return {
      id: revoked.id,
      revokedAt: (revoked.revokedAt ?? now).toISOString(),
    };
  });
}

export async function redeemDirectStudentInvite(
  actor: UserDTO,
  rawInput: unknown,
  locale: 'vi' | 'en' = 'vi',
): Promise<RedeemedInvitationResultDTO> {
  if (!canClass(actor, 'invitation:redeem_direct')) {
    throw new ClassDomainError('FORBIDDEN');
  }

  let token: string;
  try {
    token = parseClassInput(RedeemDirectInviteSchema, rawInput).token;
  } catch {
    throw new ClassDomainError('INVITATION_INVALID');
  }

  const tokenHash = hashInvitationSecret(token);
  const now = new Date();
  await enforceClassesRateLimit(
    [
      { key: `redeem-invite-user:${actor.id}`, limit: 10, windowMs: INVITE_REDEEM_WINDOW_MS },
      {
        key: `redeem-invite-ip:${getClientIpFromContext()}`,
        limit: 20,
        windowMs: INVITE_REDEEM_WINDOW_MS,
      },
      { key: `redeem-invite-token:${tokenHash}`, limit: 10, windowMs: INVITE_REDEEM_WINDOW_MS },
    ],
    now,
  );

  const invitation = await findClassInvitationByTokenHash(prisma, tokenHash);
  if (
    !invitation ||
    invitation.mode !== 'DIRECT_INVITE' ||
    !invitation.recipientEmail ||
    invitation.revokedAt ||
    invitation.redeemedAt ||
    invitation.expiresAt <= now ||
    invitation.usedCount >= invitation.maxUses ||
    invitation.class.status !== 'ACTIVE'
  ) {
    throw new ClassDomainError('INVITATION_INVALID');
  }

  const result = await prisma.$transaction(async (tx) => {
    const emailVerification = await verifyInvitationRecipientEmail(
      tx,
      actor.id,
      invitation.recipientEmail!,
    );
    if (emailVerification === 'EMAIL_MISSING_OR_UNVERIFIED') {
      throw new ClassDomainError('EMAIL_VERIFICATION_REQUIRED');
    }
    if (emailVerification !== 'VERIFIED_MATCH') {
      throw new ClassDomainError('INVITATION_INVALID');
    }

    const claimed = await claimDirectInvitationAtomic(tx, invitation.id, actor.id, now);
    if (!claimed) {
      throw new ClassDomainError('INVITATION_INVALID');
    }

    const lockedClass = await lockClassForUpdate(tx, invitation.classId);
    if (!lockedClass || lockedClass.status !== 'ACTIVE') {
      throw new ClassDomainError('INVITATION_INVALID');
    }

    const fallbackName =
      actor.name?.trim() || actor.username?.trim() || invitation.recipientEmail!;

    const studentProfileId = await resolveOrLinkStudentProfileTx(tx, {
      ownerTutorId: invitation.ownerTutorId,
      studentUserId: actor.id,
      fallbackFullName: fallbackName,
      fallbackEmail: invitation.recipientEmail,
      targetProfileId: invitation.targetProfileId,
      strictInvalidOnAlreadyLinkedOtherUser: true,
      now,
    });

    await enrollProfileInLockedClassTx(tx, {
      actorUserId: actor.id,
      lockedClass,
      studentProfileId,
      allowIdempotentExisting: true,
      now,
    });

    await grantVerifiedInvitationRole(tx, actor.id, 'STUDENT');
    await ensureDefaultWorkspacePreference(tx, actor.id, 'STUDENT');

    await appendClassAuditEvent(tx, {
      actorUserId: actor.id,
      action: 'DIRECT_INVITE_REDEEMED',
      targetType: 'INVITATION',
      targetId: invitation.id,
      metadata: {
        classId: invitation.classId,
        studentProfileId,
      },
    });

    return {
      classId: invitation.classId,
      studentProfileId,
    };
  });

  return {
    classId: result.classId,
    studentProfileId: result.studentProfileId,
    grantedRole: 'student',
    redirectPath: `/${locale}/student/classes/${result.classId}`,
  };
}

export async function submitClassCodeJoinRequest(
  actor: UserDTO,
  rawInput: unknown,
): Promise<SubmittedJoinRequestDTO> {
  if (!canClass(actor, 'invitation:submit_code')) {
    throw new ClassDomainError('FORBIDDEN');
  }

  let parsed: { code: string; studentNote: string | null | undefined };
  try {
    parsed = parseClassInput(SubmitClassCodeJoinSchema, rawInput);
  } catch {
    throw new ClassDomainError('INVITATION_INVALID');
  }

  const now = new Date();
  const tokenHash = hashInvitationSecret(parsed.code);
  await enforceClassesRateLimit(
    [
      { key: `submit-code-user:${actor.id}`, limit: 10, windowMs: INVITE_REDEEM_WINDOW_MS },
      {
        key: `submit-code-ip:${getClientIpFromContext()}`,
        limit: 20,
        windowMs: INVITE_REDEEM_WINDOW_MS,
      },
      { key: `submit-code-hash:${tokenHash}`, limit: 25, windowMs: INVITE_REDEEM_WINDOW_MS },
    ],
    now,
  );

  const invitation = await findClassInvitationByTokenHash(prisma, tokenHash);
  if (
    !invitation ||
    invitation.mode !== 'CLASS_CODE' ||
    invitation.revokedAt ||
    invitation.expiresAt <= now ||
    invitation.usedCount >= invitation.maxUses ||
    invitation.class.status !== 'ACTIVE'
  ) {
    throw new ClassDomainError('INVITATION_INVALID');
  }

  if (invitation.ownerTutorId === actor.id) {
    throw new ClassDomainError('FORBIDDEN');
  }

  const createdOrExisting = await prisma.$transaction(async (tx) => {
    const existingProfile = await findStudentProfileByTutorAndUser(
      tx,
      invitation.ownerTutorId,
      actor.id,
    );
    if (existingProfile) {
      const existingEnrollment = await findEnrollmentByClassAndProfile(
        tx,
        invitation.classId,
        existingProfile.id,
      );
      if (existingEnrollment?.status === 'ACTIVE') {
        throw new ClassDomainError('ALREADY_ENROLLED');
      }
    }

    const existingPending = await findPendingJoinRequestForStudent(
      tx,
      invitation.classId,
      actor.id,
    );
    if (existingPending) {
      return existingPending;
    }

    const consumed = await consumeClassCodeSlotAtomic(
      tx,
      invitation.id,
      invitation.maxUses,
      now,
    );
    if (!consumed) {
      throw new ClassDomainError('INVITATION_INVALID');
    }

    return createClassJoinRequestRecord(tx, {
      classId: invitation.classId,
      ownerTutorId: invitation.ownerTutorId,
      invitationId: invitation.id,
      studentUserId: actor.id,
      studentNote: parsed.studentNote ?? null,
    });
  });

  return {
    requestId: createdOrExisting.id,
    status: 'PENDING',
    createdAt: createdOrExisting.createdAt.toISOString(),
  };
}

export async function listTutorClassJoinRequests(
  actor: UserDTO,
  rawClassId: unknown,
  status?: JoinRequestStatus,
): Promise<ClassJoinRequestTutorDTO[]> {
  const classId = parseClassInput(ResourceIdSchema, rawClassId);
  if (!actor.roles.includes('tutor')) {
    throw new ClassDomainError('FORBIDDEN');
  }

  const classHeader = await findClassHeaderById(prisma, classId);
  if (!classHeader || classHeader.ownerTutorId !== actor.id) {
    throw new ClassDomainError('CLASS_NOT_FOUND');
  }
  if (!canClass(actor, 'class:read:tutor', { ownerTutorId: classHeader.ownerTutorId })) {
    throw new ClassDomainError('FORBIDDEN');
  }

  const requests = await listJoinRequestsForClass(prisma, classId, actor.id, status);
  const dtos = await Promise.all(
    requests.map(async (req) => {
      const candidates =
        req.status === 'PENDING'
          ? await findCandidateManualProfilesForJoinRequest(
              prisma,
              actor.id,
              req.studentUser.email,
              req.studentUser.name ?? req.studentUser.username,
            )
          : [];
      return toClassJoinRequestTutorDTO(req, candidates);
    }),
  );

  return dtos;
}

export async function resolveTutorClassJoinRequest(
  actor: UserDTO,
  rawClassId: unknown,
  rawRequestId: unknown,
  rawInput: unknown,
): Promise<ClassJoinRequestResolutionDTO> {
  const classId = parseClassInput(ResourceIdSchema, rawClassId);
  const requestId = parseClassInput(ResourceIdSchema, rawRequestId);
  const input = parseClassInput(ResolveJoinRequestSchema, rawInput);
  if (!actor.roles.includes('tutor')) {
    throw new ClassDomainError('FORBIDDEN');
  }

  const now = new Date();
  return prisma.$transaction(async (tx) => {
    const lockedClass = await lockClassForUpdate(tx, classId);
    if (!lockedClass || lockedClass.owner_tutor_id !== actor.id) {
      throw new ClassDomainError('CLASS_NOT_FOUND');
    }
    if (lockedClass.status !== 'ACTIVE') {
      throw new ClassDomainError('CLASS_ARCHIVED');
    }
    if (
      !canClass(actor, 'join_request:resolve', {
        ownerTutorId: lockedClass.owner_tutor_id,
        classStatus: lockedClass.status,
      })
    ) {
      throw new ClassDomainError('FORBIDDEN');
    }

    const request = await findJoinRequestByIdInClass(tx, requestId, classId, actor.id);
    if (!request || request.status !== 'PENDING') {
      throw new ClassDomainError('JOIN_REQUEST_NOT_FOUND');
    }

    if (input.decision === 'REJECT') {
      const resolved = await markJoinRequestResolvedAtomic(
        tx,
        request.id,
        'REJECTED',
        null,
        actor.id,
        now,
      );
      if (!resolved) {
        throw new ClassDomainError('JOIN_REQUEST_NOT_FOUND');
      }
      await appendClassAuditEvent(tx, {
        actorUserId: actor.id,
        action: 'JOIN_REQUEST_REJECTED',
        targetType: 'JOIN_REQUEST',
        targetId: request.id,
        metadata: { classId },
      });

      return {
        requestId: request.id,
        status: 'REJECTED' as const,
        enrollmentId: null,
        studentProfileId: null,
      };
    }

    const fallbackName =
      request.studentUser.name?.trim() ||
      request.studentUser.username?.trim() ||
      request.studentUser.email ||
      'Student';

    const studentProfileId = await resolveOrLinkStudentProfileTx(tx, {
      ownerTutorId: actor.id,
      studentUserId: request.studentUserId,
      fallbackFullName: fallbackName,
      fallbackEmail: request.studentUser.email,
      targetProfileId: input.linkToProfileId,
      strictInvalidOnAlreadyLinkedOtherUser: false,
      now,
    });

    const enrollment = await enrollProfileInLockedClassTx(tx, {
      actorUserId: actor.id,
      lockedClass,
      studentProfileId,
      allowIdempotentExisting: false,
      now,
    });

    const resolved = await markJoinRequestResolvedAtomic(
      tx,
      request.id,
      'APPROVED',
      studentProfileId,
      actor.id,
      now,
    );
    if (!resolved) {
      throw new ClassDomainError('JOIN_REQUEST_NOT_FOUND');
    }

    await grantVerifiedInvitationRole(tx, request.studentUserId, 'STUDENT');
    await ensureDefaultWorkspacePreference(tx, request.studentUserId, 'STUDENT');

    await appendClassAuditEvent(tx, {
      actorUserId: actor.id,
      action: 'JOIN_REQUEST_APPROVED',
      targetType: 'JOIN_REQUEST',
      targetId: request.id,
      metadata: {
        classId,
        studentProfileId,
        enrollmentId: enrollment.id,
      },
    });

    return {
      requestId: request.id,
      status: 'APPROVED' as const,
      enrollmentId: enrollment.id,
      studentProfileId,
    };
  });
}

export async function listTutorClassDirectInvitations(
  actor: UserDTO,
  rawClassId: unknown,
  now: Date = new Date(),
): Promise<ActiveDirectInviteSummaryDTO[]> {
  const classId = parseClassInput(ResourceIdSchema, rawClassId);
  if (!actor.roles.includes('tutor')) {
    throw new ClassDomainError('FORBIDDEN');
  }

  const classHeader = await findClassHeaderById(prisma, classId);
  if (!classHeader || classHeader.ownerTutorId !== actor.id) {
    throw new ClassDomainError('CLASS_NOT_FOUND');
  }
  if (!canClass(actor, 'class:read:tutor', { ownerTutorId: classHeader.ownerTutorId })) {
    throw new ClassDomainError('FORBIDDEN');
  }

  const rows = await listActiveDirectInvitationsForClass(prisma, classId, actor.id, now);
  return rows
    .filter((row) => Boolean(row.recipientEmail))
    .map(toActiveDirectInviteSummaryDTO);
}

async function resolveDirectInvitationViewerState(
  recipientEmail: string | null,
): Promise<DirectInvitationViewerState> {
  let authStatus: Awaited<ReturnType<typeof getAuthStatus>>;
  try {
    authStatus = await getAuthStatus();
  } catch {
    return 'UNAUTHENTICATED';
  }

  if (authStatus.status !== 'authenticated') {
    return 'UNAUTHENTICATED';
  }

  const userId = authStatus.session.user.id;
  if (!recipientEmail) {
    const check = await verifyInvitationRecipientEmail(
      prisma,
      userId,
      '__nonexistent_probe__@invalid.local',
    );
    return check === 'EMAIL_MISSING_OR_UNVERIFIED' ? 'EMAIL_UNVERIFIED' : 'EMAIL_MISMATCH';
  }

  const verification = await verifyInvitationRecipientEmail(prisma, userId, recipientEmail);
  if (verification === 'EMAIL_MISSING_OR_UNVERIFIED') {
    return 'EMAIL_UNVERIFIED';
  }
  if (verification === 'VERIFIED_MATCH') {
    return 'READY_TO_REDEEM';
  }
  return 'EMAIL_MISMATCH';
}

function buildRedactedInvalidPreview(
  viewerState: DirectInvitationViewerState,
): DirectInvitationPreviewDTO {
  return {
    status: 'INVALID_OR_EXPIRED',
    viewerState,
    className: null,
    subjectCode: null,
    customSubjectLabel: null,
    gradeLevel: null,
    tutorName: null,
    recipientEmailHint: null,
    expiresAt: null,
  };
}

export async function previewDirectStudentInvitation(
  rawToken: unknown,
  now: Date = new Date(),
): Promise<DirectInvitationPreviewDTO> {
  const parsed = RedeemDirectInviteSchema.safeParse({
    token: typeof rawToken === 'string' ? rawToken : '',
  });
  if (!parsed.success) {
    const viewerState = await resolveDirectInvitationViewerState(null);
    return buildRedactedInvalidPreview(viewerState);
  }

  const tokenHash = hashInvitationSecret(parsed.data.token);
  const invitation = await findDirectInvitationPreviewByTokenHash(prisma, tokenHash);

  if (
    !invitation ||
    invitation.mode !== 'DIRECT_INVITE' ||
    !invitation.recipientEmail
  ) {
    const viewerState = await resolveDirectInvitationViewerState(null);
    return buildRedactedInvalidPreview(viewerState);
  }

  const viewerState = await resolveDirectInvitationViewerState(invitation.recipientEmail);

  let status: DirectInvitationPreviewStatus;
  if (invitation.redeemedAt || invitation.usedCount >= invitation.maxUses) {
    status = 'ALREADY_REDEEMED';
  } else if (invitation.class.status === 'ARCHIVED') {
    status = 'CLASS_ARCHIVED';
  } else if (invitation.revokedAt) {
    status = 'REVOKED';
  } else if (
    invitation.expiresAt <= now ||
    (invitation.targetProfile && invitation.targetProfile.status !== 'ACTIVE')
  ) {
    return buildRedactedInvalidPreview(viewerState);
  } else {
    status = 'VALID';
  }

  const tutorName =
    invitation.class.ownerTutor.name?.trim() ||
    invitation.class.ownerTutor.username?.trim() ||
    'Tutor';

  return {
    status,
    viewerState,
    className: invitation.class.name,
    subjectCode: invitation.class.subject,
    customSubjectLabel:
      invitation.class.subject === 'OTHER' ? invitation.class.customSubjectLabel : null,
    gradeLevel: invitation.class.gradeLevel,
    tutorName,
    recipientEmailHint: maskRecipientEmailHint(invitation.recipientEmail),
    expiresAt: invitation.expiresAt.toISOString(),
  };
}

export async function previewClassCodeInvitation(
  rawCode: unknown,
  now: Date = new Date(),
): Promise<ClassCodeInvitationPreviewDTO> {
  const normalized = normalizeClassJoinCode(rawCode);
  if (!normalized) {
    return {
      valid: false,
      className: null,
      subjectCode: null,
      customSubjectLabel: null,
      gradeLevel: null,
      classType: null,
      tutorName: null,
      isFull: false,
      expired: false,
      revoked: false,
    };
  }

  const tokenHash = hashInvitationSecret(normalized);
  const invitation = await findClassCodePreviewByTokenHash(prisma, tokenHash);
  if (!invitation || invitation.mode !== 'CLASS_CODE') {
    return {
      valid: false,
      className: null,
      subjectCode: null,
      customSubjectLabel: null,
      gradeLevel: null,
      classType: null,
      tutorName: null,
      isFull: false,
      expired: false,
      revoked: false,
    };
  }

  const revoked = Boolean(invitation.revokedAt) || invitation.class.status !== 'ACTIVE';
  const expired = invitation.expiresAt <= now;
  const activeCount = invitation.class._count.enrollments;
  const isFull =
    activeCount >= invitation.class.maxStudents ||
    invitation.usedCount >= invitation.maxUses;

  const tutorName =
    invitation.class.ownerTutor.name?.trim() ||
    invitation.class.ownerTutor.username?.trim() ||
    'Tutor';

  return {
    valid: !revoked && !expired && !isFull,
    className: invitation.class.name,
    subjectCode: invitation.class.subject,
    customSubjectLabel:
      invitation.class.subject === 'OTHER' ? invitation.class.customSubjectLabel : null,
    gradeLevel: invitation.class.gradeLevel,
    classType: invitation.class.classType,
    tutorName,
    isFull,
    expired,
    revoked,
  };
}

export async function joinClassByCode(
  actor: UserDTO,
  rawInput: unknown,
  locale: 'vi' | 'en' = 'vi',
): Promise<RedeemedInvitationResultDTO> {
  if (!canClass(actor, 'invitation:submit_code')) {
    throw new ClassDomainError('FORBIDDEN');
  }

  let parsed: {
    code: string;
    fullName: string | null | undefined;
    contactPhone: string | null | undefined;
    studentNote: string | null | undefined;
  };
  try {
    parsed = parseClassInput(SubmitClassCodeJoinSchema, rawInput);
  } catch (err) {
    if (err instanceof ClassDomainError) throw err;
    throw new ClassDomainError('INVITATION_INVALID');
  }

  const now = new Date();
  const tokenHash = hashInvitationSecret(parsed.code);
  await enforceClassesRateLimit(
    [
      { key: `join-code-user:${actor.id}`, limit: 10, windowMs: INVITE_REDEEM_WINDOW_MS },
      {
        key: `join-code-ip:${getClientIpFromContext()}`,
        limit: 20,
        windowMs: INVITE_REDEEM_WINDOW_MS,
      },
      { key: `join-code-hash:${tokenHash}`, limit: 25, windowMs: INVITE_REDEEM_WINDOW_MS },
    ],
    now,
  );

  const invitation = await findClassInvitationByTokenHash(prisma, tokenHash);
  if (
    !invitation ||
    invitation.mode !== 'CLASS_CODE' ||
    invitation.revokedAt ||
    invitation.expiresAt <= now ||
    invitation.usedCount >= invitation.maxUses ||
    invitation.class.status !== 'ACTIVE'
  ) {
    throw new ClassDomainError('INVITATION_INVALID');
  }

  if (invitation.ownerTutorId === actor.id) {
    throw new ClassDomainError('FORBIDDEN');
  }

  const result = await prisma.$transaction(async (tx) => {
    const lockedClass = await lockClassForUpdate(tx, invitation.classId);
    if (!lockedClass || lockedClass.status !== 'ACTIVE') {
      throw new ClassDomainError('INVITATION_INVALID');
    }

    const existingProfile = await findStudentProfileByTutorAndUser(
      tx,
      invitation.ownerTutorId,
      actor.id,
    );

    let studentProfileId: string;
    if (existingProfile) {
      if (existingProfile.status !== 'ACTIVE') {
        throw new ClassDomainError('STUDENT_PROFILE_ARCHIVED');
      }
      const existingEnrollment = await findEnrollmentByClassAndProfile(
        tx,
        invitation.classId,
        existingProfile.id,
      );
      if (existingEnrollment?.status === 'ACTIVE') {
        throw new ClassDomainError('ALREADY_ENROLLED');
      }
      if (parsed.fullName || parsed.contactPhone || parsed.studentNote) {
        await tx.studentProfile.update({
          where: { id: existingProfile.id },
          data: {
            ...(parsed.fullName ? { fullName: parsed.fullName } : {}),
            ...(parsed.contactPhone ? { contactPhone: parsed.contactPhone } : {}),
            ...(parsed.studentNote ? { learningGoals: parsed.studentNote } : {}),
          },
        });
      }
      studentProfileId = existingProfile.id;
    } else {
      const resolvedName =
        parsed.fullName?.trim() ||
        actor.name?.trim() ||
        actor.username?.trim() ||
        actor.email ||
        'Student';
      const createdProfile = await createStudentProfileRecord(tx, {
        ownerTutorId: invitation.ownerTutorId,
        userId: actor.id,
        fullName: resolvedName,
        displayName: null,
        contactEmail: actor.email ?? null,
        contactPhone: parsed.contactPhone ?? null,
        gradeLevel: null,
        proficiencyLevel: 'UNSPECIFIED',
        proficiencyTag: null,
        learningGoals: parsed.studentNote ?? null,
        tutorNotes: null,
        linkedAt: now,
      });
      studentProfileId = createdProfile.id;
    }

    await enrollProfileInLockedClassTx(tx, {
      actorUserId: actor.id,
      lockedClass,
      studentProfileId,
      allowIdempotentExisting: false,
      now,
    });

    const consumed = await consumeClassCodeSlotAtomic(
      tx,
      invitation.id,
      invitation.maxUses,
      now,
    );
    if (!consumed) {
      throw new ClassDomainError('INVITATION_INVALID');
    }

    await grantVerifiedInvitationRole(tx, actor.id, 'STUDENT');
    await ensureDefaultWorkspacePreference(tx, actor.id, 'STUDENT');

    await appendClassAuditEvent(tx, {
      actorUserId: actor.id,
      action: 'DIRECT_INVITE_REDEEMED',
      targetType: 'INVITATION',
      targetId: invitation.id,
      metadata: {
        classId: invitation.classId,
        studentProfileId,
        mode: 'CLASS_CODE',
      },
    });

    return {
      classId: invitation.classId,
      studentProfileId,
    };
  });

  return {
    classId: result.classId,
    studentProfileId: result.studentProfileId,
    grantedRole: 'student',
    redirectPath: `/${locale}/student/classes/${result.classId}`,
  };
}
