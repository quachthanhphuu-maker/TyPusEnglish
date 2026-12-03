import type { UserDTO } from '@/modules/accounts/contracts/auth-contract';
import type { AssignmentStatus, ExamStatus } from '../contracts/assessment-contract';

export type AssessmentPolicyAction =
  | 'exam:create'
  | 'exam:list'
  | 'exam:read'
  | 'exam:update'
  | 'exam:duplicate'
  | 'exam:archive'
  | 'assignment:create'
  | 'assignment:list:tutor'
  | 'assignment:read:tutor'
  | 'assignment:update'
  | 'assignment:publish'
  | 'assignment:duplicate'
  | 'assignment:archive'
  | 'assignment:grant_extension'
  | 'assignment:publish_grades'
  | 'submission:list:tutor'
  | 'submission:read:tutor'
  | 'submission:record_offline'
  | 'submission:grade'
  | 'assignment:list:student'
  | 'assignment:read:student'
  | 'assignment:submit:student'
  | 'attachment:upload:tutor'
  | 'attachment:upload:student'
  | 'attachment:download';

export interface AssessmentPolicyResource {
  ownerTutorId?: string;
  examStatus?: ExamStatus;
  assignmentStatus?: AssignmentStatus;
  hasActiveEnrollment?: boolean;
  isTargetedStudent?: boolean;
  isUploader?: boolean;
}

/**
 * Deny-by-default authorization policy for Module 04 (Assessments & Grading).
 * Note on 04-029 (BLOCKED): Parent access to published child results is strictly
 * denied until ParentLink & guardian verification contracts are implemented.
 */
export function canAssessment(
  actor: UserDTO | null | undefined,
  action: AssessmentPolicyAction,
  resource: AssessmentPolicyResource = {},
): boolean {
  if (!actor || !actor.id) return false;

  const isTutor = actor.roles.includes('tutor');
  const isStudent = actor.roles.includes('student');
  const ownsRecord = Boolean(resource.ownerTutorId && resource.ownerTutorId === actor.id);

  switch (action) {
    case 'exam:create':
    case 'exam:list':
    case 'assignment:create':
    case 'assignment:list:tutor':
    case 'submission:list:tutor':
    case 'attachment:upload:tutor':
      return isTutor;

    case 'exam:read':
    case 'exam:duplicate':
    case 'exam:archive':
    case 'assignment:read:tutor':
    case 'assignment:duplicate':
    case 'assignment:archive':
    case 'submission:read:tutor':
      return isTutor && ownsRecord;

    case 'exam:update':
      return isTutor && ownsRecord && resource.examStatus !== 'ARCHIVED';

    case 'assignment:update':
    case 'assignment:publish':
    case 'assignment:grant_extension':
    case 'assignment:publish_grades':
    case 'submission:record_offline':
    case 'submission:grade':
      return isTutor && ownsRecord && resource.assignmentStatus !== 'ARCHIVED';

    case 'assignment:list:student':
    case 'attachment:upload:student':
      return isStudent;

    case 'assignment:read:student':
    case 'assignment:submit:student':
      return Boolean(
        isStudent &&
          resource.hasActiveEnrollment &&
          resource.isTargetedStudent &&
          resource.assignmentStatus === 'PUBLISHED',
      );

    case 'attachment:download':
      if (isTutor && ownsRecord) return true;
      if (resource.isUploader) return true;
      if (isStudent && resource.hasActiveEnrollment && resource.isTargetedStudent) {
        return true;
      }
      return false;

    default:
      return false;
  }
}
