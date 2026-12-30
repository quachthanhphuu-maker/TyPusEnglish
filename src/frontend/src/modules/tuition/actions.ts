'use server';

import type {
  AdjustTuitionChargeInput,
  ConfirmParentPaymentInput,
  CreateManualChargeInput,
  CreateTuitionInquiryInput,
  FeePlanDTO,
  GenerateCompletedLessonChargesInput,
  GetMonthlyTuitionSettlementPreviewInput,
  MonthlySettlementPreviewDTO,
  RecordTutorPaymentInput,
  ResolveTuitionInquiryInput,
  ReverseTuitionPaymentInput,
  SubmitParentPaymentProofInput,
  TuitionActionResult,
  TuitionChargeDetailDTO,
  TuitionChargeSummaryDTO,
  TuitionInquiryDTO,
  TutorBankAccountDTO,
  UpsertFeePlanInput,
  UpsertTutorBankAccountInput,
} from './contracts/tuition-contract';
import { toTuitionActionFailure } from './lib/errors';
import {
  requireParentActor,
  requireTutorActor,
} from './services/actor-context';
import * as tuitionService from './services/tuition-service';

export async function upsertFeePlanAction(
  input: UpsertFeePlanInput,
): Promise<TuitionActionResult<FeePlanDTO>> {
  try {
    const actor = await requireTutorActor();
    const data = await tuitionService.upsertFeePlan(actor, input);
    return { success: true, data };
  } catch (error) {
    return toTuitionActionFailure(error);
  }
}

export async function createManualChargeAction(
  input: CreateManualChargeInput,
): Promise<TuitionActionResult<TuitionChargeDetailDTO>> {
  try {
    const actor = await requireTutorActor();
    const data = await tuitionService.createManualCharge(actor, input);
    return { success: true, data };
  } catch (error) {
    return toTuitionActionFailure(error);
  }
}

export async function generateCompletedLessonChargesAction(
  input: GenerateCompletedLessonChargesInput,
): Promise<
  TuitionActionResult<{
    createdCount: number;
    charges: TuitionChargeSummaryDTO[];
  }>
> {
  try {
    const actor = await requireTutorActor();
    const data = await tuitionService.generateCompletedLessonCharges(
      actor,
      input,
    );
    return { success: true, data };
  } catch (error) {
    return toTuitionActionFailure(error);
  }
}

export async function getMonthlyTuitionSettlementPreviewAction(
  input: GetMonthlyTuitionSettlementPreviewInput,
): Promise<TuitionActionResult<MonthlySettlementPreviewDTO>> {
  try {
    const actor = await requireTutorActor();
    const data = await tuitionService.getMonthlyTuitionSettlementPreview(
      actor,
      input,
    );
    return { success: true, data };
  } catch (error) {
    return toTuitionActionFailure(error);
  }
}

export async function adjustTuitionChargeAction(
  chargeId: string,
  input: AdjustTuitionChargeInput,
): Promise<TuitionActionResult<TuitionChargeDetailDTO>> {
  try {
    const actor = await requireTutorActor();
    const data = await tuitionService.adjustTuitionCharge(
      actor,
      chargeId,
      input,
    );
    return { success: true, data };
  } catch (error) {
    return toTuitionActionFailure(error);
  }
}

export async function recordTutorPaymentAction(
  chargeId: string,
  input: RecordTutorPaymentInput,
): Promise<TuitionActionResult<TuitionChargeDetailDTO>> {
  try {
    const actor = await requireTutorActor();
    const data = await tuitionService.recordTutorPayment(
      actor,
      chargeId,
      input,
    );
    return { success: true, data };
  } catch (error) {
    return toTuitionActionFailure(error);
  }
}

export async function reverseTuitionPaymentAction(
  paymentId: string,
  input: ReverseTuitionPaymentInput,
): Promise<TuitionActionResult<TuitionChargeDetailDTO>> {
  try {
    const actor = await requireTutorActor();
    const data = await tuitionService.reverseTuitionPayment(
      actor,
      paymentId,
      input,
    );
    return { success: true, data };
  } catch (error) {
    return toTuitionActionFailure(error);
  }
}

export async function submitParentPaymentProofAction(
  chargeId: string,
  input: SubmitParentPaymentProofInput,
): Promise<TuitionActionResult<TuitionChargeDetailDTO>> {
  try {
    const actor = await requireParentActor();
    const data = await tuitionService.submitParentPaymentProof(
      actor,
      chargeId,
      input,
    );
    return { success: true, data };
  } catch (error) {
    return toTuitionActionFailure(error);
  }
}

export async function confirmParentPaymentAction(
  paymentId: string,
  input: ConfirmParentPaymentInput,
): Promise<TuitionActionResult<TuitionChargeDetailDTO>> {
  try {
    const actor = await requireTutorActor();
    const data = await tuitionService.confirmParentPayment(
      actor,
      paymentId,
      input,
    );
    return { success: true, data };
  } catch (error) {
    return toTuitionActionFailure(error);
  }
}

export async function upsertTutorBankAccountAction(
  input: UpsertTutorBankAccountInput,
): Promise<TuitionActionResult<TutorBankAccountDTO>> {
  try {
    const actor = await requireTutorActor();
    const data = await tuitionService.upsertTutorBankAccount(actor, input);
    return { success: true, data };
  } catch (error) {
    return toTuitionActionFailure(error);
  }
}

export async function deleteTutorBankAccountAction(
  bankAccountId: string,
): Promise<TuitionActionResult<{ id: string }>> {
  try {
    const actor = await requireTutorActor();
    const data = await tuitionService.deleteTutorBankAccount(
      actor,
      bankAccountId,
    );
    return { success: true, data };
  } catch (error) {
    return toTuitionActionFailure(error);
  }
}

export async function createTuitionInquiryAction(
  input: CreateTuitionInquiryInput,
): Promise<TuitionActionResult<TuitionInquiryDTO>> {
  try {
    const actor = await requireParentActor();
    const data = await tuitionService.createTuitionInquiry(actor, input);
    return { success: true, data };
  } catch (error) {
    return toTuitionActionFailure(error);
  }
}

export async function resolveTuitionInquiryAction(
  inquiryId: string,
  input: ResolveTuitionInquiryInput,
): Promise<TuitionActionResult<TuitionInquiryDTO>> {
  try {
    const actor = await requireTutorActor();
    const data = await tuitionService.resolveTuitionInquiry(
      actor,
      inquiryId,
      input,
    );
    return { success: true, data };
  } catch (error) {
    return toTuitionActionFailure(error);
  }
}
