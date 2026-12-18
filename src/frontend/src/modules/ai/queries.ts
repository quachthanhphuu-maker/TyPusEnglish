import 'server-only';

import type {
  AiDraftKind,
  AiDraftRecordDTO,
  AiReviewStatus,
  ClassAiPolicyDTO,
  StudentAiWorkspaceBundleDTO,
  TutorEntitlementDTO,
} from './contracts/ai-contract';
import {
  requireStudentActor,
  requireTutorActor,
} from './services/actor-context';
import {
  getTutorAiDraftDetail,
  getTutorEntitlement,
  listTutorAiDrafts,
} from './services/ai-authoring-service';
import {
  getStudentAiWorkspaceBundle,
  listTutorClassAiPolicies,
} from './services/student-tutor-service';

export async function getTutorEntitlementQuery(): Promise<TutorEntitlementDTO> {
  const actor = await requireTutorActor();
  return getTutorEntitlement(actor);
}

export async function listTutorAiDraftsQuery(
  filters: {
    kind?: AiDraftKind | 'ALL';
    reviewStatus?: AiReviewStatus | 'ALL';
  } = {},
): Promise<AiDraftRecordDTO[]> {
  const actor = await requireTutorActor();
  return listTutorAiDrafts(actor, filters);
}

export async function getTutorAiDraftDetailQuery(
  draftId: string,
): Promise<AiDraftRecordDTO | null> {
  const actor = await requireTutorActor();
  return getTutorAiDraftDetail(actor, draftId);
}

export async function listTutorClassAiPoliciesQuery(): Promise<
  ClassAiPolicyDTO[]
> {
  const actor = await requireTutorActor();
  return listTutorClassAiPolicies(actor);
}

export async function getStudentAiWorkspaceBundleQuery(): Promise<StudentAiWorkspaceBundleDTO> {
  const actor = await requireStudentActor();
  return getStudentAiWorkspaceBundle(actor);
}
