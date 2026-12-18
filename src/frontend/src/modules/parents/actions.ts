'use server';

import type { LessonRescheduleRequestDTO } from '@/modules/lessons/contracts/lesson-contract';
import type {
  ActiveParentLinkDTO,
  CreateParentLeaveRequestInput,
  CreateParentPedagogicalNoteInput,
  IssuedParentInvitationDTO,
  IssueParentInviteInput,
  ParentActionResult,
  ParentLeaveRequestDTO,
  ParentLinkRequestDTO,
  ParentPedagogicalNoteDTO,
  RedeemParentInviteInput,
  ReplyParentPedagogicalNoteInput,
  ResolveParentLeaveRequestInput,
  ResolveParentLinkRequestInput,
  SubmitParentLinkRequestInput,
} from './contracts/parent-contract';
import { toParentActionFailure } from './lib/errors';
import {
  requireAuthenticatedActor,
  requireParentActor,
  requireTutorActor,
} from './services/actor-context';
import * as linkService from './services/link-service';
import * as portalService from './services/portal-service';

export async function issueParentInvitationAction(
  input: IssueParentInviteInput,
): Promise<ParentActionResult<IssuedParentInvitationDTO>> {
  try {
    const actor = await requireTutorActor();
    const data = await linkService.issueParentInvitation(actor, input);
    return { success: true, data };
  } catch (error) {
    return toParentActionFailure(error);
  }
}

export async function revokeParentInvitationAction(
  invitationId: string,
): Promise<ParentActionResult<{ id: string }>> {
  try {
    const actor = await requireTutorActor();
    const data = await linkService.revokeParentInvitation(actor, invitationId);
    return { success: true, data };
  } catch (error) {
    return toParentActionFailure(error);
  }
}

export async function redeemParentInvitationAction(
  input: RedeemParentInviteInput,
): Promise<ParentActionResult<ActiveParentLinkDTO>> {
  try {
    const actor = await requireAuthenticatedActor();
    const data = await linkService.redeemParentInvitation(actor, input);
    return { success: true, data };
  } catch (error) {
    return toParentActionFailure(error);
  }
}

export async function submitParentLinkRequestAction(
  input: SubmitParentLinkRequestInput,
): Promise<ParentActionResult<ParentLinkRequestDTO>> {
  try {
    const actor = await requireAuthenticatedActor();
    const data = await linkService.submitParentLinkRequest(actor, input);
    return { success: true, data };
  } catch (error) {
    return toParentActionFailure(error);
  }
}

export async function resolveParentLinkRequestAction(
  requestId: string,
  input: ResolveParentLinkRequestInput,
): Promise<ParentActionResult<ParentLinkRequestDTO>> {
  try {
    const actor = await requireTutorActor();
    const data = await linkService.resolveParentLinkRequest(
      actor,
      requestId,
      input,
    );
    return { success: true, data };
  } catch (error) {
    return toParentActionFailure(error);
  }
}

export async function revokeParentLinkAction(
  parentLinkId: string,
): Promise<ParentActionResult<{ id: string }>> {
  try {
    const actor = await requireTutorActor();
    const data = await linkService.revokeParentLink(actor, parentLinkId);
    return { success: true, data };
  } catch (error) {
    return toParentActionFailure(error);
  }
}

export async function createParentLeaveRequestAction(
  input: CreateParentLeaveRequestInput,
): Promise<ParentActionResult<ParentLeaveRequestDTO>> {
  try {
    const actor = await requireParentActor();
    const data = await portalService.createParentLeaveRequest(actor, input);
    return { success: true, data };
  } catch (error) {
    return toParentActionFailure(error);
  }
}

export async function resolveParentLeaveRequestAction(
  leaveRequestId: string,
  input: ResolveParentLeaveRequestInput,
): Promise<ParentActionResult<ParentLeaveRequestDTO>> {
  try {
    const actor = await requireTutorActor();
    const data = await portalService.resolveParentLeaveRequest(
      actor,
      leaveRequestId,
      input,
    );
    return { success: true, data };
  } catch (error) {
    return toParentActionFailure(error);
  }
}

export async function createParentRescheduleRequestAction(
  parentLinkId: string,
  lessonId: string,
  proposedStartAt: string,
  proposedEndAt: string,
  reason: string,
): Promise<ParentActionResult<LessonRescheduleRequestDTO>> {
  try {
    const actor = await requireParentActor();
    const data = await portalService.createParentRescheduleRequest(
      actor,
      parentLinkId,
      lessonId,
      proposedStartAt,
      proposedEndAt,
      reason,
    );
    return { success: true, data };
  } catch (error) {
    return toParentActionFailure(error);
  }
}

export async function createParentPedagogicalNoteAction(
  input: CreateParentPedagogicalNoteInput,
): Promise<ParentActionResult<ParentPedagogicalNoteDTO>> {
  try {
    const actor = await requireAuthenticatedActor();
    const data = await portalService.createParentPedagogicalNote(actor, input);
    return { success: true, data };
  } catch (error) {
    return toParentActionFailure(error);
  }
}

export async function replyParentPedagogicalNoteAction(
  noteId: string,
  input: ReplyParentPedagogicalNoteInput,
): Promise<ParentActionResult<ParentPedagogicalNoteDTO>> {
  try {
    const actor = await requireTutorActor();
    const data = await portalService.replyParentPedagogicalNote(
      actor,
      noteId,
      input,
    );
    return { success: true, data };
  } catch (error) {
    return toParentActionFailure(error);
  }
}

export async function acknowledgeParentReportAction(
  parentLinkId: string,
  reportVersionId: string,
  comment?: string | null,
): Promise<ParentActionResult<{ acknowledgedAt: string }>> {
  try {
    const actor = await requireParentActor();
    const data = await portalService.acknowledgeParentReport(
      actor,
      parentLinkId,
      reportVersionId,
      comment,
    );
    return { success: true, data };
  } catch (error) {
    return toParentActionFailure(error);
  }
}
