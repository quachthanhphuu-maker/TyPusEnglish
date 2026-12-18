import 'server-only';

import type { UserDTO } from '@/modules/accounts/contracts/auth-contract';
import type {
  ActiveParentLinkDTO,
  IssuedParentInvitationDTO,
  IssueParentInviteInput,
  ParentInvitationSummaryDTO,
  ParentLinkRequestDTO,
  ParentLinkRequestStatus,
  RedeemParentInviteInput,
  ResolveParentLinkRequestInput,
  SubmitParentLinkRequestInput,
} from '../contracts/parent-contract';
import { canParent } from '../lib/authorization';
import { ParentDomainError } from '../lib/errors';
import {
  buildParentInviteUrl,
  generateParentLinkCode,
  generateRawParentInviteToken,
  hashParentInviteToken,
  maskParentEmailHint,
  normalizeParentLinkCode,
  normalizeParentTokenOrCode,
} from '../lib/invitations';
import * as repo from '../repositories/parent-repository';
import {
  assertParentZod,
  IssueParentInviteSchema,
  RedeemParentInviteSchema,
  ResolveParentLinkRequestSchema,
  SubmitParentLinkRequestSchema,
} from '../validators/parent-validators';

function mapInvitationSummary(inv: {
  id: string;
  enrollmentId: string;
  classId: string;
  studentProfileId: string;
  mode: ParentInvitationSummaryDTO['mode'];
  recipientEmail: string | null;
  relationshipLabel: string | null;
  codeHint: string | null;
  expiresAt: Date;
  revokedAt: Date | null;
  redeemedAt: Date | null;
  createdAt: Date;
  class: { name: string };
  studentProfile: { fullName: string };
}): ParentInvitationSummaryDTO {
  return {
    id: inv.id,
    enrollmentId: inv.enrollmentId,
    classId: inv.classId,
    className: inv.class.name,
    studentProfileId: inv.studentProfileId,
    studentName: inv.studentProfile.fullName,
    mode: inv.mode,
    recipientEmailMasked: maskParentEmailHint(inv.recipientEmail),
    relationshipLabel: inv.relationshipLabel ?? null,
    codeHint: inv.codeHint ?? null,
    expiresAt: inv.expiresAt.toISOString(),
    revokedAt: inv.revokedAt ? inv.revokedAt.toISOString() : null,
    redeemedAt: inv.redeemedAt ? inv.redeemedAt.toISOString() : null,
    createdAt: inv.createdAt.toISOString(),
  };
}

export function mapActiveParentLink(link: {
  id: string;
  parentUserId: string;
  ownerTutorId: string;
  classId: string;
  enrollmentId: string;
  studentProfileId: string;
  relationshipLabel: string | null;
  status: ActiveParentLinkDTO['status'];
  linkedAt: Date;
  revokedAt: Date | null;
  parentUser: { name: string | null; email: string | null; username: string | null };
  ownerTutor: { name: string | null; username: string | null };
  class: { name: string; subject: ActiveParentLinkDTO['subjectCode'] };
  studentProfile: {
    fullName: string;
    gradeLevel: string | null;
    userId: string | null;
  };
}): ActiveParentLinkDTO {
  return {
    id: link.id,
    parentUserId: link.parentUserId,
    parentName:
      link.parentUser.name ??
      link.parentUser.username ??
      link.parentUser.email ??
      'Parent',
    parentEmail: link.parentUser.email ?? null,
    enrollmentId: link.enrollmentId,
    classId: link.classId,
    className: link.class.name,
    subjectCode: link.class.subject,
    tutorId: link.ownerTutorId,
    tutorName: link.ownerTutor.name ?? link.ownerTutor.username ?? 'Tutor',
    studentProfileId: link.studentProfileId,
    studentName: link.studentProfile.fullName,
    studentGradeLevel: link.studentProfile.gradeLevel ?? null,
    hasStudentAccount: Boolean(link.studentProfile.userId),
    relationshipLabel: link.relationshipLabel ?? null,
    status: link.status,
    linkedAt: link.linkedAt.toISOString(),
    revokedAt: link.revokedAt ? link.revokedAt.toISOString() : null,
  };
}

function mapLinkRequestDTO(req: {
  id: string;
  invitationId: string;
  enrollmentId: string;
  classId: string;
  studentProfileId: string;
  parentUserId: string;
  relationshipLabel: string | null;
  message: string | null;
  status: ParentLinkRequestDTO['status'];
  resolvedAt: Date | null;
  createdAt: Date;
  class: { name: string };
  studentProfile: { fullName: string };
  parentUser: { name: string | null; email: string | null; username: string | null };
}): ParentLinkRequestDTO {
  return {
    id: req.id,
    invitationId: req.invitationId,
    enrollmentId: req.enrollmentId,
    classId: req.classId,
    className: req.class.name,
    studentProfileId: req.studentProfileId,
    studentName: req.studentProfile.fullName,
    parentUserId: req.parentUserId,
    parentName:
      req.parentUser.name ??
      req.parentUser.username ??
      req.parentUser.email ??
      'Parent',
    parentEmail: req.parentUser.email ?? null,
    relationshipLabel: req.relationshipLabel ?? null,
    message: req.message ?? null,
    status: req.status,
    resolvedAt: req.resolvedAt ? req.resolvedAt.toISOString() : null,
    createdAt: req.createdAt.toISOString(),
  };
}

