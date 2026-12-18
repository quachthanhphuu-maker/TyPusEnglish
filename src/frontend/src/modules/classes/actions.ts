'use server';

import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import {
  createAuthRequestContext,
  runWithAuthRequestContext,
} from '@/lib/request-context';
import type {
  ClassActionResult,
  ClassInviteLinkDTO,
  ClassJoinRequestResolutionDTO,
  CreateClassInput,
  CreateStudentProfileInput,
  EnrollmentMemberDTO,
  EnrollStudentInput,
  IssueDirectInviteInput,
  IssuedClassCodeDTO,
  IssuedDirectInviteDTO,
  RedeemedInvitationResultDTO,
  ResolveJoinRequestInput,
  RotateClassCodeInput,
  SubmitClassCodeJoinInput,
  SubmittedJoinRequestDTO,
  TutorClassDetailDTO,
  TutorStudentProfileDTO,
  UpdateClassInput,
  UpdateStudentProfileInput,
} from './contracts/class-contract';
import { toClassActionFailure } from './lib/errors';
import {
  requireAuthenticatedActor,
  requireTutorActor,
} from './services/actor-context';
import {
  archiveTutorClass,
  createTutorClass,
  restoreTutorClass,
  updateTutorClass,
} from './services/class-service';
import {
  enrollStudentInClass,
  removeStudentFromClass,
} from './services/enrollment-service';
import {
  getOrCreateClassInviteLink,
  issueDirectStudentInvite,
  joinClassByCode,
  redeemDirectStudentInvite,
  resolveTutorClassJoinRequest,
  revokeClassInvitation,
  rotateClassJoinCode,
  submitClassCodeJoinRequest,
} from './services/invitation-service';
import {
  createManualStudentProfile,
  updateTutorStudentProfile,
} from './services/student-profile-service';

async function executeClassAction<T>(
  operation: () => Promise<T>,
  pathsToRevalidate: string[] = [],
): Promise<ClassActionResult<T>> {
  let requestHeaders: Headers;
  try {
    requestHeaders = headers();
  } catch {
    requestHeaders = new Headers();
  }

  const context = createAuthRequestContext(requestHeaders);
  try {
    const data = await runWithAuthRequestContext(context, operation);
    for (const path of pathsToRevalidate) {
      try {
        if (path.includes('[')) {
          revalidatePath(path, 'page');
        } else {
          revalidatePath(path);
        }
      } catch {
        // Ignore revalidatePath no-op in isolated non-Next test runtimes.
      }
    }
    return { success: true, data };
  } catch (error) {
    return toClassActionFailure(error);
  }
}

export async function createClassAction(
  input: CreateClassInput,
): Promise<ClassActionResult<TutorClassDetailDTO>> {
  return executeClassAction(
    async () => {
      const actor = await requireTutorActor();
      return createTutorClass(actor, input);
    },
    ['/vi/tutor', '/en/tutor', '/vi/tutor/classes', '/en/tutor/classes'],
  );
}

export async function updateClassAction(
  classId: string,
  input: UpdateClassInput,
): Promise<ClassActionResult<TutorClassDetailDTO>> {
  return executeClassAction(
    async () => {
      const actor = await requireTutorActor();
      return updateTutorClass(actor, classId, input);
    },
    [
      '/vi/tutor',
      '/en/tutor',
      '/vi/tutor/classes',
      '/en/tutor/classes',
      '/vi/student/classes',
      '/en/student/classes',
    ],
  );
}

export async function archiveClassAction(
  classId: string,
): Promise<ClassActionResult<TutorClassDetailDTO>> {
  return executeClassAction(
    async () => {
      const actor = await requireTutorActor();
      return archiveTutorClass(actor, classId);
    },
    [
      '/vi/tutor',
      '/en/tutor',
      '/vi/tutor/classes',
      '/en/tutor/classes',
      '/vi/student/classes',
      '/en/student/classes',
    ],
  );
}

export async function restoreClassAction(
  classId: string,
): Promise<ClassActionResult<TutorClassDetailDTO>> {
  return executeClassAction(
    async () => {
      const actor = await requireTutorActor();
      return restoreTutorClass(actor, classId);
    },
    ['/vi/tutor', '/en/tutor', '/vi/tutor/classes', '/en/tutor/classes'],
  );
}

export async function createStudentProfileAction(
  input: CreateStudentProfileInput,
): Promise<ClassActionResult<TutorStudentProfileDTO>> {
  return executeClassAction(
    async () => {
      const actor = await requireTutorActor();
      return createManualStudentProfile(actor, input);
    },
    ['/vi/tutor', '/en/tutor', '/vi/tutor/classes', '/en/tutor/classes'],
  );
}

export async function updateStudentProfileAction(
  profileId: string,
  input: UpdateStudentProfileInput,
): Promise<ClassActionResult<TutorStudentProfileDTO>> {
  return executeClassAction(
    async () => {
      const actor = await requireTutorActor();
      return updateTutorStudentProfile(actor, profileId, input);
    },
    ['/vi/tutor/classes', '/en/tutor/classes'],
  );
}

