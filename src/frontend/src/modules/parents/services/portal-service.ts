import 'server-only';

import type { UserDTO } from '@/modules/accounts/contracts/auth-contract';
import { listStudentAssignmentsForEnrollmentBridge } from '@/modules/assessments/public-api';
import {
  createParentRescheduleRequestBridge,
  listParentLessonsForEnrollmentBridge,
} from '@/modules/lessons/public-api';
import type { LessonRescheduleRequestDTO } from '@/modules/lessons/contracts/lesson-contract';
import { listSharedMaterialsForEnrollmentBridge } from '@/modules/materials/public-api';
import {
  acknowledgeParentReportRecipientBridge,
  getChildReportAnalyticsForParentBridge,
  getPublishedReportVersionForParentBridge,
} from '@/modules/reports/public-api';
import type {
  CreateParentLeaveRequestInput,
  CreateParentPedagogicalNoteInput,
  ParentChildOverviewBundleDTO,
  ParentLeaveRequestDTO,
  ParentLeaveRequestStatus,
  ParentLinkedChildSummaryDTO,
  ParentPedagogicalNoteDTO,
  ParentReportDetailViewDTO,
  ReplyParentPedagogicalNoteInput,
  ResolveParentLeaveRequestInput,
} from '../contracts/parent-contract';
import { canParent } from '../lib/authorization';
import { ParentDomainError } from '../lib/errors';
import * as repo from '../repositories/parent-repository';
import {
  assertParentZod,
  CreateParentLeaveRequestSchema,
  CreateParentPedagogicalNoteSchema,
  ReplyParentPedagogicalNoteSchema,
  ResolveParentLeaveRequestSchema,
} from '../validators/parent-validators';

