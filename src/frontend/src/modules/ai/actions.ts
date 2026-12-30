'use server';

import { revalidatePath } from 'next/cache';
import type {
  AiActionResult,
  AiDraftRecordDTO,
  AskStudentAiTutorInput,
  ClassAiPolicyDTO,
  CommitReviewedAiDraftInput,
  GenerateAiExamDraftInput,
  GenerateAiProgressInsightInput,
  GenerateAiTeachingToolDraftInput,
  GenerateAiWritingEvaluationInput,
  StudentAiTutorTurnDTO,
  TutorEntitlementDTO,
  UpdateTutorEntitlementCapInput,
  UpsertClassAiPolicyInput,
} from './contracts/ai-contract';
import type {
  GenerateExamPaperInput,
  RegenerateSingleQuestionInput,
  SaveAiExamDraftInput,
} from './contracts/exam-paper-schema';
import { toAiActionFailure } from './lib/errors';
import {
  requireStudentActor,
  requireTutorActor,
} from './services/actor-context';
import {
  commitReviewedAiDraft,
  discardAiDraft,
  generateAiExamDraft,
  generateAiProgressInsight,
  generateAiTeachingToolDraft,
  generateAiWritingEvaluation,
  generateStructuredExamPaperDraft,
  regenerateSingleExamQuestion,
  updateAiExamDraft,
  updateTutorEntitlementCap,
} from './services/ai-authoring-service';
import {
  askStudentAiTutor,
  upsertClassAiPolicy,
} from './services/student-tutor-service';

function safeRevalidatePath(path: string): void {
  try {
    revalidatePath(path);
  } catch {
    // Allow server actions to execute cleanly inside unit tests outside Next request scope.
  }
}

export async function updateTutorEntitlementCapAction(
  input: UpdateTutorEntitlementCapInput,
): Promise<AiActionResult<TutorEntitlementDTO>> {
  try {
    const actor = await requireTutorActor();
    const data = await updateTutorEntitlementCap(actor, input);
    safeRevalidatePath('/tutor/ai');
    return { success: true, data };
  } catch (error) {
    return toAiActionFailure(error);
  }
}

export async function generateAiExamDraftAction(
  input: GenerateAiExamDraftInput,
): Promise<AiActionResult<AiDraftRecordDTO>> {
  try {
    const actor = await requireTutorActor();
    const data = await generateAiExamDraft(actor, input);
    safeRevalidatePath('/tutor/ai');
    return { success: true, data };
  } catch (error) {
    return toAiActionFailure(error);
  }
}

export async function generateExamPaperDraftAction(
  input: GenerateExamPaperInput,
): Promise<AiActionResult<AiDraftRecordDTO>> {
  try {
    const actor = await requireTutorActor();
    const data = await generateStructuredExamPaperDraft(actor, input);
    safeRevalidatePath('/tutor/ai');
    return { success: true, data };
  } catch (error) {
    return toAiActionFailure(error);
  }
}

export async function saveAiExamDraftAction(
  draftId: string,
  input: SaveAiExamDraftInput,
): Promise<AiActionResult<AiDraftRecordDTO>> {
  try {
    const actor = await requireTutorActor();
    const data = await updateAiExamDraft(actor, draftId, input);
    safeRevalidatePath('/tutor/ai');
    return { success: true, data };
  } catch (error) {
    return toAiActionFailure(error);
  }
}

export async function regenerateSingleQuestionAction(
  draftId: string,
  input: RegenerateSingleQuestionInput,
): Promise<AiActionResult<AiDraftRecordDTO>> {
  try {
    const actor = await requireTutorActor();
    const data = await regenerateSingleExamQuestion(actor, draftId, input);
    safeRevalidatePath('/tutor/ai');
    return { success: true, data };
  } catch (error) {
    return toAiActionFailure(error);
  }
}

export async function generateAiTeachingToolDraftAction(
  input: GenerateAiTeachingToolDraftInput,
): Promise<AiActionResult<AiDraftRecordDTO>> {
  try {
    const actor = await requireTutorActor();
    const data = await generateAiTeachingToolDraft(actor, input);
    safeRevalidatePath('/tutor/ai');
    return { success: true, data };
  } catch (error) {
    return toAiActionFailure(error);
  }
}

export async function generateAiWritingEvaluationAction(
  input: GenerateAiWritingEvaluationInput,
): Promise<AiActionResult<AiDraftRecordDTO>> {
  try {
    const actor = await requireTutorActor();
    const data = await generateAiWritingEvaluation(actor, input);
    safeRevalidatePath('/tutor/ai');
    return { success: true, data };
  } catch (error) {
    return toAiActionFailure(error);
  }
}

export async function generateAiProgressInsightAction(
  input: GenerateAiProgressInsightInput,
): Promise<AiActionResult<AiDraftRecordDTO>> {
  try {
    const actor = await requireTutorActor();
    const data = await generateAiProgressInsight(actor, input);
    safeRevalidatePath('/tutor/ai');
    return { success: true, data };
  } catch (error) {
    return toAiActionFailure(error);
  }
}

export async function commitReviewedAiDraftAction(
  draftId: string,
  input: CommitReviewedAiDraftInput = {},
): Promise<AiActionResult<AiDraftRecordDTO>> {
  try {
    const actor = await requireTutorActor();
    const data = await commitReviewedAiDraft(actor, draftId, input);
    safeRevalidatePath('/tutor/ai');
    safeRevalidatePath('/tutor/assessments');
    safeRevalidatePath('/tutor/materials');
    safeRevalidatePath('/tutor/lessons');
    safeRevalidatePath('/tutor/reports');
    return { success: true, data };
  } catch (error) {
    return toAiActionFailure(error);
  }
}

export async function discardAiDraftAction(
  draftId: string,
): Promise<AiActionResult<{ id: string }>> {
  try {
    const actor = await requireTutorActor();
    const data = await discardAiDraft(actor, draftId);
    safeRevalidatePath('/tutor/ai');
    return { success: true, data };
  } catch (error) {
    return toAiActionFailure(error);
  }
}

export async function upsertClassAiPolicyAction(
  input: UpsertClassAiPolicyInput,
): Promise<AiActionResult<ClassAiPolicyDTO>> {
  try {
    const actor = await requireTutorActor();
    const data = await upsertClassAiPolicy(actor, input);
    safeRevalidatePath('/tutor/ai');
    safeRevalidatePath('/student/ai');
    return { success: true, data };
  } catch (error) {
    return toAiActionFailure(error);
  }
}

export async function askStudentAiTutorAction(
  input: AskStudentAiTutorInput,
): Promise<AiActionResult<StudentAiTutorTurnDTO>> {
  try {
    const actor = await requireStudentActor();
    const data = await askStudentAiTutor(actor, input);
    safeRevalidatePath('/student/ai');
    return { success: true, data };
  } catch (error) {
    return toAiActionFailure(error);
  }
}