export async function enrollStudentInClassAction(
  classId: string,
  input: EnrollStudentInput,
): Promise<ClassActionResult<EnrollmentMemberDTO>> {
  return executeClassAction(
    async () => {
      const actor = await requireTutorActor();
      return enrollStudentInClass(actor, classId, input);
    },
    [
      '/vi/tutor',
      '/en/tutor',
      '/vi/tutor/classes',
      '/en/tutor/classes',
      '/vi/student/classes',
      '/en/student/classes',
    ],
  );
}

export async function removeStudentFromClassAction(
  classId: string,
  enrollmentId: string,
  reason?: string | null,
): Promise<
  ClassActionResult<{ enrollmentId: string; status: 'REMOVED'; removedAt: string }>
> {
  return executeClassAction(
    async () => {
      const actor = await requireTutorActor();
      return removeStudentFromClass(actor, classId, enrollmentId, { reason });
    },
    [
      '/vi/tutor',
      '/en/tutor',
      '/vi/tutor/classes',
      '/en/tutor/classes',
      '/vi/student/classes',
      '/en/student/classes',
    ],
  );
}

export async function issueDirectStudentInviteAction(
  classId: string,
  input: IssueDirectInviteInput,
): Promise<ClassActionResult<IssuedDirectInviteDTO>> {
  return executeClassAction(async () => {
    const actor = await requireTutorActor();
    return issueDirectStudentInvite(actor, classId, input);
  });
}

export async function rotateClassJoinCodeAction(
  classId: string,
  input?: RotateClassCodeInput,
): Promise<ClassActionResult<IssuedClassCodeDTO>> {
  return executeClassAction(
    async () => {
      const actor = await requireTutorActor();
      return rotateClassJoinCode(actor, classId, input);
    },
    ['/vi/tutor/classes', '/en/tutor/classes'],
  );
}

export async function revokeClassInvitationAction(
  classId: string,
  invitationId: string,
): Promise<ClassActionResult<{ id: string; revokedAt: string }>> {
  return executeClassAction(
    async () => {
      const actor = await requireTutorActor();
      return revokeClassInvitation(actor, classId, invitationId);
    },
    ['/vi/tutor/classes', '/en/tutor/classes'],
  );
}

export async function resolveClassJoinRequestAction(
  classId: string,
  requestId: string,
  input: ResolveJoinRequestInput,
): Promise<ClassActionResult<ClassJoinRequestResolutionDTO>> {
  return executeClassAction(
    async () => {
      const actor = await requireTutorActor();
      return resolveTutorClassJoinRequest(actor, classId, requestId, input);
    },
    [
      '/vi/tutor/classes',
      '/en/tutor/classes',
      '/vi/student/classes',
      '/en/student/classes',
    ],
  );
}

export async function redeemDirectInvitationAction(
  token: string,
  locale: 'vi' | 'en' = 'vi',
): Promise<ClassActionResult<RedeemedInvitationResultDTO>> {
  return executeClassAction(
    async () => {
      const actor = await requireAuthenticatedActor();
      return redeemDirectStudentInvite(actor, { token }, locale);
    },
    [
      '/vi/student',
      '/en/student',
      '/vi/student/classes',
      '/en/student/classes',
      '/vi/student/assignments',
      '/en/student/assignments',
      '/vi/student/materials',
      '/en/student/materials',
      '/vi/student/schedule',
      '/en/student/schedule',
      '/vi/tutor/classes',
      '/en/tutor/classes',
    ],
  );
}

export async function getOrCreateClassInviteLinkAction(
  classId: string,
): Promise<ClassActionResult<ClassInviteLinkDTO>> {
  return executeClassAction(
    async () => {
      const actor = await requireTutorActor();
      return getOrCreateClassInviteLink(actor, classId);
    },
    ['/vi/tutor/classes', '/en/tutor/classes'],
  );
}

export async function submitClassCodeJoinAction(
  input: SubmitClassCodeJoinInput,
): Promise<ClassActionResult<SubmittedJoinRequestDTO>> {
  return executeClassAction(async () => {
    const actor = await requireAuthenticatedActor();
    return submitClassCodeJoinRequest(actor, input);
  });
}

export async function joinClassByCodeAction(
  input: SubmitClassCodeJoinInput,
  locale: 'vi' | 'en' = 'vi',
): Promise<ClassActionResult<RedeemedInvitationResultDTO>> {
  return executeClassAction(
    async () => {
      const actor = await requireAuthenticatedActor();
      return joinClassByCode(actor, input, locale);
    },
    [
      '/vi/student',
      '/en/student',
      '/vi/student/classes',
      '/en/student/classes',
      '/vi/student/assignments',
      '/en/student/assignments',
      '/vi/student/materials',
      '/en/student/materials',
      '/vi/student/schedule',
      '/en/student/schedule',
      '/vi/tutor/classes',
      '/en/tutor/classes',
    ],
  );
}
