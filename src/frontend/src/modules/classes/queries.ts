import 'server-only';

import type {
  ActiveDirectInviteSummaryDTO,
  ClassCodeInvitationPreviewDTO,
  ClassJoinRequestTutorDTO,
  DirectInvitationPreviewDTO,
  IClassService,
  JoinRequestStatus,
  ListStudentClassesFilter,
  ListTutorClassesFilter,
  ListTutorStudentsFilter,
  PaginatedDTO,
  StudentClassDetailDTO,
  StudentClassSummaryDTO,
  TutorClassDetailDTO,
  TutorClassSummaryDTO,
  TutorStudentProfileDTO,
  TutorStudentProfileDetailDTO,
  CreateClassInput,
  UpdateClassInput,
} from './contracts/class-contract';
import { requireStudentActor, requireTutorActor } from './services/actor-context';
import {
  archiveTutorClass,
  createTutorClass,
  getStudentEnrolledClassDetail,
  getTutorClassDetail,
  listStudentEnrolledClasses,
  listTutorClasses,
  restoreTutorClass,
  updateTutorClass,
} from './services/class-service';
import {
  listTutorClassDirectInvitations,
  listTutorClassJoinRequests,
  previewClassCodeInvitation,
  previewDirectStudentInvitation,
} from './services/invitation-service';
import {
  getTutorStudentProfileDetail,
  listTutorStudentProfiles,
} from './services/student-profile-service';

export async function listTutorClassesQuery(
  filters?: ListTutorClassesFilter,
): Promise<PaginatedDTO<TutorClassSummaryDTO>> {
  const actor = await requireTutorActor();
  return listTutorClasses(actor, filters);
}

export async function getTutorClassDetailQuery(
  classId: string,
): Promise<TutorClassDetailDTO> {
  const actor = await requireTutorActor();
  return getTutorClassDetail(actor, classId);
}

export async function listTutorStudentsQuery(
  filters?: ListTutorStudentsFilter,
): Promise<PaginatedDTO<TutorStudentProfileDTO>> {
  const actor = await requireTutorActor();
  return listTutorStudentProfiles(actor, filters);
}

export async function getTutorStudentProfileQuery(
  profileId: string,
): Promise<TutorStudentProfileDetailDTO> {
  const actor = await requireTutorActor();
  return getTutorStudentProfileDetail(actor, profileId);
}

export async function listClassJoinRequestsQuery(
  classId: string,
  status?: JoinRequestStatus,
): Promise<ClassJoinRequestTutorDTO[]> {
  const actor = await requireTutorActor();
  return listTutorClassJoinRequests(actor, classId, status);
}

export async function listStudentClassesQuery(
  filters?: ListStudentClassesFilter,
): Promise<StudentClassSummaryDTO[]> {
  const actor = await requireStudentActor();
  return listStudentEnrolledClasses(actor, filters);
}

export async function getStudentClassDetailQuery(
  classId: string,
): Promise<StudentClassDetailDTO> {
  const actor = await requireStudentActor();
  return getStudentEnrolledClassDetail(actor, classId);
}

export async function listClassDirectInvitationsQuery(
  classId: string,
): Promise<ActiveDirectInviteSummaryDTO[]> {
  const actor = await requireTutorActor();
  return listTutorClassDirectInvitations(actor, classId);
}

export async function previewDirectInvitationQuery(
  token: string,
): Promise<DirectInvitationPreviewDTO> {
  return previewDirectStudentInvitation(token);
}

export async function previewClassCodeInvitationQuery(
  code: string,
): Promise<ClassCodeInvitationPreviewDTO> {
  return previewClassCodeInvitation(code);
}

export class PrismaClassService implements IClassService {
  async listTutorClasses(
    filters?: ListTutorClassesFilter,
  ): Promise<PaginatedDTO<TutorClassSummaryDTO>> {
    return listTutorClassesQuery(filters);
  }

  async getTutorClassDetail(classId: string): Promise<TutorClassDetailDTO> {
    return getTutorClassDetailQuery(classId);
  }

  async createClass(input: CreateClassInput): Promise<TutorClassDetailDTO> {
    const actor = await requireTutorActor();
    return createTutorClass(actor, input);
  }

  async updateClass(
    classId: string,
    input: UpdateClassInput,
  ): Promise<TutorClassDetailDTO> {
    const actor = await requireTutorActor();
    return updateTutorClass(actor, classId, input);
  }

  async archiveClass(classId: string): Promise<TutorClassDetailDTO> {
    const actor = await requireTutorActor();
    return archiveTutorClass(actor, classId);
  }

  async restoreClass(classId: string): Promise<TutorClassDetailDTO> {
    const actor = await requireTutorActor();
    return restoreTutorClass(actor, classId);
  }

  async listStudentClasses(
    filters?: ListStudentClassesFilter,
  ): Promise<StudentClassSummaryDTO[]> {
    return listStudentClassesQuery(filters);
  }

  async getStudentClassDetail(classId: string): Promise<StudentClassDetailDTO> {
    return getStudentClassDetailQuery(classId);
  }
}
