import type {
  ProficiencyLevel,
  SubjectCode,
} from '@/modules/classes/contracts/class-contract';
import type { AttachmentDTO } from '@/modules/files/contracts/file-contract';

export type { ProficiencyLevel, SubjectCode };

export const MATERIAL_TYPES = [
  'DOCUMENT',
  'IMAGE',
  'AUDIO',
  'FLASHCARD_SET',
  'LESSON_PLAN',
  'WORKSHEET',
] as const;
export type MaterialType = (typeof MATERIAL_TYPES)[number];

export const MATERIAL_SHARE_TARGET_TYPES = ['CLASS', 'STUDENT'] as const;
export type MaterialShareTargetType = (typeof MATERIAL_SHARE_TARGET_TYPES)[number];

export type MaterialErrorCode =
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'VALIDATION_ERROR'
  | 'FOLDER_NOT_FOUND'
  | 'ALREADY_SHARED'
  | 'SHARE_NOT_FOUND'
  | 'ATTACHMENT_NOT_FOUND'
  | 'UNSUPPORTED_FILE_TYPE'
  | 'FILE_SIGNATURE_MISMATCH'
  | 'FILE_TOO_LARGE'
  | 'STORAGE_QUOTA_EXCEEDED'
  | 'FILE_UNVERIFIED'
  | 'RATE_LIMITED'
  | 'INTERNAL_ERROR';

export type MaterialActionResult<T> =
  | { success: true; data: T }
  | {
      success: false;
      errorCode: MaterialErrorCode;
      fieldErrors?: Partial<Record<string, string>>;
    };

export interface AudioTranscriptSegmentDTO {
  startTime: number; // seconds
  endTime: number; // seconds
  text: string;
}

export interface AudioMetadataDTO {
  durationSeconds?: number;
  transcripts?: AudioTranscriptSegmentDTO[];
  loopPoints?: { a: number; b: number } | null;
}

