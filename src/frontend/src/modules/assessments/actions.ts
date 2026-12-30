'use server';

import { revalidatePath } from 'next/cache';
import type {
  AssessmentActionResult,
  AssignmentExtensionDTO,
  CreateAssignmentInput,
  CreateQuickClassAssignmentInput,
  CreateExamInput,
  ExamDetailDTO,
  ExamSummaryDTO,
  GradeSubmissionInput,
  GrantAssignmentExtensionInput,
  PublishAssignmentGradesInput,
  StudentAssignmentDetailDTO,
  SubmitAssignmentWorkInput,
  TutorAssignmentDetailDTO,
  TutorAssignmentSummaryDTO,
  TutorClassAssignmentItemDTO,
  TutorOfflineSubmissionInput,
  TutorSubmissionDetailDTO,
  UpdateAssignmentInput,
  UpdateExamInput,
} from './contracts/assessment-contract';
import type {
  CreateExamShareLinkInput,
  ExamShareLinkItemDTO,
} from './contracts/exam-share-contract';
import { toAssessmentActionFailure } from './lib/errors';
import {
  archiveTutorAssignment,
  createQuickClassAssignment,
  createTutorAssignment,
  duplicateTutorAssignment,
  grantStudentAssignmentExtension,
  listClassAssignmentsForTutor,
  publishAssignmentGrades,
  publishTutorAssignment,
  updateTutorAssignment,
} from './services/assignment-service';
import {
  archiveTutorExam,
  createTutorExam,
  duplicateTutorExam,
  updateTutorExam,
} from './services/exam-service';
import {
  createTutorExamShareLink,
  listTutorExamShareLinks,
  revokeTutorExamShareLink,
} from './services/exam-share-service';
import {
  gradeTutorSubmission,
  submitStudentWork,
  tutorRecordOfflineSubmission,
} from './services/submission-service';

export async function createExamAction(
  input: CreateExamInput,
): Promise<AssessmentActionResult<ExamDetailDTO>> {
  try {
    const data = await createTutorExam(input);
    revalidatePath('/tutor/exams');
    revalidatePath('/tutor/assignments');
    return { success: true, data };
  } catch (error) {
    return toAssessmentActionFailure(error);
  }
}

export async function updateExamAction(
  examId: string,
  input: UpdateExamInput,
): Promise<AssessmentActionResult<ExamDetailDTO>> {
  try {
    const data = await updateTutorExam(examId, input);
    revalidatePath('/tutor/exams');
    revalidatePath(`/tutor/exams/${examId}`);
    return { success: true, data };
  } catch (error) {
    return toAssessmentActionFailure(error);
  }
}

export async function duplicateExamAction(
  examId: string,
): Promise<AssessmentActionResult<ExamDetailDTO>> {
  try {
    const data = await duplicateTutorExam(examId);
    revalidatePath('/tutor/exams');
    return { success: true, data };
  } catch (error) {
    return toAssessmentActionFailure(error);
  }
}

export async function archiveExamAction(
  examId: string,
): Promise<AssessmentActionResult<ExamSummaryDTO>> {
  try {
    const data = await archiveTutorExam(examId);
    revalidatePath('/tutor/exams');
    return { success: true, data };
  } catch (error) {
    return toAssessmentActionFailure(error);
  }
}

function safeRevalidatePath(path: string): void {
  try {
    revalidatePath(path);
  } catch {
    // Ignore revalidatePath no-op in isolated non-Next test runtimes.
  }
}

function revalidateAssignmentPaths(options?: {
  assignmentId?: string;
  classId?: string;
}): void {
  const paths = [
    '/vi/student',
    '/en/student',
    '/vi/student/assignments',
    '/en/student/assignments',
    '/vi/student/classes',
    '/en/student/classes',
    '/vi/tutor/assignments',
    '/en/tutor/assignments',
    '/vi/tutor/classes',
    '/en/tutor/classes',
  ];

  if (options?.classId) {
    paths.push(
      `/vi/student/classes/${options.classId}`,
      `/en/student/classes/${options.classId}`,
      `/vi/tutor/classes/${options.classId}`,
      `/en/tutor/classes/${options.classId}`,
    );
  }

  if (options?.assignmentId) {
    paths.push(
      `/vi/student/assignments/${options.assignmentId}`,
      `/en/student/assignments/${options.assignmentId}`,
      `/vi/tutor/assignments/${options.assignmentId}`,
      `/en/tutor/assignments/${options.assignmentId}`,
    );
  }

  for (const path of paths) {
    safeRevalidatePath(path);
  }
}

export async function createAssignmentAction(
  input: CreateAssignmentInput,
): Promise<AssessmentActionResult<TutorAssignmentDetailDTO>> {
  try {
    const data = await createTutorAssignment(input);
    revalidateAssignmentPaths({ assignmentId: data.id, classId: data.classId });
    return { success: true, data };
  } catch (error) {
    return toAssessmentActionFailure(error);
  }
}

export async function createQuickClassAssignmentAction(
  input: CreateQuickClassAssignmentInput,
): Promise<AssessmentActionResult<TutorAssignmentDetailDTO>> {
  try {
    const data = await createQuickClassAssignment(input);
    revalidateAssignmentPaths({ assignmentId: data.id, classId: input.classId });
    return { success: true, data };
  } catch (error) {
    return toAssessmentActionFailure(error);
  }
}

export async function listClassAssignmentsForTutorAction(
  classId: string,
): Promise<AssessmentActionResult<TutorClassAssignmentItemDTO[]>> {
  try {
    const data = await listClassAssignmentsForTutor(classId);
    return { success: true, data };
  } catch (error) {
    return toAssessmentActionFailure(error);
  }
}

