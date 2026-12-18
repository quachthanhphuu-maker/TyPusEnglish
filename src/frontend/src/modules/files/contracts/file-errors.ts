export type FileStorageErrorCode =
  | 'FORBIDDEN'
  | 'VALIDATION_ERROR'
  | 'ATTACHMENT_NOT_FOUND'
  | 'UNSUPPORTED_FILE_TYPE'
  | 'FILE_SIGNATURE_MISMATCH'
  | 'FILE_TOO_LARGE'
  | 'STORAGE_QUOTA_EXCEEDED'
  | 'FILE_UNVERIFIED'
  | 'INTERNAL_ERROR';

export const FILE_STORAGE_ERROR_HTTP_STATUS: Record<FileStorageErrorCode, number> = {
  FORBIDDEN: 403,
  VALIDATION_ERROR: 400,
  ATTACHMENT_NOT_FOUND: 404,
  UNSUPPORTED_FILE_TYPE: 415,
  FILE_SIGNATURE_MISMATCH: 400,
  FILE_TOO_LARGE: 413,
  STORAGE_QUOTA_EXCEEDED: 413,
  FILE_UNVERIFIED: 403,
  INTERNAL_ERROR: 500,
};

export class FileStorageDomainError extends Error {
  readonly code: FileStorageErrorCode;
  readonly httpStatus: number;
  readonly fieldErrors?: Partial<Record<string, string>>;

  constructor(
    code: FileStorageErrorCode,
    fieldErrors?: Partial<Record<string, string>>,
  ) {
    super(code);
    this.name = 'FileStorageDomainError';
    this.code = code;
    this.httpStatus = FILE_STORAGE_ERROR_HTTP_STATUS[code];
    this.fieldErrors = fieldErrors;
  }
}