export async function issueParentInvitation(
  actor: UserDTO,
  rawInput: IssueParentInviteInput,
): Promise<IssuedParentInvitationDTO> {
  if (!canParent(actor, 'TUTOR_INVITE_ISSUE')) {
    throw new ParentDomainError('FORBIDDEN');
  }

  const input = assertParentZod(IssueParentInviteSchema, rawInput);
  const enrollment = await repo.findEnrollmentForTutorScope(input.enrollmentId);
  if (!enrollment) {
    throw new ParentDomainError('ENROLLMENT_NOT_FOUND');
  }
  if (enrollment.ownerTutorId !== actor.id) {
    throw new ParentDomainError('FORBIDDEN');
  }
  if (enrollment.class.status !== 'ACTIVE') {
    throw new ParentDomainError('CLASS_ARCHIVED');
  }
  if (enrollment.status !== 'ACTIVE') {
    throw new ParentDomainError('ENROLLMENT_INACTIVE');
  }

  const rawTokenOrCode =
    input.mode === 'DIRECT_INVITE'
      ? generateRawParentInviteToken()
      : generateParentLinkCode();
  const normalizedForHash =
    input.mode === 'DIRECT_INVITE'
      ? normalizeParentTokenOrCode(rawTokenOrCode)
      : normalizeParentLinkCode(rawTokenOrCode);
  const tokenHash = hashParentInviteToken(normalizedForHash);
  const codeHint =
    input.mode === 'LINK_CODE' ? `PAR-****-${rawTokenOrCode.slice(-4)}` : null;

  const expiresInDays = input.expiresInDays ?? 7;
  const expiresAt = new Date(Date.now() + expiresInDays * 86_400_000);
  const normalizedRecipientEmail =
    input.mode === 'DIRECT_INVITE' && input.recipientEmail
      ? input.recipientEmail.trim().toLowerCase()
      : null;

  const created = await repo.createParentInvitationRecord({
    ownerTutorId: actor.id,
    classId: enrollment.classId,
    enrollmentId: enrollment.id,
    studentProfileId: enrollment.studentProfileId,
    mode: input.mode,
    tokenHash,
    codeHint,
    recipientEmail: normalizedRecipientEmail,
    relationshipLabel: input.relationshipLabel ?? null,
    expiresAt,
    createdById: actor.id,
  });

  return {
    invitation: mapInvitationSummary(created),
    rawTokenOrCode,
    inviteUrl: buildParentInviteUrl(rawTokenOrCode),
  };
}

export async function listTutorParentInvitations(
  actor: UserDTO,
  classId?: string,
): Promise<ParentInvitationSummaryDTO[]> {
  if (!canParent(actor, 'TUTOR_INVITE_LIST')) {
    throw new ParentDomainError('FORBIDDEN');
  }
  const rows = await repo.findTutorParentInvitations(actor.id, classId);
  return rows.map(mapInvitationSummary);
}

export async function revokeParentInvitation(
  actor: UserDTO,
  invitationId: string,
): Promise<{ id: string }> {
  const existing = await repo.findParentInvitationById(invitationId);
  if (!existing) {
    throw new ParentDomainError('INVITATION_NOT_FOUND');
  }
  if (!canParent(actor, 'TUTOR_INVITE_REVOKE', { ownerTutorId: existing.ownerTutorId })) {
    throw new ParentDomainError('FORBIDDEN');
  }
  if (!existing.revokedAt) {
    await repo.revokeParentInvitationRecord(existing.id, actor.id);
  }
  return { id: existing.id };
}

export async function redeemParentInvitation(
  actor: UserDTO,
  rawInput: RedeemParentInviteInput,
): Promise<ActiveParentLinkDTO> {
  if (!canParent(actor, 'PARENT_INVITE_REDEEM')) {
    throw new ParentDomainError('FORBIDDEN');
  }
  const input = assertParentZod(RedeemParentInviteSchema, rawInput);
  const tokenHash = hashParentInviteToken(
    normalizeParentTokenOrCode(input.tokenOrCode),
  );
  const inv = await repo.findParentInvitationByTokenHash(tokenHash);
  if (!inv) {
    throw new ParentDomainError('INVITATION_NOT_FOUND');
  }
  if (inv.mode === 'LINK_CODE') {
    throw new ParentDomainError('FORBIDDEN', {
      tokenOrCode: 'LINK_CODE_REQUIRES_TUTOR_APPROVAL',
    });
  }

  const link = await repo.redeemParentInvitationTx({
    invitationId: inv.id,
    parentUserId: actor.id,
    relationshipLabel: input.relationshipLabel ?? null,
  });

  return mapActiveParentLink(link);
}