export async function updateAssignmentAction(
  assignmentId: string,
  input: UpdateAssignmentInput,
): Promise<AssessmentActionResult<TutorAssignmentDetailDTO>> {
  try {
    const data = await updateTutorAssignment(assignmentId, input);
    revalidateAssignmentPaths({ assignmentId, classId: data.classId });
    return { success: true, data };
  } catch (error) {
    return toAssessmentActionFailure(error);
  }
}

export async function publishAssignmentAction(
  assignmentId: string,
): Promise<AssessmentActionResult<TutorAssignmentDetailDTO>> {
  try {
    const data = await publishTutorAssignment(assignmentId);
    revalidateAssignmentPaths({ assignmentId, classId: data.classId });
    return { success: true, data };
  } catch (error) {
    return toAssessmentActionFailure(error);
  }
}

export async function duplicateAssignmentAction(
  assignmentId: string,
): Promise<AssessmentActionResult<TutorAssignmentDetailDTO>> {
  try {
    const data = await duplicateTutorAssignment(assignmentId);
    revalidateAssignmentPaths({ assignmentId: data.id, classId: data.classId });
    return { success: true, data };
  } catch (error) {
    return toAssessmentActionFailure(error);
  }
}

export async function archiveAssignmentAction(
  assignmentId: string,
): Promise<AssessmentActionResult<TutorAssignmentSummaryDTO>> {
  try {
    const data = await archiveTutorAssignment(assignmentId);
    revalidateAssignmentPaths({ assignmentId, classId: data.classId });
    return { success: true, data };
  } catch (error) {
    return toAssessmentActionFailure(error);
  }
}

export async function grantAssignmentExtensionAction(
  assignmentId: string,
  studentProfileId: string,
  input: GrantAssignmentExtensionInput,
): Promise<AssessmentActionResult<AssignmentExtensionDTO>> {
  try {
    const data = await grantStudentAssignmentExtension(
      assignmentId,
      studentProfileId,
      input,
    );
    revalidateAssignmentPaths({ assignmentId });
    return { success: true, data };
  } catch (error) {
    return toAssessmentActionFailure(error);
  }
}

export async function publishAssignmentGradesAction(
  assignmentId: string,
  input: PublishAssignmentGradesInput,
): Promise<AssessmentActionResult<TutorAssignmentDetailDTO>> {
  try {
    const data = await publishAssignmentGrades(assignmentId, input);
    revalidateAssignmentPaths({ assignmentId, classId: data.classId });
    return { success: true, data };
  } catch (error) {
    return toAssessmentActionFailure(error);
  }
}

export async function submitStudentWorkAction(
  assignmentId: string,
  input: SubmitAssignmentWorkInput,
): Promise<AssessmentActionResult<StudentAssignmentDetailDTO>> {
  try {
    const data = await submitStudentWork(assignmentId, input);
    revalidateAssignmentPaths({ assignmentId, classId: data.classId });
    return { success: true, data };
  } catch (error) {
    return toAssessmentActionFailure(error);
  }
}

export async function submitAssignmentWorkAction(
  assignmentId: string,
  input: SubmitAssignmentWorkInput,
): Promise<AssessmentActionResult<StudentAssignmentDetailDTO>> {
  return submitStudentWorkAction(assignmentId, input);
}

export async function tutorRecordOfflineSubmissionAction(
  assignmentId: string,
  input: TutorOfflineSubmissionInput,
): Promise<AssessmentActionResult<TutorSubmissionDetailDTO>> {
  try {
    const data = await tutorRecordOfflineSubmission(assignmentId, input);
    revalidatePath(`/tutor/assignments/${assignmentId}`);
    return { success: true, data };
  } catch (error) {
    return toAssessmentActionFailure(error);
  }
}

export async function gradeSubmissionAction(
  submissionId: string,
  input: GradeSubmissionInput,
): Promise<AssessmentActionResult<TutorSubmissionDetailDTO>> {
  try {
    const data = await gradeTutorSubmission(submissionId, input);
    revalidatePath('/tutor/assignments');
    revalidatePath('/student/assignments');
    return { success: true, data };
  } catch (error) {
    return toAssessmentActionFailure(error);
  }
}

export async function createExamShareLinkAction(
  input: CreateExamShareLinkInput,
): Promise<AssessmentActionResult<ExamShareLinkItemDTO>> {
  try {
    const data = await createTutorExamShareLink(input);
    safeRevalidatePath(`/vi/tutor/exams/${input.examId}`);
    safeRevalidatePath(`/en/tutor/exams/${input.examId}`);
    safeRevalidatePath('/vi/tutor/assessments');
    safeRevalidatePath('/en/tutor/assessments');
    return { success: true, data };
  } catch (error) {
    return toAssessmentActionFailure(error);
  }
}

export async function listExamShareLinksAction(
  examId: string,
): Promise<AssessmentActionResult<ExamShareLinkItemDTO[]>> {
  try {
    const data = await listTutorExamShareLinks(examId);
    return { success: true, data };
  } catch (error) {
    return toAssessmentActionFailure(error);
  }
}

export async function revokeExamShareLinkAction(
  shareLinkId: string,
): Promise<AssessmentActionResult<{ id: string; isActive: false }>> {
  try {
    const data = await revokeTutorExamShareLink(shareLinkId);
    safeRevalidatePath('/vi/tutor/assessments');
    safeRevalidatePath('/en/tutor/assessments');
    return { success: true, data };
  } catch (error) {
    return toAssessmentActionFailure(error);
  }
}
