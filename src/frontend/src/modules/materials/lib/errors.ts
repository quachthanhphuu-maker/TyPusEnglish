import { FileStorageDomainError } from '@/modules/files/contracts/file-errors';
import type { MaterialActionResult, MaterialErrorCode } from '../contracts/material-contract';

export const MATERIAL_ERROR_HTTP_STATUS: Record<MaterialErrorCode, number> = {
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  VALIDATION_ERROR: 400,
  FOLDER_NOT_FOUND: 404,
  ALREADY_SHARED: 409,
  SHARE_NOT_FOUND: 404,
  ATTACHMENT_NOT_FOUND: 404,
  UNSUPPORTED_FILE_TYPE: 415,
  FILE_SIGNATURE_MISMATCH: 400,
  FILE_TOO_LARGE: 413,
  STORAGE_QUOTA_EXCEEDED: 413,
  FILE_UNVERIFIED: 403,
  RATE_LIMITED: 429,
  INTERNAL_ERROR: 500,
};

export class MaterialDomainError extends Error {
  readonly code: MaterialErrorCode;
  readonly httpStatus: number;
  readonly fieldErrors?: Partial<Record<string, string>>;

  constructor(
    code: MaterialErrorCode,
    fieldErrors?: Partial<Record<string, string>>,
  ) {
    super(code);
    this.name = 'MaterialDomainError';
    this.code = code;
    this.httpStatus = MATERIAL_ERROR_HTTP_STATUS[code];
    this.fieldErrors = fieldErrors;
  }
}

interface PrismaLikeKnownError {
  code?: string;
  meta?: { target?: unknown };
}

function mapPrismaConflict(error: unknown): MaterialDomainError | null {
  if (!error || typeof error !== 'object') return null;
  const prismaError = error as PrismaLikeKnownError;
  if (prismaError.code === 'P2002') {
    return new MaterialDomainError('ALREADY_SHARED');
  }
  return null;
}

export function toSafeMaterialDomainError(error: unknown): MaterialDomainError {
  if (error instanceof MaterialDomainError) {
    return error;
  }
  if (error instanceof FileStorageDomainError) {
    return new MaterialDomainError(error.code, error.fieldErrors);
  }
  const mapped = mapPrismaConflict(error);
  if (mapped) {
    return mapped;
  }
  return new MaterialDomainError('INTERNAL_ERROR');
}

export function toMaterialActionFailure(error: unknown): MaterialActionResult<never> {
  const safeError = toSafeMaterialDomainError(error);
  return {
    success: false,
    errorCode: safeError.code,
    ...(safeError.fieldErrors ? { fieldErrors: safeError.fieldErrors } : {}),
  };
}
