'use server';

import { revalidatePath } from 'next/cache';
import type {
  AssessmentActionResult,
  AssignmentExtensionDTO,
  CreateAssignmentInput,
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
  TutorOfflineSubmissionInput,
  TutorSubmissionDetailDTO,
  UpdateAssignmentInput,
  UpdateExamInput,
} from './contracts/assessment-contract';
import { toAssessmentActionFailure } from './lib/errors';
import {
  archiveTutorAssignment,
  createTutorAssignment,
  duplicateTutorAssignment,
  grantStudentAssignmentExtension,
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

export async function createAssignmentAction(
  input: CreateAssignmentInput,
): Promise<AssessmentActionResult<TutorAssignmentDetailDTO>> {
  try {
    const data = await createTutorAssignment(input);
    revalidatePath('/tutor/assignments');
    revalidatePath('/student/assignments');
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
    revalidatePath('/tutor/assignments');
    revalidatePath(`/tutor/assignments/${assignmentId}`);
    revalidatePath('/student/assignments');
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
    revalidatePath('/tutor/assignments');
    revalidatePath(`/tutor/assignments/${assignmentId}`);
    revalidatePath('/student/assignments');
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
    revalidatePath('/tutor/assignments');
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
    revalidatePath('/tutor/assignments');
    revalidatePath('/student/assignments');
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
    revalidatePath(`/tutor/assignments/${assignmentId}`);
    revalidatePath('/student/assignments');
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
    revalidatePath(`/tutor/assignments/${assignmentId}`);
    revalidatePath('/student/assignments');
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
    revalidatePath('/student/assignments');
    revalidatePath(`/student/assignments/${assignmentId}`);
    revalidatePath(`/tutor/assignments/${assignmentId}`);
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
