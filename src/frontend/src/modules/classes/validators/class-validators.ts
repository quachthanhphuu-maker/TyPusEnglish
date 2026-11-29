import { z } from 'zod';
import { normalizeEmail } from '@/modules/accounts/lib/email';
import {
  CLASS_STATUSES,
  CLASS_TYPES,
  PROFICIENCY_LEVELS,
  STUDENT_PROFILE_STATUSES,
  SUBJECT_CODES,
} from '../contracts/class-contract';
import { ClassDomainError } from '../lib/errors';
import { normalizeClassJoinCode } from '../lib/invitation-crypto';

const CONTROL_CHARS_RE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;
const SAFE_ID_RE = /^[A-Za-z0-9_-]{2,64}$/;
const PHONE_RE = /^[0-9+\-\s().]{6,20}$/;
const DIRECT_TOKEN_RE = /^[A-Za-z0-9_-]{16,128}$/;

function hasNoControlChars(value: string): boolean {
  return !CONTROL_CHARS_RE.test(value);
}

export function isValidIanaTimezone(tz: string): boolean {
  if (!tz || tz.length > 64 || !hasNoControlChars(tz)) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

function optionalTrimmedText(maxLen: number) {
  return z
    .union([z.string(), z.null()])
    .optional()
    .transform((val) => {
      if (val === undefined) return undefined;
      if (val === null) return null;
      const trimmed = val.trim();
      return trimmed.length === 0 ? null : trimmed;
    })
    .refine(
      (val) =>
        val === undefined ||
        val === null ||
        (val.length <= maxLen && hasNoControlChars(val)),
      { message: `MAX_${maxLen}` },
    );
}

function coercedIntWithDefault(min: number, max: number, defaultValue: number) {
  return z
    .preprocess(
      (val) => (val === undefined || val === null || val === '' ? defaultValue : val),
      z.coerce.number().int().min(min).max(max),
    );
}

export const ResourceIdSchema = z
  .string()
  .trim()
  .refine((val) => SAFE_ID_RE.test(val), { message: 'INVALID_ID' });

export const CreateClassSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'REQUIRED')
      .max(120, 'MAX_120')
      .refine(hasNoControlChars, 'INVALID_TEXT'),
    nameEn: optionalTrimmedText(120),
    subjectCode: z.enum(SUBJECT_CODES),
    customSubjectLabel: optionalTrimmedText(80),
    gradeLevel: z
      .string()
      .trim()
      .min(1, 'REQUIRED')
      .max(50, 'MAX_50')
      .refine(hasNoControlChars, 'INVALID_TEXT'),
    proficiencyLevel: z.enum(PROFICIENCY_LEVELS).optional().default('UNSPECIFIED'),
    proficiencyTag: optionalTrimmedText(40),
    classType: z.enum(CLASS_TYPES),
    maxStudents: z.number().int().optional(),
    timezone: z
      .string()
      .trim()
      .refine(isValidIanaTimezone, 'INVALID_TIMEZONE')
      .optional()
      .default('Asia/Ho_Chi_Minh'),
    description: optionalTrimmedText(2000),
  })
  .superRefine((data, ctx) => {
    if (data.subjectCode === 'OTHER' && !data.customSubjectLabel) {
      ctx.addIssue({
        code: 'custom',
        path: ['customSubjectLabel'],
        message: 'CUSTOM_SUBJECT_REQUIRED',
      });
    }
    if (data.classType === 'ONE_TO_ONE') {
      if (data.maxStudents !== undefined && data.maxStudents !== 1) {
        ctx.addIssue({
          code: 'custom',
          path: ['maxStudents'],
          message: 'ONE_TO_ONE_MUST_HAVE_MAX_1',
        });
      }
    } else if (
      data.maxStudents !== undefined &&
      (data.maxStudents < 2 || data.maxStudents > 50)
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['maxStudents'],
        message: 'SMALL_GROUP_CAPACITY_RANGE',
      });
    }
  })
  .transform((data) => ({
    ...data,
    nameEn: data.nameEn ?? null,
    customSubjectLabel:
      data.subjectCode === 'OTHER' ? (data.customSubjectLabel ?? null) : null,
    proficiencyTag: data.proficiencyTag ?? null,
    description: data.description ?? null,
    maxStudents: data.classType === 'ONE_TO_ONE' ? 1 : (data.maxStudents ?? 15),
  }));