export interface MaterialSummaryDTO {
  id: string;
  title: string;
  description: string | null;
  materialType: MaterialType;
  subjectCode: SubjectCode;
  gradeLevel: string;
  proficiencyLevel: ProficiencyLevel;
  tags: string[];
  attachmentId?: string | null;
  fileUrl: string | null;
  downloadUrl?: string | null;
  previewUrl?: string | null;
  fileName: string | null;
  fileSize: number | null;
  mimeType: string | null;
  isFavorite: boolean;
  folderId: string | null;
  folderName?: string | null;
  shareCount: number;
  viewCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface MaterialShareDTO {
  id: string;
  materialId: string;
  targetType: MaterialShareTargetType;
  targetId: string; // classId or studentProfileId
  targetName: string;
  sharedAt: string;
  revokedAt: string | null;
}

export interface MaterialViewLogDTO {
  id: string;
  materialId: string;
  viewerUserId: string;
  viewerName: string;
  studentProfileId: string | null;
  viewedAt: string;
}

export interface FlashcardItemDTO {
  id: string;
  term: string;
  definition: string;
  phonetic?: string | null;
  example?: string | null;
  audioUrl?: string | null;
  orderIndex: number;
}

export interface FlashcardSetDTO {
  id: string;
  materialId: string;
  title: string;
  description: string | null;
  cards: FlashcardItemDTO[];
}

export interface TimelineStageDTO {
  name: string;
  durationMinutes: number;
  description: string;
}

export interface LessonPlanDTO {
  id: string;
  classId?: string | null;
  title: string;
  topic?: string | null;
  subjectCode: SubjectCode;
  gradeLevel: string;
  durationMinutes: number;
  objectives: string[];
  timelineStages: TimelineStageDTO[];
  attachedMaterialIds: string[];
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

/**
 * Tutor-only Material detail DTO (includes share targets and student view logs).
 */
export interface MaterialDetailDTO extends MaterialSummaryDTO {
  shares: MaterialShareDTO[];
  viewLogs: MaterialViewLogDTO[];
  flashcardSet?: FlashcardSetDTO | null;
  audioMetadata?: AudioMetadataDTO | null;
  attachment?: AttachmentDTO | null;
}

/**
 * Student-facing redacted Material detail DTO.
 * Strictly omits tutor folder structure, share targets, and other students' viewLogs.
 */
export interface StudentMaterialDetailDTO {
  id: string;
  title: string;
  description: string | null;
  materialType: MaterialType;
  subjectCode: SubjectCode;
  gradeLevel: string;
  proficiencyLevel: ProficiencyLevel;
  tags: string[];
  fileName: string | null;
  fileSize: number | null;
  mimeType: string | null;
  downloadUrl: string | null;
  previewUrl: string | null;
  flashcardSet: FlashcardSetDTO | null;
  audioMetadata: AudioMetadataDTO | null;
  createdAt: string;
  updatedAt: string;
}

export interface MaterialFolderDTO {
  id: string;
  name: string;
  parentId: string | null;
  materialCount: number;
  subfolders?: MaterialFolderDTO[];
  createdAt: string;
  updatedAt: string;
}

export interface DictionaryEntryDTO {
  word: string;
  phonetic?: string;
  partOfSpeech: string;
  definitionVi: string;
  definitionEn: string;
  examples: string[];
}

/**
 * Cross-module bridge DTO used by Module 04 (Assessments) when attaching
 * Tutor-owned Materials (03-012, 04-014, 04-017, 04-018) to AssignmentVersions.
 */
export interface MaterialAttachmentBridgeDTO {
  id: string;
  ownerTutorId: string;
  title: string;
  description: string | null;
  materialType: MaterialType;
  mimeType: string | null;
  fileName: string | null;
  fileSize: number | null;
  attachmentId: string | null;
  flashcardSet: FlashcardSetDTO | null;
  audioMetadata: AudioMetadataDTO | null;
}

// === Inputs ===
export interface CreateMaterialInput {
  title: string;
  description?: string | null;
  materialType: MaterialType;
  subjectCode?: SubjectCode;
  gradeLevel?: string;
  proficiencyLevel?: ProficiencyLevel;
  tags?: string[];
  attachmentId?: string | null;
  fileUrl?: string | null;
  fileName?: string | null;
  fileSize?: number | null;
  mimeType?: string | null;
  folderId?: string | null;
  isFavorite?: boolean;
  metadata?: Record<string, unknown> | null;
}

export interface UpdateMaterialInput {
  title?: string;
  description?: string | null;
  subjectCode?: SubjectCode;
  gradeLevel?: string;
  proficiencyLevel?: ProficiencyLevel;
  tags?: string[];
  attachmentId?: string | null;
  folderId?: string | null;
  isFavorite?: boolean;
  metadata?: Record<string, unknown> | null;
}

export interface ListMaterialsFilter {
  folderId?: string | null;
  materialType?: MaterialType | 'ALL';
  subjectCode?: SubjectCode | 'ALL';
  proficiencyLevel?: ProficiencyLevel | 'ALL';
  gradeLevel?: string;
  isFavorite?: boolean;
  search?: string;
  tag?: string;
  limit?: number;
  cursor?: string;
}

export interface CreateFolderInput {
  name: string;
  parentId?: string | null;
}

export interface UpdateFolderInput {
  name: string;
  parentId?: string | null;
}

export interface ShareMaterialInput {
  materialId: string;
  targetType: MaterialShareTargetType;
  targetId: string; // classId or studentProfileId
}

export interface CreateFlashcardSetInput {
  materialId?: string;
  title: string;
  description?: string | null;
  cards: Array<{
    term: string;
    definition: string;
    phonetic?: string | null;
    example?: string | null;
    audioUrl?: string | null;
    orderIndex?: number;
  }>;
}

export interface CreateLessonPlanInput {
  classId?: string | null;
  title: string;
  topic?: string | null;
  subjectCode?: SubjectCode;
  gradeLevel?: string;
  durationMinutes?: number;
  objectives: string[];
  timelineStages?: TimelineStageDTO[];
  attachedMaterialIds?: string[];
  notes?: string | null;
}

export interface UpdateLessonPlanInput {
  classId?: string | null;
  title?: string;
  topic?: string | null;
  subjectCode?: SubjectCode;
  gradeLevel?: string;
  durationMinutes?: number;
  objectives?: string[];
  timelineStages?: TimelineStageDTO[];
  attachedMaterialIds?: string[];
  notes?: string | null;
}
