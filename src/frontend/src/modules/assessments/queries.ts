import 'server-only';

import type {
  AssignmentStatus,
  ExamDetailDTO,
  ExamSummaryDTO,
  ListExamsFilter,
  StudentAssignmentDetailDTO,
  StudentAssignmentListItemDTO,
  TutorAssignmentDetailDTO,
  TutorAssignmentSummaryDTO,
  TutorClassAssignmentItemDTO,
  TutorSubmissionDetailDTO,
} from './contracts/assessment-contract';
import {
  getStudentAssignmentDetail,
  getTutorAssignmentDetail,
  listClassAssignmentsForTutor,
  listStudentAssignments,
  listTutorAssignments,
} from './services/assignment-service';
import {
  getTutorExamDetail,
  listTutorExams,
} from './services/exam-service';
import {
  getTutorSubmissionDetail,
  listStudentPublishedResultItems,
  listTutorPendingSubmissionReviews,
  listTutorSubmissionsForAssignment,
} from './services/submission-service';

export async function listTutorExamsQuery(
  filters?: ListExamsFilter,
): Promise<ExamSummaryDTO[]> {
  return listTutorExams(filters);
}

export async function getTutorExamDetailQuery(
  examId: string,
): Promise<ExamDetailDTO | null> {
  return getTutorExamDetail(examId);
}

export async function listTutorAssignmentsQuery(filters?: {
  classId?: string;
  status?: AssignmentStatus | 'ALL';
}): Promise<TutorAssignmentSummaryDTO[]> {
  return listTutorAssignments(filters);
}

export async function listClassAssignmentsForTutorQuery(
  classId: string,
): Promise<TutorClassAssignmentItemDTO[]> {
  return listClassAssignmentsForTutor(classId);
}

export async function getTutorAssignmentDetailQuery(
  assignmentId: string,
): Promise<TutorAssignmentDetailDTO | null> {
  return getTutorAssignmentDetail(assignmentId);
}

export async function listTutorAssignmentSubmissionsQuery(
  assignmentId: string,
): Promise<TutorSubmissionDetailDTO[]> {
  return listTutorSubmissionsForAssignment(assignmentId);
}

export async function getTutorSubmissionDetailQuery(
  submissionId: string,
): Promise<TutorSubmissionDetailDTO | null> {
  return getTutorSubmissionDetail(submissionId);
}

export async function listTutorPendingSubmissionReviewsQuery() {
  return listTutorPendingSubmissionReviews();
}

export async function listStudentAssignmentsQuery(filters?: {
  classId?: string;
}): Promise<StudentAssignmentListItemDTO[]> {
  return listStudentAssignments(filters);
}

export async function getStudentAssignmentDetailQuery(
  assignmentId: string,
): Promise<StudentAssignmentDetailDTO | null> {
  return getStudentAssignmentDetail(assignmentId);
}

export async function listStudentPublishedResultItemsQuery() {
  return listStudentPublishedResultItems();
}
