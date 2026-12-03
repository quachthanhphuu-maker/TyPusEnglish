export const ATTACHMENT_OWNER_SCOPES = [
  'MATERIAL',
  'ASSIGNMENT_VERSION',
  'SUBMISSION',
] as const;
export type AttachmentOwnerScope = (typeof ATTACHMENT_OWNER_SCOPES)[number];

export const ATTACHMENT_SCAN_STATUSES = [
  'PENDING',
  'VERIFIED',
  'REJECTED',
] as const;
export type AttachmentScanStatus = (typeof ATTACHMENT_SCAN_STATUSES)[number];

export const SUBMISSION_ALLOWED_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
] as const;

export const SPEAKING_AUDIO_ALLOWED_MIME_TYPES = [
  'audio/webm',
  'audio/mpeg',
  'audio/mp4',
  'audio/x-m4a',
  'audio/wav',
  'audio/ogg',
] as const;

export const TUTOR_MATERIAL_ALLOWED_MIME_TYPES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'audio/mpeg',
  'audio/wav',
  'audio/mp4',
  'audio/x-m4a',
  'audio/webm',
  'audio/ogg',
] as const;

export const FILE_UPLOAD_LIMITS = {
  SUBMISSION_MAX_FILE_BYTES: 10 * 1024 * 1024, // 10 MB per PRD §6
  SUBMISSION_MAX_FILES: 5, // 5 files per submission per PRD §6
  SPEAKING_AUDIO_MAX_BYTES: 15 * 1024 * 1024, // 15 MB for Speaking recording (04-015)
  TUTOR_MATERIAL_MAX_BYTES: 25 * 1024 * 1024, // 25 MB for Tutor Materials & Assignment sheets
  USER_DAILY_UPLOAD_QUOTA_BYTES: 100 * 1024 * 1024, // 100 MB/day per SECURITY.md §3
  USER_TOTAL_STORAGE_QUOTA_BYTES: 500 * 1024 * 1024, // 500 MB total per SECURITY.md §3
} as const;

export type FileErrorCode =
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'ATTACHMENT_NOT_FOUND'
  | 'UNSUPPORTED_FILE_TYPE'
  | 'FILE_SIGNATURE_MISMATCH'
  | 'FILE_TOO_LARGE'
  | 'TOO_MANY_FILES'
  | 'STORAGE_QUOTA_EXCEEDED'
  | 'FILE_UNVERIFIED'
  | 'RATE_LIMITED'
  | 'INTERNAL_ERROR';

export interface AttachmentDTO {
  id: string;
  fileName: string;
  detectedMimeType: string;
  sizeBytes: number;
  checksumSha256: string;
  status: AttachmentScanStatus;
  downloadUrl: string;
  createdAt: string;
}

export interface StoragePutInput {
  objectKey: string;
  body: Buffer | Uint8Array;
  contentType: string;
}

export interface StorageObjectMetadata {
  objectKey: string;
  sizeBytes: number;
}

export interface IPrivateStorageProvider {
  readonly driverName: 'local-private' | 's3-private';
  putObject(input: StoragePutInput): Promise<StorageObjectMetadata>;
  readObject(objectKey: string): Promise<Buffer>;
  deleteObject(objectKey: string): Promise<void>;
}
