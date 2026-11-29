import type { UserDTO } from '@/modules/accounts/contracts/auth-contract';
import type { ClassStatus, EnrollmentStatus } from '../contracts/class-contract';

export type ClassPolicyAction =
  | 'class:create'
  | 'class:list:tutor'
  | 'class:read:tutor'
  | 'class:update'
  | 'class:archive'
  | 'class:restore'
  | 'student_profile:create'
  | 'student_profile:list:tutor'
  | 'student_profile:read:tutor'
  | 'student_profile:update'
  | 'enrollment:manage'
  | 'invitation:manage'
  | 'join_request:resolve'
  | 'invitation:redeem_direct'
  | 'invitation:submit_code'
  | 'class:list:student'
  | 'class:read:student';

export interface ClassPolicyResource {
  ownerTutorId?: string;
  classStatus?: ClassStatus;
  studentUserId?: string | null;
  enrollmentStatus?: EnrollmentStatus;
}

export function canClass(
  actor: UserDTO | null | undefined,
  action: ClassPolicyAction,
  resource: ClassPolicyResource = {},
): boolean {
  if (!actor || !actor.id) return false;

  const isTutor = actor.roles.includes('tutor');
  const isStudent = actor.roles.includes('student');
  const ownsRecord = Boolean(resource.ownerTutorId && resource.ownerTutorId === actor.id);

  switch (action) {
    case 'class:create':
    case 'class:list:tutor':
    case 'student_profile:create':
    case 'student_profile:list:tutor':
      return isTutor;

    case 'class:read:tutor':
    case 'class:archive':
    case 'class:restore':
    case 'student_profile:read:tutor':
    case 'student_profile:update':
      return isTutor && ownsRecord;

    case 'class:update':
    case 'enrollment:manage':
    case 'invitation:manage':
    case 'join_request:resolve':
      return isTutor && ownsRecord && resource.classStatus === 'ACTIVE';

    case 'invitation:redeem_direct':
    case 'invitation:submit_code':
      // Any authenticated user (including newly registered roleless accounts) can redeem
      // a valid recipient-matched invite or submit a class code join request.
      return true;

    case 'class:list:student':
      return isStudent;

    case 'class:read:student':
      return (
        isStudent &&
        Boolean(resource.studentUserId && resource.studentUserId === actor.id) &&
        resource.enrollmentStatus === 'ACTIVE'
      );

    default:
      return false;
  }
}