export const UpdateClassSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'REQUIRED')
      .max(120, 'MAX_120')
      .refine(hasNoControlChars, 'INVALID_TEXT')
      .optional(),
    nameEn: optionalTrimmedText(120),
    subjectCode: z.enum(SUBJECT_CODES).optional(),
    customSubjectLabel: optionalTrimmedText(80),
    gradeLevel: z
      .string()
      .trim()
      .min(1, 'REQUIRED')
      .max(50, 'MAX_50')
      .refine(hasNoControlChars, 'INVALID_TEXT')
      .optional(),
    proficiencyLevel: z.enum(PROFICIENCY_LEVELS).optional(),
    proficiencyTag: optionalTrimmedText(40),
    classType: z.enum(CLASS_TYPES).optional(),
    maxStudents: z.number().int().min(1).max(50).optional(),
    timezone: z
      .string()
      .trim()
      .refine(isValidIanaTimezone, 'INVALID_TIMEZONE')
      .optional(),
    description: optionalTrimmedText(2000),
  })
  .superRefine((data, ctx) => {
    if (data.subjectCode === 'OTHER' && data.customSubjectLabel === null) {
      ctx.addIssue({
        code: 'custom',
        path: ['customSubjectLabel'],
        message: 'CUSTOM_SUBJECT_REQUIRED',
      });
    }
    if (
      data.classType === 'ONE_TO_ONE' &&
      data.maxStudents !== undefined &&
      data.maxStudents !== 1
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['maxStudents'],
        message: 'ONE_TO_ONE_MUST_HAVE_MAX_1',
      });
    }
    if (
      data.classType === 'SMALL_GROUP' &&
      data.maxStudents !== undefined &&
      (data.maxStudents < 2 || data.maxStudents > 50)
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['maxStudents'],
        message: 'SMALL_GROUP_CAPACITY_RANGE',
      });
    }
  });

export const ListTutorClassesFilterSchema = z.object({
  status: z.enum([...CLASS_STATUSES, 'ALL']).optional().default('ACTIVE'),
  classType: z.enum(CLASS_TYPES).optional(),
  subjectCode: z.enum(SUBJECT_CODES).optional(),
  proficiencyLevel: z.enum(PROFICIENCY_LEVELS).optional(),
  gradeLevel: z.string().trim().max(50).optional(),
  search: z.string().trim().max(100).optional(),
  cursor: ResourceIdSchema.optional(),
  limit: coercedIntWithDefault(1, 50, 20),
});

const BaseStudentProfileFields = {
  fullName: z
    .string()
    .trim()
    .min(1, 'REQUIRED')
    .max(120, 'MAX_120')
    .refine(hasNoControlChars, 'INVALID_TEXT'),
  displayName: optionalTrimmedText(60),
  contactEmail: z
    .union([z.string(), z.null()])
    .optional()
    .transform((val, ctx) => {
      if (val === undefined) return undefined;
      if (val === null || val.trim() === '') return null;
      const normalized = normalizeEmail(val);
      if (!normalized) {
        ctx.addIssue({ code: 'custom', message: 'INVALID_EMAIL' });
        return z.NEVER;
      }
      return normalized;
    }),
  contactPhone: z
    .union([z.string(), z.null()])
    .optional()
    .transform((val, ctx) => {
      if (val === undefined) return undefined;
      if (val === null || val.trim() === '') return null;
      const trimmed = val.trim();
      if (!PHONE_RE.test(trimmed)) {
        ctx.addIssue({ code: 'custom', message: 'INVALID_PHONE' });
        return z.NEVER;
      }
      return trimmed;
    }),
  gradeLevel: optionalTrimmedText(50),
  proficiencyLevel: z.enum(PROFICIENCY_LEVELS).optional().default('UNSPECIFIED'),
  proficiencyTag: optionalTrimmedText(40),
  learningGoals: optionalTrimmedText(2000),
  tutorNotes: optionalTrimmedText(5000),
};

export const CreateStudentProfileSchema = z
  .object({
    ...BaseStudentProfileFields,
    initialClassId: z
      .union([ResourceIdSchema, z.null()])
      .optional()
      .transform((val) => val ?? null),
  })
  .transform((data) => ({
    ...data,
    displayName: data.displayName ?? null,
    contactEmail: data.contactEmail ?? null,
    contactPhone: data.contactPhone ?? null,
    gradeLevel: data.gradeLevel ?? null,
    proficiencyTag: data.proficiencyTag ?? null,
    learningGoals: data.learningGoals ?? null,
    tutorNotes: data.tutorNotes ?? null,
  }));

