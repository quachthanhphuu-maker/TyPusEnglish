import type { UserDTO } from '@/modules/accounts/contracts/auth-contract';

export type MaterialPolicyAction =
  | 'folder:create'
  | 'folder:update'
  | 'folder:delete'
  | 'folder:list'
  | 'material:create'
  | 'material:list:tutor'
  | 'material:read:tutor'
  | 'material:update'
  | 'material:delete'
  | 'material:duplicate'
  | 'material:star'
  | 'material:share'
  | 'material:revoke_share'
  | 'material:list:student'
  | 'material:read:student'
  | 'material:download'
  | 'material:view_log'
  | 'flashcard:create'
  | 'flashcard:read'
  | 'lesson_plan:create'
  | 'lesson_plan:list'
  | 'lesson_plan:read'
  | 'lesson_plan:update'
  | 'lesson_plan:delete';

export interface MaterialPolicyResource {
  ownerTutorId?: string;
  hasActiveShare?: boolean;
}

/**
 * Authorization policy for Module 03 (Learning Materials & Teaching Tools).
 * Owning Tutor, actively enrolled Student with a non-revoked share, or an
 * active linked Parent (03-017) viewing/downloading their child's shared material
 * is permitted when `hasActiveShare` is true.
 */
export function canMaterial(
  actor: UserDTO | null | undefined,
  action: MaterialPolicyAction,
  resource: MaterialPolicyResource = {},
): boolean {
  if (!actor || !actor.id) return false;

  const isTutor = actor.roles.includes('tutor');
  const isStudent = actor.roles.includes('student');
  const isParent = actor.roles.includes('parent');
  const ownsRecord = Boolean(resource.ownerTutorId && resource.ownerTutorId === actor.id);

  switch (action) {
    case 'folder:create':
    case 'folder:list':
    case 'material:create':
    case 'material:list:tutor':
    case 'flashcard:create':
    case 'lesson_plan:create':
    case 'lesson_plan:list':
      return isTutor;

    case 'folder:update':
    case 'folder:delete':
    case 'material:read:tutor':
    case 'material:update':
    case 'material:delete':
    case 'material:duplicate':
    case 'material:star':
    case 'material:share':
    case 'material:revoke_share':
    case 'lesson_plan:read':
    case 'lesson_plan:update':
    case 'lesson_plan:delete':
      return isTutor && ownsRecord;

    case 'material:list:student':
      return isStudent;

    case 'material:read:student':
    case 'material:download':
    case 'material:view_log':
    case 'flashcard:read':
      if (isTutor && ownsRecord) return true;
      if ((isStudent || isParent) && resource.hasActiveShare) return true;
      return false;

    default:
      return false;
  }
}
