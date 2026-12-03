import { z } from 'zod';
import {
  MATERIAL_SHARE_TARGET_TYPES,
  MATERIAL_TYPES,
} from '../contracts/material-contract';
import { MaterialDomainError } from '../lib/errors';

const SUBJECT_CODES = [
  'ENGLISH',
  'MATH',
  'PHYSICS',
  'CHEMISTRY',
  'LITERATURE',
  'SCIENCE',
  'OTHER',
] as const;

const PROFICIENCY_LEVELS = [
  'UNSPECIFIED',
  'FOUNDATION',
  'BEGINNER',
  'ELEMENTARY',
  'PRE_INTERMEDIATE',
  'INTERMEDIATE',
  'UPPER_INTERMEDIATE',
  'ADVANCED',
  'EXAM_PREP',
] as const;

const CONTROL_CHARS_RE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;

function hasNoControlChars(value: string): boolean {
  return !CONTROL_CHARS_RE.test(value);
}

export const CreateFolderSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'NAME_REQUIRED')
    .max(100, 'NAME_TOO_LONG')
    .refine(hasNoControlChars, 'INVALID_NAME'),
  parentId: z.string().trim().min(1).nullable().optional(),
});

export const UpdateFolderSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'NAME_REQUIRED')
    .max(100, 'NAME_TOO_LONG')
    .refine(hasNoControlChars, 'INVALID_NAME'),
  parentId: z.string().trim().min(1).nullable().optional(),
});

export const CreateMaterialSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'TITLE_REQUIRED')
    .max(255, 'TITLE_TOO_LONG')
    .refine(hasNoControlChars, 'INVALID_TITLE'),
  description: z.string().max(5000, 'DESCRIPTION_TOO_LONG').nullable().optional(),
  materialType: z.enum(MATERIAL_TYPES),
  subjectCode: z.enum(SUBJECT_CODES).optional().default('ENGLISH'),
  gradeLevel: z.string().trim().max(50).optional().default('ALL'),
  proficiencyLevel: z.enum(PROFICIENCY_LEVELS).optional().default('UNSPECIFIED'),
  tags: z.array(z.string().trim().max(50)).max(20).optional().default([]),
  attachmentId: z.string().trim().min(1).nullable().optional(),
  fileUrl: z.string().trim().max(2048).nullable().optional(),
  fileName: z.string().trim().max(255).nullable().optional(),
  fileSize: z.number().int().nonnegative().nullable().optional(),
  mimeType: z.string().trim().max(120).nullable().optional(),
  folderId: z.string().trim().min(1).nullable().optional(),
  isFavorite: z.boolean().optional().default(false),
  metadata: z.record(z.string(), z.unknown()).nullable().optional(),
});

export const UpdateMaterialSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'TITLE_REQUIRED')
    .max(255, 'TITLE_TOO_LONG')
    .refine(hasNoControlChars, 'INVALID_TITLE')
    .optional(),
  description: z.string().max(5000, 'DESCRIPTION_TOO_LONG').nullable().optional(),
  subjectCode: z.enum(SUBJECT_CODES).optional(),
  gradeLevel: z.string().trim().max(50).optional(),
  proficiencyLevel: z.enum(PROFICIENCY_LEVELS).optional(),
  tags: z.array(z.string().trim().max(50)).max(20).optional(),
  attachmentId: z.string().trim().min(1).nullable().optional(),
  folderId: z.string().trim().min(1).nullable().optional(),
  isFavorite: z.boolean().optional(),
  metadata: z.record(z.string(), z.unknown()).nullable().optional(),
});

export const ShareMaterialSchema = z.object({
  materialId: z.string().trim().min(1, 'MATERIAL_ID_REQUIRED'),
  targetType: z.enum(MATERIAL_SHARE_TARGET_TYPES),
  targetId: z.string().trim().min(1, 'TARGET_ID_REQUIRED'),
});

export const CreateFlashcardSetSchema = z.object({
  materialId: z.string().trim().optional(),
  title: z
    .string()
    .trim()
    .min(1, 'TITLE_REQUIRED')
    .max(255, 'TITLE_TOO_LONG')
    .refine(hasNoControlChars, 'INVALID_TITLE'),
  description: z.string().max(2000).nullable().optional(),
  cards: z
    .array(
      z.object({
        term: z.string().trim().min(1, 'TERM_REQUIRED').max(255),
        definition: z.string().trim().min(1, 'DEFINITION_REQUIRED').max(2000),
        phonetic: z.string().trim().max(100).nullable().optional(),
        example: z.string().trim().max(2000).nullable().optional(),
        audioUrl: z.string().trim().max(2048).nullable().optional(),
        orderIndex: z.number().int().optional(),
      }),
    )
    .min(1, 'AT_LEAST_ONE_CARD_REQUIRED'),
});

const TimelineStageSchema = z.object({
  name: z.string().trim().min(1).max(100),
  durationMinutes: z.number().int().positive().max(300),
  description: z.string().max(1000),
});

export const CreateLessonPlanSchema = z.object({
  classId: z.string().trim().min(1).nullable().optional(),
  title: z
    .string()
    .trim()
    .min(1, 'TITLE_REQUIRED')
    .max(255, 'TITLE_TOO_LONG')
    .refine(hasNoControlChars, 'INVALID_TITLE'),
  topic: z
    .string()
    .trim()
    .max(255, 'TOPIC_TOO_LONG')
    .refine(hasNoControlChars, 'INVALID_TOPIC')
    .nullable()
    .optional(),
  subjectCode: z.enum(SUBJECT_CODES).optional().default('ENGLISH'),
  gradeLevel: z.string().trim().max(50).optional().default('ALL'),
  durationMinutes: z.number().int().positive().max(600).optional().default(60),
  objectives: z.array(z.string().trim().max(255)).optional().default([]),
  timelineStages: z.array(TimelineStageSchema).optional().default([]),
  attachedMaterialIds: z.array(z.string().trim().min(1)).optional().default([]),
  notes: z.string().max(5000).nullable().optional(),
});

export const UpdateLessonPlanSchema = z.object({
  classId: z.string().trim().min(1).nullable().optional(),
  title: z
    .string()
    .trim()
    .min(1, 'TITLE_REQUIRED')
    .max(255, 'TITLE_TOO_LONG')
    .refine(hasNoControlChars, 'INVALID_TITLE')
    .optional(),
  topic: z
    .string()
    .trim()
    .max(255, 'TOPIC_TOO_LONG')
    .refine(hasNoControlChars, 'INVALID_TOPIC')
    .nullable()
    .optional(),
  subjectCode: z.enum(SUBJECT_CODES).optional(),
  gradeLevel: z.string().trim().max(50).optional(),
  durationMinutes: z.number().int().positive().max(600).optional(),
  objectives: z.array(z.string().trim().max(255)).optional(),
  timelineStages: z.array(TimelineStageSchema).optional(),
  attachedMaterialIds: z.array(z.string().trim().min(1)).optional(),
  notes: z.string().max(5000).nullable().optional(),
});

export function parseOrThrow<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of result.error.issues) {
      const field = issue.path.join('.') || 'root';
      if (!fieldErrors[field]) {
        fieldErrors[field] = issue.message;
      }
    }
    throw new MaterialDomainError('VALIDATION_ERROR', fieldErrors);
  }
  return result.data;
}
