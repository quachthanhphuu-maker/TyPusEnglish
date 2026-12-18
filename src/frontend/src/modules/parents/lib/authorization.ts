import type { UserDTO } from '@/modules/accounts/contracts/auth-contract';

export type ParentPolicyAction =
  | 'TUTOR_INVITE_ISSUE'
  | 'TUTOR_INVITE_LIST'
  | 'TUTOR_INVITE_REVOKE'
  | 'TUTOR_LINK_REQUEST_LIST'
  | 'TUTOR_LINK_REQUEST_RESOLVE'
  | 'TUTOR_LINK_LIST'
  | 'TUTOR_LINK_REVOKE'
  | 'TUTOR_LEAVE_REQUEST_LIST'
  | 'TUTOR_LEAVE_REQUEST_RESOLVE'
  | 'TUTOR_NOTE_LIST'
  | 'TUTOR_NOTE_REPLY'
  | 'PARENT_INVITE_REDEEM'
  | 'PARENT_LINK_REQUEST_SUBMIT'
  | 'PARENT_PORTAL_READ'
  | 'PARENT_LEAVE_REQUEST_CREATE'
  | 'PARENT_RESCHEDULE_REQUEST_CREATE'
  | 'PARENT_NOTE_CREATE'
  | 'PARENT_REPORT_READ'
  | 'PARENT_REPORT_ACKNOWLEDGE';

export interface ParentPolicyResource {
  ownerTutorId?: string | null;
  parentUserId?: string | null;
  linkStatus?: 'ACTIVE' | 'REVOKED' | null;
  enrollmentStatus?: 'ACTIVE' | 'REMOVED' | null;
  classStatus?: 'ACTIVE' | 'ARCHIVED' | null;
}

/**
 * Deny-by-default authorization policy for Module 07 (Parent Management).
 * Parent actions verify that ParentLink === ACTIVE, Enrollment === ACTIVE, and Class === ACTIVE.
 */
export function canParent(
  actor: UserDTO | null | undefined,
  action: ParentPolicyAction,
  resource: ParentPolicyResource = {},
): boolean {
  if (!actor || !actor.id || !Array.isArray(actor.roles)) {
    return false;
  }

  const isTutor = actor.roles.includes('tutor');
  const isParent = actor.roles.includes('parent');

  switch (action) {
    case 'TUTOR_INVITE_ISSUE':
    case 'TUTOR_INVITE_LIST':
    case 'TUTOR_LINK_REQUEST_LIST':
    case 'TUTOR_LINK_LIST':
    case 'TUTOR_LEAVE_REQUEST_LIST':
    case 'TUTOR_NOTE_LIST':
      if (!isTutor) return false;
      if (resource.ownerTutorId && resource.ownerTutorId !== actor.id) {
        return false;
      }
      return true;

    case 'TUTOR_INVITE_REVOKE':
    case 'TUTOR_LINK_REQUEST_RESOLVE':
    case 'TUTOR_LINK_REVOKE':
    case 'TUTOR_LEAVE_REQUEST_RESOLVE':
    case 'TUTOR_NOTE_REPLY':
      return isTutor && Boolean(resource.ownerTutorId) && resource.ownerTutorId === actor.id;

    // Authenticated user (including newly invited parent prior to role grant) can redeem/request
    case 'PARENT_INVITE_REDEEM':
    case 'PARENT_LINK_REQUEST_SUBMIT':
      return true;

    case 'PARENT_PORTAL_READ':
      if (!isParent) return false;
      if (resource.parentUserId) {
        return (
          resource.parentUserId === actor.id &&
          resource.linkStatus === 'ACTIVE' &&
          resource.enrollmentStatus === 'ACTIVE' &&
          resource.classStatus === 'ACTIVE'
        );
      }
      return true;

    case 'PARENT_LEAVE_REQUEST_CREATE':
    case 'PARENT_RESCHEDULE_REQUEST_CREATE':
    case 'PARENT_REPORT_READ':
    case 'PARENT_REPORT_ACKNOWLEDGE':
      return (
        isParent &&
        resource.parentUserId === actor.id &&
        resource.linkStatus === 'ACTIVE' &&
        resource.enrollmentStatus === 'ACTIVE' &&
        resource.classStatus === 'ACTIVE'
      );

    case 'PARENT_NOTE_CREATE':
      if (isTutor && resource.ownerTutorId === actor.id) {
        return (
          resource.linkStatus === 'ACTIVE' &&
          resource.enrollmentStatus === 'ACTIVE' &&
          resource.classStatus === 'ACTIVE'
        );
      }
      return (
        isParent &&
        resource.parentUserId === actor.id &&
        resource.linkStatus === 'ACTIVE' &&
        resource.enrollmentStatus === 'ACTIVE' &&
        resource.classStatus === 'ACTIVE'
      );

    default:
      return false;
  }
}
