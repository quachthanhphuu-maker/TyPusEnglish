import 'server-only';

import type {
  FeePlanDTO,
  GetMonthlyTuitionSettlementPreviewInput,
  MonthlySettlementPreviewDTO,
  ParentChildTuitionBundleDTO,
  RevenuePeriodWindow,
  TuitionChargeDetailDTO,
  TuitionChargeStatus,
  TuitionChargeSummaryDTO,
  TutorBankAccountDTO,
  TutorFinanceAnalyticsBundleDTO,
} from './contracts/tuition-contract';
import {
  requireParentActor,
  requireTutorActor,
} from './services/actor-context';
import * as financeAnalyticsService from './services/finance-analytics-service';
import * as tuitionService from './services/tuition-service';

export async function listTutorFeePlansQuery(
  classId?: string,
): Promise<FeePlanDTO[]> {
  const actor = await requireTutorActor();
  return tuitionService.listTutorFeePlans(actor, classId);
}

export async function listTutorTuitionChargesQuery(
  filters: {
    classId?: string;
    enrollmentId?: string;
    billingMonth?: string;
    status?: TuitionChargeStatus | 'ALL';
  } = {},
): Promise<TuitionChargeSummaryDTO[]> {
  const actor = await requireTutorActor();
  return tuitionService.listTutorTuitionCharges(actor, filters);
}

export async function getTutorTuitionChargeDetailQuery(
  chargeId: string,
): Promise<TuitionChargeDetailDTO | null> {
  const actor = await requireTutorActor();
  return tuitionService.getTutorTuitionChargeDetail(actor, chargeId);
}

export async function listTutorBankAccountsQuery(): Promise<
  TutorBankAccountDTO[]
> {
  const actor = await requireTutorActor();
  return tuitionService.listTutorBankAccounts(actor);
}

export async function getTutorFinanceAnalyticsQuery(
  window: RevenuePeriodWindow = 'MONTH',
): Promise<TutorFinanceAnalyticsBundleDTO> {
  const actor = await requireTutorActor();
  return financeAnalyticsService.getTutorFinanceAnalytics(actor, window);
}

export async function getParentChildTuitionBundleQuery(
  parentLinkId?: string,
): Promise<ParentChildTuitionBundleDTO | null> {
  const actor = await requireParentActor();
  return tuitionService.getParentChildTuitionBundle(actor, parentLinkId);
}

export async function getMonthlyTuitionSettlementPreviewQuery(
  input: GetMonthlyTuitionSettlementPreviewInput,
): Promise<MonthlySettlementPreviewDTO> {
  const actor = await requireTutorActor();
  return tuitionService.getMonthlyTuitionSettlementPreview(actor, input);
}
