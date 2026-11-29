import type { ClassActionResult, ClassErrorCode } from '../contracts/class-contract';

export const CLASS_ERROR_HTTP_STATUS: Record<ClassErrorCode, number> = {
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  VALIDATION_ERROR: 400,
  CLASS_NOT_FOUND: 404,
  STUDENT_PROFILE_NOT_FOUND: 404,
  ENROLLMENT_NOT_FOUND: 404,
  INVITATION_NOT_FOUND: 404,
  JOIN_REQUEST_NOT_FOUND: 404,
  CLASS_ARCHIVED: 409,
  STUDENT_PROFILE_ARCHIVED: 409,
  CLASS_CAPACITY_REACHED: 409,
  CLASS_CAPACITY_CONFLICT: 409,
  CLASS_CODE_NOT_ALLOWED_FOR_ONE_TO_ONE: 409,
  ALREADY_ENROLLED: 409,
  PROFILE_ALREADY_LINKED: 409,
  PROFILE_LINK_CONFLICT: 409,
  EMAIL_VERIFICATION_REQUIRED: 409,
  INVITATION_INVALID: 400,
  RATE_LIMITED: 429,
  INTERNAL_ERROR: 500,
};

export class ClassDomainError extends Error {
  readonly code: ClassErrorCode;
  readonly httpStatus: number;
  readonly fieldErrors?: Partial<Record<string, string>>;

  constructor(
    code: ClassErrorCode,
    fieldErrors?: Partial<Record<string, string>>,
  ) {
    super(code);
    this.name = 'ClassDomainError';
    this.code = code;
    this.httpStatus = CLASS_ERROR_HTTP_STATUS[code];
    this.fieldErrors = fieldErrors;
  }
}

interface PrismaLikeKnownError {
  code?: string;
  meta?: { target?: unknown };
}

function mapPrismaConflict(error: unknown): ClassDomainError | null {
  if (!error || typeof error !== 'object') return null;
  const prismaError = error as PrismaLikeKnownError;
  if (prismaError.code === 'P2002') {
    const target = Array.isArray(prismaError.meta?.target)
      ? prismaError.meta.target.join(',')
      : String(prismaError.meta?.target ?? '');
    if (target.includes('owner_tutor_id') && target.includes('user_id')) {
      return new ClassDomainError('PROFILE_LINK_CONFLICT');
    }
    if (target.includes('class_id') && target.includes('student_profile_id')) {
      return new ClassDomainError('ALREADY_ENROLLED');
    }
    if (target.includes('class_id') && target.includes('student_user_id')) {
      return new ClassDomainError('ALREADY_ENROLLED');
    }
  }
  return null;
}

export function toSafeClassDomainError(error: unknown): ClassDomainError {
  if (error instanceof ClassDomainError) {
    return error;
  }
  const mappedConflict = mapPrismaConflict(error);
  if (mappedConflict) {
    return mappedConflict;
  }
  return new ClassDomainError('INTERNAL_ERROR');
}

export function toClassActionFailure(error: unknown): ClassActionResult<never> {
  const safeError = toSafeClassDomainError(error);
  return {
    success: false,
    errorCode: safeError.code,
    ...(safeError.fieldErrors ? { fieldErrors: safeError.fieldErrors } : {}),
  };
}