export const UpdateStudentProfileSchema = z.object({
  fullName: BaseStudentProfileFields.fullName.optional(),
  displayName: BaseStudentProfileFields.displayName,
  contactEmail: BaseStudentProfileFields.contactEmail,
  contactPhone: BaseStudentProfileFields.contactPhone,
  gradeLevel: BaseStudentProfileFields.gradeLevel,
  proficiencyLevel: z.enum(PROFICIENCY_LEVELS).optional(),
  proficiencyTag: BaseStudentProfileFields.proficiencyTag,
  learningGoals: BaseStudentProfileFields.learningGoals,
  tutorNotes: BaseStudentProfileFields.tutorNotes,
  status: z.enum(STUDENT_PROFILE_STATUSES).optional(),
});

export const ListTutorStudentsFilterSchema = z.object({
  status: z.enum([...STUDENT_PROFILE_STATUSES, 'ALL']).optional().default('ACTIVE'),
  hasAccount: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .optional()
    .transform((v) => (v === undefined ? undefined : typeof v === 'boolean' ? v : v === 'true')),
  proficiencyLevel: z.enum(PROFICIENCY_LEVELS).optional(),
  gradeLevel: z.string().trim().max(50).optional(),
  classId: ResourceIdSchema.optional(),
  excludeClassId: ResourceIdSchema.optional(),
  search: z.string().trim().max(100).optional(),
  cursor: ResourceIdSchema.optional(),
  limit: coercedIntWithDefault(1, 50, 20),
});

export const EnrollStudentSchema = z
  .object({
    studentProfileId: ResourceIdSchema.optional(),
    newStudent: z.object(BaseStudentProfileFields).optional(),
  })
  .superRefine((data, ctx) => {
    const hasExisting = Boolean(data.studentProfileId);
    const hasNew = Boolean(data.newStudent);
    if (hasExisting === hasNew) {
      ctx.addIssue({
        code: 'custom',
        path: ['studentProfileId'],
        message: 'PROVIDE_EITHER_EXISTING_OR_NEW_STUDENT',
      });
    }
  });

export const RemoveEnrollmentSchema = z.object({
  reason: optionalTrimmedText(300),
});

export const IssueDirectInviteSchema = z.object({
  recipientEmail: z.string().transform((val, ctx) => {
    const normalized = normalizeEmail(val);
    if (!normalized) {
      ctx.addIssue({ code: 'custom', message: 'INVALID_EMAIL' });
      return z.NEVER;
    }
    return normalized;
  }),
  targetProfileId: z
    .union([ResourceIdSchema, z.null()])
    .optional()
    .transform((val) => val ?? null),
  locale: z.enum(['vi', 'en']).optional().default('vi'),
  expiresInDays: coercedIntWithDefault(1, 30, 7),
});

export const RotateClassCodeSchema = z.object({
  maxUses: coercedIntWithDefault(1, 50, 30),
  expiresInDays: coercedIntWithDefault(1, 30, 14),
});

export const RedeemDirectInviteSchema = z.object({
  token: z
    .string()
    .trim()
    .refine((val) => DIRECT_TOKEN_RE.test(val), { message: 'INVALID_TOKEN' }),
});

export const SubmitClassCodeJoinSchema = z.object({
  code: z.string().transform((val, ctx) => {
    const normalized = normalizeClassJoinCode(val);
    if (!normalized) {
      ctx.addIssue({ code: 'custom', message: 'INVALID_CLASS_CODE' });
      return z.NEVER;
    }
    return normalized;
  }),
  studentNote: optionalTrimmedText(300),
});

export const ResolveJoinRequestSchema = z
  .object({
    decision: z.enum(['APPROVE', 'REJECT']),
    linkToProfileId: z
      .union([ResourceIdSchema, z.null()])
      .optional()
      .transform((val) => val ?? null),
  })
  .superRefine((data, ctx) => {
    if (data.decision === 'REJECT' && data.linkToProfileId) {
      ctx.addIssue({
        code: 'custom',
        path: ['linkToProfileId'],
        message: 'LINK_PROFILE_ONLY_ON_APPROVE',
      });
    }
  });

export const ListStudentClassesFilterSchema = z.object({
  includeArchived: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .optional()
    .default(false)
    .transform((v) => (typeof v === 'boolean' ? v : v === 'true')),
});

export function parseClassInput<T>(schema: z.ZodType<T>, rawInput: unknown): T {
  const parsed = schema.safeParse(rawInput);
  if (!parsed.success) {
    const fieldErrors: Partial<Record<string, string>> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.length > 0 ? issue.path.join('.') : '_root';
      if (!fieldErrors[key]) {
        fieldErrors[key] = issue.message;
      }
    }
    throw new ClassDomainError('VALIDATION_ERROR', fieldErrors);
  }
  return parsed.data;
}
