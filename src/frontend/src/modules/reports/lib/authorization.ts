import type { UserDTO } from '@/modules/accounts/contracts/auth-contract';

export type ReportAuthorizationAction =
  | 'TUTOR_ANALYTICS_READ'
  | 'CLASS_ANALYTICS_READ'
  | 'STUDENT_ANALYTICS_READ'
  | 'STUDENT_PROGRESS_READ'
  | 'STUDENT_CLASS_PROGRESS_READ'
  | 'GOAL_CREATE'
  | 'GOAL_UPDATE'
  | 'GOAL_DELETE'
  | 'REPORT_LIST'
  | 'REPORT_CREATE'
  | 'REPORT_READ'
  | 'REPORT_UPDATE'
  | 'REPORT_PUBLISH'
  | 'REPORT_ARCHIVE'
  | 'REPORT_EXPORT'
  | 'STUDENT_REPORT_READ'
  | 'STUDENT_REPORT_OPEN';

export interface ReportAuthorizationResource {
  ownerTutorId?: string | null;
  studentUserId?: string | null;
  hasActiveEnrollment?: boolean;
  recipientUserId?: string | null;
  goalOwnerUserId?: string | null;
  goalCreatedByRole?: 'TUTOR' | 'STUDENT' | null;
  goalStudentProfileOwnerTutorId?: string | null;
  isParentRoute?: boolean;
}

/**
 * Deny-by-default permission policy for Module 06 (Reports & Analytics).
 * Explicitly enforces ParentLink boundary: parent role actors are denied
 * access to tutor/student analytics and parent report routes until Module 07.
 */
export function canReport(
  actor: UserDTO | null | undefined,
  action: ReportAuthorizationAction,
  resource: ReportAuthorizationResource = {},
): boolean {
  if (!actor || !actor.id || !Array.isArray(actor.roles)) {
    return false;
  }

  if (resource.isParentRoute) {
    return false;
  }

  const isTutor = actor.roles.includes('tutor');
  const isStudent = actor.roles.includes('student');

  switch (action) {
    case 'TUTOR_ANALYTICS_READ':
    case 'REPORT_LIST':
    case 'REPORT_CREATE':
    case 'REPORT_EXPORT':
      return isTutor;

    case 'CLASS_ANALYTICS_READ':
    case 'STUDENT_ANALYTICS_READ':
    case 'REPORT_READ':
    case 'REPORT_UPDATE':
    case 'REPORT_PUBLISH':
    case 'REPORT_ARCHIVE':
      return isTutor && Boolean(resource.ownerTutorId) && resource.ownerTutorId === actor.id;

    case 'STUDENT_PROGRESS_READ':
      return isStudent;

    case 'STUDENT_CLASS_PROGRESS_READ':
      return (
        isStudent &&
        resource.hasActiveEnrollment === true &&
        Boolean(resource.studentUserId) &&
        resource.studentUserId === actor.id
      );

    case 'STUDENT_REPORT_READ':
    case 'STUDENT_REPORT_OPEN':
      if (!isStudent) return false;
      if (resource.recipientUserId && resource.recipientUserId === actor.id) {
        return true;
      }
      if (resource.studentUserId && resource.studentUserId === actor.id) {
        return true;
      }
      return false;

    case 'GOAL_CREATE':
      if (isTutor && resource.goalStudentProfileOwnerTutorId) {
        return resource.goalStudentProfileOwnerTutorId === actor.id;
      }
      if (isStudent && !resource.goalStudentProfileOwnerTutorId) {
        return true;
      }
      return false;

    case 'GOAL_UPDATE':
    case 'GOAL_DELETE':
      if (isTutor) {
        if (
          resource.goalStudentProfileOwnerTutorId &&
          resource.goalStudentProfileOwnerTutorId === actor.id
        ) {
          return true;
        }
        return resource.goalOwnerUserId === actor.id;
      }
      if (isStudent) {
        return (
          resource.goalOwnerUserId === actor.id &&
          resource.goalCreatedByRole === 'STUDENT'
        );
      }
      return false;

    default:
      return false;
  }
}
