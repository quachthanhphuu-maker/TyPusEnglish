import 'server-only';

import type {
  FeedbackStatus,
  OpsObservatoryBundleDTO,
  RoleOnboardingGuideSectionDTO,
  SystemHealthProbeDTO,
  UserFeedbackReportDTO,
} from './contracts/ops-contract';
import {
  requireAuthenticatedActor,
  requireTutorActor,
} from './services/actor-context';
import {
  getOpsObservatoryBundle,
  getSystemHealthProbe,
  listRoleOnboardingGuides,
  listUserFeedbackReports,
} from './services/ops-service';

export async function getSystemHealthProbeQuery(): Promise<SystemHealthProbeDTO> {
  return getSystemHealthProbe();
}

export async function getOpsObservatoryBundleQuery(): Promise<OpsObservatoryBundleDTO> {
  const actor = await requireTutorActor();
  return getOpsObservatoryBundle(actor);
}

export async function listRoleOnboardingGuidesQuery(): Promise<
  RoleOnboardingGuideSectionDTO[]
> {
  return listRoleOnboardingGuides();
}

export async function listUserFeedbackReportsQuery(
  status?: FeedbackStatus | 'ALL',
): Promise<UserFeedbackReportDTO[]> {
  const actor = await requireAuthenticatedActor();
  return listUserFeedbackReports(actor, status);
}
