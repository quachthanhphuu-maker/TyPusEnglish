import type { UserDTO } from '@/modules/accounts/contracts/auth-contract';

export type AiPolicyAction =
  | 'TUTOR_ENTITLEMENT_READ'
  | 'TUTOR_ENTITLEMENT_UPDATE'
  | 'TUTOR_AI_GENERATE'
  | 'TUTOR_AI_DRAFT_READ'
  | 'TUTOR_AI_DRAFT_COMMIT_OR_DISCARD'
  | 'TUTOR_CLASS_POLICY_WRITE'
  | 'STUDENT_AI_USE';

export interface AiPolicyResource {
  ownerTutorId?: string | null;
  hasActiveStudentEnrollment?: boolean;
}

/**
 * Deny-by-default authorization policy for Module 10 (AI Integration).
 */
export function canAi(
  actor: UserDTO | null | undefined,
  action: AiPolicyAction,
  resource: AiPolicyResource = {},
): boolean {
  if (!actor || !actor.id || !Array.isArray(actor.roles)) {
    return false;
  }

  const isTutor = actor.roles.includes('tutor');
  const isStudent = actor.roles.includes('student');
  const ownsRecord = Boolean(
    resource.ownerTutorId && resource.ownerTutorId === actor.id,
  );

  switch (action) {
    case 'TUTOR_ENTITLEMENT_READ':
    case 'TUTOR_ENTITLEMENT_UPDATE':
    case 'TUTOR_AI_GENERATE':
      return isTutor;

    case 'TUTOR_AI_DRAFT_READ':
    case 'TUTOR_AI_DRAFT_COMMIT_OR_DISCARD':
    case 'TUTOR_CLASS_POLICY_WRITE':
      return isTutor && ownsRecord;

    case 'STUDENT_AI_USE':
      return isStudent && (resource.hasActiveStudentEnrollment ?? true);

    default:
      return false;
  }
}