export async function submitParentLinkRequest(
  actor: UserDTO,
  rawInput: SubmitParentLinkRequestInput,
): Promise<ParentLinkRequestDTO> {
  if (!canParent(actor, 'PARENT_LINK_REQUEST_SUBMIT')) {
    throw new ParentDomainError('FORBIDDEN');
  }
  const input = assertParentZod(SubmitParentLinkRequestSchema, rawInput);
  const codeHash = hashParentInviteToken(normalizeParentLinkCode(input.linkCode));

  const inv = await repo.findParentInvitationByTokenHash(codeHash);
  if (!inv || inv.mode !== 'LINK_CODE') {
    throw new ParentDomainError('INVITATION_NOT_FOUND');
  }
  if (inv.revokedAt) {
    throw new ParentDomainError('INVITATION_REVOKED');
  }
  if (inv.redeemedAt) {
    throw new ParentDomainError('INVITATION_ALREADY_REDEEMED');
  }
  if (inv.expiresAt.getTime() <= Date.now()) {
    throw new ParentDomainError('INVITATION_EXPIRED');
  }
  if (inv.class.status !== 'ACTIVE') {
    throw new ParentDomainError('CLASS_ARCHIVED');
  }
  if (inv.enrollment.status !== 'ACTIVE') {
    throw new ParentDomainError('ENROLLMENT_INACTIVE');
  }

  const existingLink = await repo.findActiveParentLinkByPair(actor.id, inv.enrollmentId);
  if (existingLink && existingLink.status === 'ACTIVE') {
    throw new ParentDomainError('LINK_ALREADY_ACTIVE');
  }

  const existingReq = await repo.findParentLinkRequestByInvitationAndUser(
    inv.id,
    actor.id,
  );
  if (existingReq && existingReq.status === 'PENDING') {
    return mapLinkRequestDTO(existingReq);
  }

  const created = await repo.createOrUpdatePendingLinkRequest({
    invitationId: inv.id,
    ownerTutorId: inv.ownerTutorId,
    classId: inv.classId,
    enrollmentId: inv.enrollmentId,
    studentProfileId: inv.studentProfileId,
    parentUserId: actor.id,
    relationshipLabel: input.relationshipLabel ?? inv.relationshipLabel ?? null,
    message: input.message ?? null,
  });

  return mapLinkRequestDTO(created);
}

export async function listTutorParentLinkRequests(
  actor: UserDTO,
  status?: ParentLinkRequestStatus | 'ALL',
): Promise<ParentLinkRequestDTO[]> {
  if (!canParent(actor, 'TUTOR_LINK_REQUEST_LIST')) {
    throw new ParentDomainError('FORBIDDEN');
  }
  const rows = await repo.findTutorParentLinkRequests(actor.id, status);
  return rows.map(mapLinkRequestDTO);
}

export async function resolveParentLinkRequest(
  actor: UserDTO,
  requestId: string,
  rawInput: ResolveParentLinkRequestInput,
): Promise<ParentLinkRequestDTO> {
  const existing = await repo.findParentLinkRequestById(requestId);
  if (!existing) {
    throw new ParentDomainError('REQUEST_NOT_FOUND');
  }
  if (
    !canParent(actor, 'TUTOR_LINK_REQUEST_RESOLVE', {
      ownerTutorId: existing.ownerTutorId,
    })
  ) {
    throw new ParentDomainError('FORBIDDEN');
  }

  const input = assertParentZod(ResolveParentLinkRequestSchema, rawInput);
  const resolved = await repo.resolveParentLinkRequestTx({
    requestId: existing.id,
    actorUserId: actor.id,
    action: input.action,
    responseNote: input.responseNote ?? null,
  });

  return mapLinkRequestDTO(resolved);
}

export async function listTutorActiveParentLinks(
  actor: UserDTO,
  classId?: string,
): Promise<ActiveParentLinkDTO[]> {
  if (!canParent(actor, 'TUTOR_LINK_LIST')) {
    throw new ParentDomainError('FORBIDDEN');
  }
  const rows = await repo.findTutorActiveParentLinks(actor.id, classId);
  return rows.map(mapActiveParentLink);
}

export async function revokeParentLink(
  actor: UserDTO,
  parentLinkId: string,
): Promise<{ id: string }> {
  const existing = await repo.findParentLinkByIdFull(parentLinkId);
  if (!existing) {
    throw new ParentDomainError('LINK_NOT_FOUND');
  }
  if (!canParent(actor, 'TUTOR_LINK_REVOKE', { ownerTutorId: existing.ownerTutorId })) {
    throw new ParentDomainError('FORBIDDEN');
  }
  if (existing.status !== 'REVOKED') {
    await repo.revokeParentLinkRecord(existing.id, actor.id);
  }
  return { id: existing.id };
}
