import type { UserDTO } from '@/modules/accounts/contracts/auth-contract';

export type TuitionPolicyAction =
  | 'TUTOR_FEE_PLAN_WRITE'
  | 'TUTOR_FEE_PLAN_LIST'
  | 'TUTOR_CHARGE_LIST'
  | 'TUTOR_CHARGE_READ'
  | 'TUTOR_CHARGE_WRITE'
  | 'TUTOR_PAYMENT_WRITE'
  | 'TUTOR_BANK_WRITE'
  | 'TUTOR_BANK_LIST'
  | 'TUTOR_INQUIRY_RESOLVE'
  | 'TUTOR_ANALYTICS_READ'
  | 'TUTOR_EXPORT_CSV'
  | 'PARENT_TUITION_READ'
  | 'PARENT_PROOF_SUBMIT'
  | 'PARENT_INQUIRY_CREATE'
  | 'ATTACHMENT_UPLOAD'
  | 'ATTACHMENT_DOWNLOAD';

export interface TuitionPolicyResource {
  ownerTutorId?: string | null;
  hasActiveParentLink?: boolean;
  uploadedById?: string | null;
}

/**
 * Deny-by-default authorization policy for Module 08 (Tuition & Finance).
 * Students cannot access tuition management or parent statements; Parents must
 * hold a verified active ParentLink for the target child enrollment.
 */
export function canTuition(
  actor: UserDTO | null | undefined,
  action: TuitionPolicyAction,
  resource: TuitionPolicyResource = {},
): boolean {
  if (!actor || !actor.id || !Array.isArray(actor.roles)) {
    return false;
  }

  const isTutor = actor.roles.includes('tutor');
  const isParent = actor.roles.includes('parent');
  const ownsRecord = Boolean(
    resource.ownerTutorId && resource.ownerTutorId === actor.id,
  );

  switch (action) {
    case 'TUTOR_FEE_PLAN_LIST':
    case 'TUTOR_CHARGE_LIST':
    case 'TUTOR_BANK_LIST':
    case 'TUTOR_ANALYTICS_READ':
    case 'TUTOR_EXPORT_CSV':
      return isTutor;

    case 'TUTOR_FEE_PLAN_WRITE':
    case 'TUTOR_CHARGE_READ':
    case 'TUTOR_CHARGE_WRITE':
    case 'TUTOR_PAYMENT_WRITE':
    case 'TUTOR_BANK_WRITE':
    case 'TUTOR_INQUIRY_RESOLVE':
      return isTutor && ownsRecord;

    case 'PARENT_TUITION_READ':
      if (!isParent) return false;
      if (resource.hasActiveParentLink === false) return false;
      return true;

    case 'PARENT_PROOF_SUBMIT':
    case 'PARENT_INQUIRY_CREATE':
      return isParent && resource.hasActiveParentLink === true;

    case 'ATTACHMENT_UPLOAD':
      return isTutor || isParent;

    case 'ATTACHMENT_DOWNLOAD':
      if (isTutor && ownsRecord) return true;
      if (resource.uploadedById && resource.uploadedById === actor.id) return true;
      if (isParent && resource.hasActiveParentLink === true) return true;
      return false;

    default:
      return false;
  }
}
