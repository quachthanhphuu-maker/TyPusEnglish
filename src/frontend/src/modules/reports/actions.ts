'use server';

import type {
  CreateLearningGoalInput,
  CreatePeriodicReportInput,
  GenerateZaloReportDraftInput,
  LearningGoalDTO,
  PublishPeriodicReportInput,
  ReportActionResult,
  ReportDetailDTO,
  UpdateLearningGoalInput,
  UpdatePeriodicReportDraftInput,
  ZaloReportCardDraftDTO,
} from './contracts/report-contract';
import { toReportActionFailure } from './lib/errors';
import {
  requireGoalActor,
  requireStudentActor,
  requireTutorActor,
} from './services/actor-context';
import * as analyticsService from './services/analytics-service';
import * as reportService from './services/report-service';

export async function createLearningGoalAction(
  input: CreateLearningGoalInput,
): Promise<ReportActionResult<LearningGoalDTO>> {
  try {
    const actor = await requireGoalActor();
    const data = await analyticsService.createLearningGoal(actor, input);
    return { success: true, data };
  } catch (error) {
    return toReportActionFailure(error);
  }
}

export async function updateLearningGoalAction(
  goalId: string,
  input: UpdateLearningGoalInput,
): Promise<ReportActionResult<LearningGoalDTO>> {
  try {
    const actor = await requireGoalActor();
    const data = await analyticsService.updateLearningGoal(actor, goalId, input);
    return { success: true, data };
  } catch (error) {
    return toReportActionFailure(error);
  }
}

export async function deleteLearningGoalAction(
  goalId: string,
): Promise<ReportActionResult<{ id: string }>> {
  try {
    const actor = await requireGoalActor();
    const data = await analyticsService.deleteLearningGoal(actor, goalId);
    return { success: true, data };
  } catch (error) {
    return toReportActionFailure(error);
  }
}

export async function createPeriodicReportAction(
  input: CreatePeriodicReportInput,
): Promise<ReportActionResult<ReportDetailDTO>> {
  try {
    const actor = await requireTutorActor();
    const data = await reportService.createPeriodicReport(actor, input);
    return { success: true, data };
  } catch (error) {
    return toReportActionFailure(error);
  }
}

export async function updatePeriodicReportDraftAction(
  reportId: string,
  input: UpdatePeriodicReportDraftInput,
): Promise<ReportActionResult<ReportDetailDTO>> {
  try {
    const actor = await requireTutorActor();
    const data = await reportService.updatePeriodicReportDraft(
      actor,
      reportId,
      input,
    );
    return { success: true, data };
  } catch (error) {
    return toReportActionFailure(error);
  }
}

export async function publishPeriodicReportAction(
  reportId: string,
  input: PublishPeriodicReportInput = {},
): Promise<ReportActionResult<ReportDetailDTO>> {
  try {
    const actor = await requireTutorActor();
    const data = await reportService.publishPeriodicReport(actor, reportId, input);
    return { success: true, data };
  } catch (error) {
    return toReportActionFailure(error);
  }
}

export async function archivePeriodicReportAction(
  reportId: string,
): Promise<ReportActionResult<{ id: string }>> {
  try {
    const actor = await requireTutorActor();
    const data = await reportService.archivePeriodicReport(actor, reportId);
    return { success: true, data };
  } catch (error) {
    return toReportActionFailure(error);
  }
}

export async function markStudentReportOpenedAction(
  reportVersionId: string,
): Promise<ReportActionResult<{ firstOpenedAt: string }>> {
  try {
    const actor = await requireStudentActor();
    const data = await reportService.markStudentReportOpened(
      actor,
      reportVersionId,
    );
    return { success: true, data };
  } catch (error) {
    return toReportActionFailure(error);
  }
}

export async function generateZaloReportDraftAction(
  input: GenerateZaloReportDraftInput,
): Promise<ReportActionResult<ZaloReportCardDraftDTO>> {
  try {
    const actor = await requireTutorActor();
    const data = await reportService.generateZaloReportDraft(actor, input);
    return { success: true, data };
  } catch (error) {
    return toReportActionFailure(error);
  }
}
