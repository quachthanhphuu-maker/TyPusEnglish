'use server';

import { revalidatePath } from 'next/cache';
import type {
  AppErrorLogDTO,
  DatabaseBackupRecordDTO,
  LogClientErrorInput,
  OpsActionResult,
  ResolveUserFeedbackInput,
  SubmitUserFeedbackInput,
  UserFeedbackReportDTO,
} from './contracts/ops-contract';
import { toOpsActionFailure } from './lib/errors';
import {
  getCurrentActor,
  requireAuthenticatedActor,
  requireTutorActor,
} from './services/actor-context';
import {
  recordAppErrorLog,
  recordDatabaseBackupSnapshot,
  resolveUserFeedbackReport,
  submitUserFeedbackReport,
  verifyDatabaseBackupIntegrity,
} from './services/ops-service';

function safeRevalidatePath(path: string): void {
  try {
    revalidatePath(path);
  } catch {
    // Allow server actions to execute cleanly inside unit tests outside Next request scope.
  }
}

export async function logClientErrorAction(
  input: LogClientErrorInput,
): Promise<OpsActionResult<AppErrorLogDTO>> {
  try {
    const actor = await getCurrentActor();
    const data = await recordAppErrorLog(
      { ...input, source: 'FRONTEND' },
      actor,
    );
    safeRevalidatePath('/tutor/operations');
    return { success: true, data };
  } catch (error) {
    return toOpsActionFailure(error);
  }
}

export async function triggerBackupSnapshotAction(
  backupLabel?: string,
): Promise<OpsActionResult<DatabaseBackupRecordDTO>> {
  try {
    const actor = await requireTutorActor();
    const data = await recordDatabaseBackupSnapshot(
      actor,
      backupLabel,
      'MANUAL_SNAPSHOT',
    );
    safeRevalidatePath('/tutor/operations');
    return { success: true, data };
  } catch (error) {
    return toOpsActionFailure(error);
  }
}

export async function verifyBackupSnapshotAction(
  backupId: string,
): Promise<OpsActionResult<DatabaseBackupRecordDTO>> {
  try {
    const actor = await requireTutorActor();
    const data = await verifyDatabaseBackupIntegrity(actor, backupId);
    safeRevalidatePath('/tutor/operations');
    return { success: true, data };
  } catch (error) {
    return toOpsActionFailure(error);
  }
}

export async function submitUserFeedbackAction(
  input: SubmitUserFeedbackInput,
): Promise<OpsActionResult<UserFeedbackReportDTO>> {
  try {
    const actor = await requireAuthenticatedActor();
    const data = await submitUserFeedbackReport(actor, input);
    safeRevalidatePath('/help');
    safeRevalidatePath('/tutor/operations');
    return { success: true, data };
  } catch (error) {
    return toOpsActionFailure(error);
  }
}

export async function resolveUserFeedbackAction(
  feedbackId: string,
  input: ResolveUserFeedbackInput,
): Promise<OpsActionResult<UserFeedbackReportDTO>> {
  try {
    const actor = await requireTutorActor();
    const data = await resolveUserFeedbackReport(actor, feedbackId, input);
    safeRevalidatePath('/tutor/operations');
    safeRevalidatePath('/help');
    return { success: true, data };
  } catch (error) {
    return toOpsActionFailure(error);
  }
}
