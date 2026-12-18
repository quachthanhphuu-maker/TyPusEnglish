import 'server-only';

import type {
  ActiveParentLinkDTO,
  ParentChildOverviewBundleDTO,
  ParentInvitationSummaryDTO,
  ParentLeaveRequestDTO,
  ParentLeaveRequestStatus,
  ParentLinkRequestDTO,
  ParentLinkRequestStatus,
  ParentLinkedChildSummaryDTO,
  ParentPedagogicalNoteDTO,
  ParentReportDetailViewDTO,
} from './contracts/parent-contract';
import {
  requireParentActor,
  requireTutorActor,
} from './services/actor-context';
import * as linkService from './services/link-service';
import * as portalService from './services/portal-service';

export async function listTutorParentInvitationsQuery(
  classId?: string,
): Promise<ParentInvitationSummaryDTO[]> {
  const actor = await requireTutorActor();
  return linkService.listTutorParentInvitations(actor, classId);
}

export async function listTutorParentLinkRequestsQuery(
  status?: ParentLinkRequestStatus | 'ALL',
): Promise<ParentLinkRequestDTO[]> {
  const actor = await requireTutorActor();
  return linkService.listTutorParentLinkRequests(actor, status);
}

export async function listTutorActiveParentLinksQuery(
  classId?: string,
): Promise<ActiveParentLinkDTO[]> {
  const actor = await requireTutorActor();
  return linkService.listTutorActiveParentLinks(actor, classId);
}

export async function listTutorParentLeaveRequestsQuery(
  status?: ParentLeaveRequestStatus | 'ALL',
): Promise<ParentLeaveRequestDTO[]> {
  const actor = await requireTutorActor();
  return portalService.listTutorParentLeaveRequests(actor, status);
}

export async function listTutorParentPedagogicalNotesQuery(
  classId?: string,
): Promise<ParentPedagogicalNoteDTO[]> {
  const actor = await requireTutorActor();
  return portalService.listTutorParentPedagogicalNotes(actor, classId);
}

export async function listParentLinkedChildrenQuery(): Promise<
  ParentLinkedChildSummaryDTO[]
> {
  const actor = await requireParentActor();
  return portalService.listParentLinkedChildren(actor);
}

export async function getParentChildOverviewBundleQuery(
  parentLinkId?: string,
): Promise<ParentChildOverviewBundleDTO | null> {
  const actor = await requireParentActor();
  return portalService.getParentChildOverviewBundle(actor, parentLinkId);
}

export async function getParentReportDetailQuery(
  parentLinkId: string,
  reportId: string,
): Promise<ParentReportDetailViewDTO | null> {
  const actor = await requireParentActor();
  return portalService.getParentReportDetail(actor, parentLinkId, reportId);
}
