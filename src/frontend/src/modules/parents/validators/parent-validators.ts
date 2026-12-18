import { z } from 'zod';
import { PARENT_INVITATION_MODES } from '../contracts/parent-contract';
import { ParentDomainError } from '../lib/errors';

export const IssueParentInviteSchema = z
  .object({
    enrollmentId: z.string().trim().min(1, 'ENROLLMENT_ID_REQUIRED'),
    mode: z.enum(PARENT_INVITATION_MODES),
    recipientEmail: z
      .string()
      .trim()
      .email('INVALID_EMAIL')
      .nullable()
      .optional(),
    relationshipLabel: z.string().trim().min(1).max(60).nullable().optional(),
    expiresInDays: z.number().int().min(1).max(30).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.mode === 'DIRECT_INVITE' && !data.recipientEmail) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['recipientEmail'],
        message: 'RECIPIENT_EMAIL_REQUIRED_FOR_DIRECT_INVITE',
      });
    }
  });

export const RedeemParentInviteSchema = z.object({
  tokenOrCode: z.string().trim().min(1, 'TOKEN_OR_CODE_REQUIRED').max(256),
  relationshipLabel: z.string().trim().min(1).max(60).nullable().optional(),
});

export const SubmitParentLinkRequestSchema = z.object({
  linkCode: z.string().trim().min(4, 'LINK_CODE_REQUIRED').max(64),
  relationshipLabel: z.string().trim().min(1).max(60).nullable().optional(),
  message: z.string().trim().max(500).nullable().optional(),
});

export const ResolveParentLinkRequestSchema = z.object({
  action: z.enum(['APPROVE', 'REJECT']),
  responseNote: z.string().trim().max(500).nullable().optional(),
});

export const CreateParentLeaveRequestSchema = z.object({
  parentLinkId: z.string().trim().min(1, 'PARENT_LINK_ID_REQUIRED'),
  lessonId: z.string().trim().min(1, 'LESSON_ID_REQUIRED'),
  reason: z.string().trim().min(1, 'LEAVE_REASON_REQUIRED').max(1000),
  requestMakeup: z.boolean().optional(),
  preferredMakeupTimeNote: z.string().trim().max(300).nullable().optional(),
});

export const ResolveParentLeaveRequestSchema = z.object({
  action: z.enum(['APPROVE_EXCUSED', 'REJECT']),
  tutorResponseNote: z.string().trim().max(500).nullable().optional(),
});

export const CreateParentRescheduleApiSchema = z.object({
  parentLinkId: z.string().trim().min(1, 'PARENT_LINK_ID_REQUIRED'),
  lessonId: z.string().trim().min(1, 'LESSON_ID_REQUIRED'),
  proposedStartAt: z.string().trim().min(1, 'PROPOSED_START_REQUIRED'),
  proposedEndAt: z.string().trim().min(1, 'PROPOSED_END_REQUIRED'),
  reason: z.string().trim().min(1, 'REASON_REQUIRED').max(1000),
});

export const CreateParentPedagogicalNoteSchema = z.object({
  parentLinkId: z.string().trim().min(1, 'PARENT_LINK_ID_REQUIRED'),
  category: z.enum(['GOAL_DISCUSSION', 'TEACHING_FEEDBACK']),
  goalId: z.string().trim().min(1).nullable().optional(),
  lessonId: z.string().trim().min(1).nullable().optional(),
  content: z.string().trim().min(1, 'NOTE_CONTENT_REQUIRED').max(3000),
});

export const ReplyParentPedagogicalNoteSchema = z.object({
  tutorReply: z.string().trim().min(1, 'REPLY_REQUIRED').max(3000),
});

export const AcknowledgeParentReportSchema = z.object({
  parentLinkId: z.string().trim().min(1, 'PARENT_LINK_ID_REQUIRED'),
  reportVersionId: z.string().trim().min(1, 'REPORT_VERSION_ID_REQUIRED'),
  comment: z.string().trim().max(1000).nullable().optional(),
});

export function assertParentZod<T>(schema: z.ZodType<T>, input: unknown): T {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Partial<Record<string, string>> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.length > 0 ? issue.path.join('.') : '_root';
      if (!fieldErrors[key]) {
        fieldErrors[key] = issue.message;
      }
    }
    throw new ParentDomainError('VALIDATION_ERROR', fieldErrors);
  }
  return parsed.data;
}