function mapLeaveRequestDTO(row: {
  id: string;
  parentLinkId: string;
  enrollmentId: string;
  lessonId: string;
  classId: string;
  reason: string;
  requestMakeup: boolean;
  preferredMakeupTimeNote: string | null;
  status: ParentLeaveRequestDTO['status'];
  tutorResponseNote: string | null;
  resolvedAt: Date | null;
  createdAt: Date;
  lesson: { title: string; scheduledStartAt: Date };
  class: { name: string };
  parentUser: { name: string | null; username: string | null };
  enrollment: { studentProfile: { fullName: string } };
}): ParentLeaveRequestDTO {
  return {
    id: row.id,
    parentLinkId: row.parentLinkId,
    enrollmentId: row.enrollmentId,
    lessonId: row.lessonId,
    lessonTitle: row.lesson.title,
    lessonStartAt: row.lesson.scheduledStartAt.toISOString(),
    classId: row.classId,
    className: row.class.name,
    studentName: row.enrollment.studentProfile.fullName,
    parentName: row.parentUser.name ?? row.parentUser.username ?? 'Parent',
    reason: row.reason,
    requestMakeup: row.requestMakeup,
    preferredMakeupTimeNote: row.preferredMakeupTimeNote ?? null,
    status: row.status,
    tutorResponseNote: row.tutorResponseNote ?? null,
    resolvedAt: row.resolvedAt ? row.resolvedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

function mapPedagogicalNoteDTO(row: {
  id: string;
  parentLinkId: string;
  enrollmentId: string;
  classId: string;
  authorUserId: string;
  authorRole: string;
  category: ParentPedagogicalNoteDTO['category'];
  goalId: string | null;
  lessonId: string | null;
  content: string;
  tutorReply: string | null;
  repliedAt: Date | null;
  createdAt: Date;
  class: { name: string };
  authorUser: { name: string | null; username: string | null };
  enrollment: { studentProfile: { fullName: string } };
}): ParentPedagogicalNoteDTO {
  return {
    id: row.id,
    parentLinkId: row.parentLinkId,
    enrollmentId: row.enrollmentId,
    classId: row.classId,
    className: row.class.name,
    studentName: row.enrollment.studentProfile.fullName,
    authorUserId: row.authorUserId,
    authorName: row.authorUser.name ?? row.authorUser.username ?? 'User',
    authorRole: row.authorRole === 'TUTOR' ? 'TUTOR' : 'PARENT',
    category: row.category,
    goalId: row.goalId ?? null,
    lessonId: row.lessonId ?? null,
    content: row.content,
    tutorReply: row.tutorReply ?? null,
    repliedAt: row.repliedAt ? row.repliedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

async function requireActiveParentLinkForActor(
  actor: UserDTO,
  parentLinkId: string,
  action:
    | 'PARENT_PORTAL_READ'
    | 'PARENT_LEAVE_REQUEST_CREATE'
    | 'PARENT_RESCHEDULE_REQUEST_CREATE'
    | 'PARENT_REPORT_READ'
    | 'PARENT_REPORT_ACKNOWLEDGE'
    | 'PARENT_NOTE_CREATE',
) {
  const link = await repo.findParentLinkByIdFull(parentLinkId);
  if (!link) {
    throw new ParentDomainError('FORBIDDEN');
  }
  if (
    !canParent(actor, action, {
      ownerTutorId: link.ownerTutorId,
      parentUserId: link.parentUserId,
      linkStatus: link.status,
      enrollmentStatus: link.enrollment.status,
      classStatus: link.class.status,
    })
  ) {
    throw new ParentDomainError('FORBIDDEN');
  }
  return link;
}

async function buildLinkedChildSummary(
  link: Awaited<ReturnType<typeof repo.findParentActiveLinksFull>>[number],
  parentUserId: string,
): Promise<ParentLinkedChildSummaryDTO> {
  const [lessons, analytics] = await Promise.all([
    listParentLessonsForEnrollmentBridge(link.enrollmentId),
    getChildReportAnalyticsForParentBridge({
      enrollmentId: link.enrollmentId,
      ownerTutorId: link.ownerTutorId,
      studentProfileId: link.studentProfileId,
      studentUserId: link.studentProfile.userId ?? null,
      parentUserId,
    }),
  ]);

  const nowMs = Date.now();
  const upcomingLessonsCount = lessons.filter(
    (l) =>
      (l.status === 'SCHEDULED' || l.status === 'POSTPONED') &&
      new Date(l.scheduledStartAt).getTime() >= nowMs,
  ).length;
  const unreadReportsCount = analytics.publishedReports.filter(
    (r) => !r.acknowledgedAt,
  ).length;

  return {
    parentLinkId: link.id,
    enrollmentId: link.enrollmentId,
    studentProfileId: link.studentProfileId,
    studentName: link.studentProfile.fullName,
    gradeLevel: link.studentProfile.gradeLevel ?? null,
    hasStudentAccount: Boolean(link.studentProfile.userId),
    classId: link.classId,
    className: link.class.name,
    subjectCode: link.class.subject,
    tutorId: link.ownerTutorId,
    tutorName: link.ownerTutor.name ?? link.ownerTutor.username ?? 'Tutor',
    tutorHeadline: link.ownerTutor.tutorProfile?.headline ?? null,
    relationshipLabel: link.relationshipLabel ?? null,
    attendanceRatePercent: analytics.attendanceRatePercent,
    homeworkCompletionRatePercent: analytics.homeworkCompletionRatePercent,
    averagePublishedScorePercent: analytics.averagePublishedScorePercent,
    upcomingLessonsCount,
    unreadReportsCount,
  };
}

export async function listParentLinkedChildren(
  actor: UserDTO,
): Promise<ParentLinkedChildSummaryDTO[]> {
  if (!canParent(actor, 'PARENT_PORTAL_READ')) {
    throw new ParentDomainError('FORBIDDEN');
  }

  const activeLinks = await repo.findParentActiveLinksFull(actor.id);
  return Promise.all(
    activeLinks.map((link) => buildLinkedChildSummary(link, actor.id)),
  );
}

export async function getParentChildOverviewBundle(
  actor: UserDTO,
  parentLinkId?: string,
): Promise<ParentChildOverviewBundleDTO | null> {
  if (!canParent(actor, 'PARENT_PORTAL_READ')) {
    throw new ParentDomainError('FORBIDDEN');
  }

  const activeLinks = await repo.findParentActiveLinksFull(actor.id);
  if (parentLinkId) {
    const matched = activeLinks.find((l) => l.id === parentLinkId);
    if (!matched) {
      throw new ParentDomainError('FORBIDDEN');
    }
  }

  if (activeLinks.length === 0) {
    return null;
  }

  const selectedLink = parentLinkId
    ? activeLinks.find((l) => l.id === parentLinkId)!
    : activeLinks[0]!;

  const allLinkedChildren = await Promise.all(
    activeLinks.map((link) => buildLinkedChildSummary(link, actor.id)),
  );
  const selectedChild =
    allLinkedChildren.find((c) => c.parentLinkId === selectedLink.id) ??
    allLinkedChildren[0]!;

  const [
    coParentsCount,
    lessons,
    assignments,
    reportAnalytics,
    sharedMaterials,
    leaveRequests,
    rescheduleRequests,
    pedagogicalNotes,
  ] = await Promise.all([
    repo.countActiveCoParentsForEnrollment(selectedLink.enrollmentId, actor.id),
    listParentLessonsForEnrollmentBridge(selectedLink.enrollmentId),
    listStudentAssignmentsForEnrollmentBridge(selectedLink.enrollmentId),
    getChildReportAnalyticsForParentBridge({
      enrollmentId: selectedLink.enrollmentId,
      ownerTutorId: selectedLink.ownerTutorId,
      studentProfileId: selectedLink.studentProfileId,
      studentUserId: selectedLink.studentProfile.userId ?? null,
      parentUserId: actor.id,
    }),
    listSharedMaterialsForEnrollmentBridge(
      selectedLink.enrollmentId,
      selectedLink.studentProfileId,
      selectedLink.classId,
    ),
    repo.findParentLeaveRequestsForLink(selectedLink.id),
    repo.findRescheduleRequestsForParent(
      actor.id,
      selectedLink.classId,
      selectedLink.studentProfileId,
    ),
    repo.findPedagogicalNotesForLink(selectedLink.id),
  ]);

  const mappedReschedules: LessonRescheduleRequestDTO[] = rescheduleRequests.map(
    (r) => ({
      id: r.id,
      lessonId: r.lessonId,
      lessonTitle: r.lesson.title,
      classId: r.classId,
      className: r.class.name,
      requestedByUserId: r.requestedByUserId,
      requestedByName: r.requestedBy?.name ?? r.requestedBy?.username ?? 'User',
      studentProfileId: r.studentProfileId ?? null,
      currentStartAt: r.lesson.scheduledStartAt.toISOString(),
      currentEndAt: r.lesson.scheduledEndAt.toISOString(),
      proposedStartAt: r.proposedStartAt.toISOString(),
      proposedEndAt: r.proposedEndAt.toISOString(),
      reason: r.reason,
      status: r.status,
      tutorResponseNote: r.tutorResponseNote ?? null,
      resolvedAt: r.resolvedAt ? r.resolvedAt.toISOString() : null,
      createdAt: r.createdAt.toISOString(),
    }),
  );

  return {
    selectedChild,
    allLinkedChildren,
    coParentsCount,
    lessons,
    assignments,
    gradeHistory: reportAnalytics.gradeHistory,
    skillBreakdown: reportAnalytics.skillBreakdown,
    streak: reportAnalytics.streak,
    goals: reportAnalytics.goals,
    sharedMaterials,
    publishedReports: reportAnalytics.publishedReports,
    leaveRequests: leaveRequests.map(mapLeaveRequestDTO),
    rescheduleRequests: mappedReschedules,
    pedagogicalNotes: pedagogicalNotes.map(mapPedagogicalNoteDTO),
  };
}

export async function getParentReportDetail(
  actor: UserDTO,
  parentLinkId: string,
  reportId: string,
): Promise<ParentReportDetailViewDTO | null> {
  const link = await requireActiveParentLinkForActor(
    actor,
    parentLinkId,
    'PARENT_REPORT_READ',
  );

  return getPublishedReportVersionForParentBridge({
    reportId,
    enrollmentId: link.enrollmentId,
    parentUserId: actor.id,
  });
}

export async function acknowledgeParentReport(
  actor: UserDTO,
  parentLinkId: string,
  reportVersionId: string,
  comment?: string | null,
): Promise<{ acknowledgedAt: string }> {
  const link = await requireActiveParentLinkForActor(
    actor,
    parentLinkId,
    'PARENT_REPORT_ACKNOWLEDGE',
  );

  try {
    return await acknowledgeParentReportRecipientBridge({
      reportVersionId,
      enrollmentId: link.enrollmentId,
      parentUserId: actor.id,
      comment,
    });
  } catch {
    throw new ParentDomainError('REPORT_NOT_FOUND');
  }
}

export async function createParentLeaveRequest(
  actor: UserDTO,
  rawInput: CreateParentLeaveRequestInput,
): Promise<ParentLeaveRequestDTO> {
  const input = assertParentZod(CreateParentLeaveRequestSchema, rawInput);
  const link = await requireActiveParentLinkForActor(
    actor,
    input.parentLinkId,
    'PARENT_LEAVE_REQUEST_CREATE',
  );

  const lesson = await repo.findLessonForLeaveScope(input.lessonId, link.classId);
  if (!lesson || lesson.classId !== link.classId) {
    throw new ParentDomainError('LESSON_NOT_FOUND');
  }

  const created = await repo.createParentLeaveRequestRecord({
    parentLinkId: link.id,
    parentUserId: actor.id,
    ownerTutorId: link.ownerTutorId,
    classId: link.classId,
    enrollmentId: link.enrollmentId,
    lessonId: lesson.id,
    reason: input.reason,
    requestMakeup: input.requestMakeup ?? false,
    preferredMakeupTimeNote: input.preferredMakeupTimeNote ?? null,
  });

  return mapLeaveRequestDTO(created);
}

export async function listTutorParentLeaveRequests(
  actor: UserDTO,
  status?: ParentLeaveRequestStatus | 'ALL',
): Promise<ParentLeaveRequestDTO[]> {
  if (!canParent(actor, 'TUTOR_LEAVE_REQUEST_LIST')) {
    throw new ParentDomainError('FORBIDDEN');
  }
  const rows = await repo.findTutorParentLeaveRequests(actor.id, status);
  return rows.map(mapLeaveRequestDTO);
}

export async function resolveParentLeaveRequest(
  actor: UserDTO,
  leaveRequestId: string,
  rawInput: ResolveParentLeaveRequestInput,
): Promise<ParentLeaveRequestDTO> {
  if (!actor || !actor.roles.includes('tutor')) {
    throw new ParentDomainError('FORBIDDEN');
  }
  const input = assertParentZod(ResolveParentLeaveRequestSchema, rawInput);
  const resolved = await repo.resolveParentLeaveRequestTx({
    leaveRequestId,
    actorUserId: actor.id,
    action: input.action,
    tutorResponseNote: input.tutorResponseNote ?? null,
  });
  return mapLeaveRequestDTO(resolved);
}

export async function createParentRescheduleRequest(
  actor: UserDTO,
  parentLinkId: string,
  lessonId: string,
  proposedStartAt: string,
  proposedEndAt: string,
  reason: string,
): Promise<LessonRescheduleRequestDTO> {
  const link = await requireActiveParentLinkForActor(
    actor,
    parentLinkId,
    'PARENT_RESCHEDULE_REQUEST_CREATE',
  );

  try {
    return await createParentRescheduleRequestBridge({
      parentUserId: actor.id,
      enrollmentId: link.enrollmentId,
      studentProfileId: link.studentProfileId,
      classId: link.classId,
      lessonId,
      proposedStartAt,
      proposedEndAt,
      reason,
    });
  } catch (err: any) {
    if (err?.code === 'LESSON_NOT_FOUND') {
      throw new ParentDomainError('LESSON_NOT_FOUND');
    }
    if (err?.code === 'VALIDATION_ERROR') {
      throw new ParentDomainError('VALIDATION_ERROR', err.fieldErrors);
    }
    throw new ParentDomainError('VALIDATION_ERROR', {
      lessonId: err?.code ?? 'RESCHEDULE_FAILED',
    });
  }
}

export async function listTutorParentPedagogicalNotes(
  actor: UserDTO,
  classId?: string,
): Promise<ParentPedagogicalNoteDTO[]> {
  if (!canParent(actor, 'TUTOR_NOTE_LIST')) {
    throw new ParentDomainError('FORBIDDEN');
  }
  const rows = await repo.findTutorPedagogicalNotes(actor.id, classId);
  return rows.map(mapPedagogicalNoteDTO);
}

export async function createParentPedagogicalNote(
  actor: UserDTO,
  rawInput: CreateParentPedagogicalNoteInput,
): Promise<ParentPedagogicalNoteDTO> {
  const input = assertParentZod(CreateParentPedagogicalNoteSchema, rawInput);
  const link = await requireActiveParentLinkForActor(
    actor,
    input.parentLinkId,
    'PARENT_NOTE_CREATE',
  );

  const authorRole: 'TUTOR' | 'PARENT' =
    actor.roles.includes('tutor') && link.ownerTutorId === actor.id
      ? 'TUTOR'
      : 'PARENT';

  const created = await repo.createPedagogicalNoteRecord({
    parentLinkId: link.id,
    enrollmentId: link.enrollmentId,
    classId: link.classId,
    ownerTutorId: link.ownerTutorId,
    authorUserId: actor.id,
    authorRole,
    category: input.category,
    goalId: input.goalId ?? null,
    lessonId: input.lessonId ?? null,
    content: input.content,
  });

  return mapPedagogicalNoteDTO(created);
}

export async function replyParentPedagogicalNote(
  actor: UserDTO,
  noteId: string,
  rawInput: ReplyParentPedagogicalNoteInput,
): Promise<ParentPedagogicalNoteDTO> {
  const existing = await repo.findPedagogicalNoteById(noteId);
  if (!existing) {
    throw new ParentDomainError('REQUEST_NOT_FOUND');
  }
  if (!canParent(actor, 'TUTOR_NOTE_REPLY', { ownerTutorId: existing.ownerTutorId })) {
    throw new ParentDomainError('FORBIDDEN');
  }

  const input = assertParentZod(ReplyParentPedagogicalNoteSchema, rawInput);
  const updated = await repo.replyPedagogicalNoteRecord(
    existing.id,
    actor.id,
    input.tutorReply,
  );
  return mapPedagogicalNoteDTO(updated);
}
