import type {
  ActiveClassCodeSummaryDTO,
  ActiveDirectInviteSummaryDTO,
  ClassJoinRequestTutorDTO,
  ClassStatus,
  ClassType,
  EnrollmentMemberDTO,
  EnrollmentStatus,
  JoinRequestStatus,
  ProficiencyLevel,
  StudentClassDetailDTO,
  StudentClassSummaryDTO,
  StudentProfileStatus,
  SubjectCode,
  TutorClassDetailDTO,
  TutorClassSummaryDTO,
  TutorStudentProfileDTO,
  TutorStudentProfileDetailDTO,
} from '../contracts/class-contract';
import { buildZaloPhoneUrl } from '../validators/class-validators';

export interface ClassSummarySource {
  id: string;
  name: string;
  nameEn: string | null;
  subject: SubjectCode;
  customSubjectLabel: string | null;
  gradeLevel: string;
  proficiencyLevel: ProficiencyLevel;
  proficiencyTag: string | null;
  classType: ClassType;
  maxStudents: number;
  status: ClassStatus;
  timezone: string;
  archivedAt: Date | null;
  zaloPhone?: string | null;
  zaloGroupUrl?: string | null;
  activeStudentCount: number;
  pendingJoinRequestsCount: number;
}

export interface EnrollmentMemberSource {
  id: string;
  status: EnrollmentStatus;
  joinedAt: Date;
  rejoinedAt: Date | null;
  removedAt: Date | null;
  studentProfile: {
    id: string;
    userId: string | null;
    fullName: string;
    displayName: string | null;
    contactEmail: string | null;
    contactPhone: string | null;
    gradeLevel: string | null;
    proficiencyLevel: ProficiencyLevel;
    proficiencyTag: string | null;
  };
}

export interface ClassDetailSource extends ClassSummarySource {
  description: string | null;
  createdAt: Date;
  updatedAt: Date;
  activeClassCode: {
    id: string;
    codeHint: string | null;
    usedCount: number;
    maxUses: number;
    expiresAt: Date;
  } | null;
  enrollments: EnrollmentMemberSource[];
}

export interface StudentProfileSummarySource {
  id: string;
  userId: string | null;
  fullName: string;
  displayName: string | null;
  linkedAt: Date | null;
  contactEmail: string | null;
  contactPhone: string | null;
  gradeLevel: string | null;
  proficiencyLevel: ProficiencyLevel;
  proficiencyTag: string | null;
  learningGoals: string | null;
  status: StudentProfileStatus;
  activeClassCount: number;
}

export interface StudentProfileDetailSource extends StudentProfileSummarySource {
  tutorNotes: string | null;
  enrollments: Array<{
    id: string;
    status: EnrollmentStatus;
    joinedAt: Date;
    class: {
      id: string;
      name: string;
      subject: SubjectCode;
      classType: ClassType;
      status: ClassStatus;
    };
  }>;
}

export interface StudentEnrollmentViewSource {
  joinedAt: Date;
  class: {
    id: string;
    name: string;
    nameEn: string | null;
    subject: SubjectCode;
    customSubjectLabel: string | null;
    gradeLevel: string;
    proficiencyLevel: ProficiencyLevel;
    proficiencyTag: string | null;
    classType: ClassType;
    status: ClassStatus;
    description: string | null;
    timezone: string;
    zaloPhone?: string | null;
    zaloGroupUrl?: string | null;
    ownerTutor: {
      name: string | null;
      username: string | null;
    };
  };
  studentProfile: {
    fullName: string;
    displayName: string | null;
    gradeLevel: string | null;
    proficiencyLevel: ProficiencyLevel;
    proficiencyTag: string | null;
    learningGoals: string | null;
  };
}

export function toTutorClassSummaryDTO(source: ClassSummarySource): TutorClassSummaryDTO {
  return {
    id: source.id,
    name: source.name,
    nameEn: source.nameEn,
    subjectCode: source.subject,
    customSubjectLabel: source.customSubjectLabel,
    gradeLevel: source.gradeLevel,
    proficiencyLevel: source.proficiencyLevel,
    proficiencyTag: source.proficiencyTag,
    classType: source.classType,
    maxStudents: source.maxStudents,
    studentCount: source.activeStudentCount,
    pendingJoinRequestsCount: source.pendingJoinRequestsCount,
    status: source.status,
    timezone: source.timezone,
    archivedAt: source.archivedAt ? source.archivedAt.toISOString() : null,
    zaloPhone: source.zaloPhone ?? null,
    zaloGroupUrl: source.zaloGroupUrl ?? null,
    tutorZaloUrl: buildZaloPhoneUrl(source.zaloPhone),
  };
}

export function toEnrollmentMemberDTO(source: EnrollmentMemberSource): EnrollmentMemberDTO {
  return {
    enrollmentId: source.id,
    studentProfileId: source.studentProfile.id,
    fullName: source.studentProfile.fullName,
    displayName: source.studentProfile.displayName,
    hasAccount: Boolean(source.studentProfile.userId),
    contactEmail: source.studentProfile.contactEmail,
    contactPhone: source.studentProfile.contactPhone,
    gradeLevel: source.studentProfile.gradeLevel,
    proficiencyLevel: source.studentProfile.proficiencyLevel,
    proficiencyTag: source.studentProfile.proficiencyTag,
    status: source.status,
    joinedAt: source.joinedAt.toISOString(),
    rejoinedAt: source.rejoinedAt ? source.rejoinedAt.toISOString() : null,
    removedAt: source.removedAt ? source.removedAt.toISOString() : null,
    linkedParentsCount: 0,
  };
}

export function toActiveClassCodeSummaryDTO(
  codeRecord: ClassDetailSource['activeClassCode'],
): ActiveClassCodeSummaryDTO | null {
  if (!codeRecord) return null;
  return {
    invitationId: codeRecord.id,
    codeHint: codeRecord.codeHint ?? '••••••••',
    usedCount: codeRecord.usedCount,
    maxUses: codeRecord.maxUses,
    expiresAt: codeRecord.expiresAt.toISOString(),
  };
}

export function toTutorClassDetailDTO(source: ClassDetailSource): TutorClassDetailDTO {
  return {
    ...toTutorClassSummaryDTO(source),
    description: source.description,
    activeClassCode: toActiveClassCodeSummaryDTO(source.activeClassCode),
    members: source.enrollments.map(toEnrollmentMemberDTO),
    createdAt: source.createdAt.toISOString(),
    updatedAt: source.updatedAt.toISOString(),
  };
}

export function toTutorStudentProfileDTO(
  source: StudentProfileSummarySource,
): TutorStudentProfileDTO {
  return {
    id: source.id,
    fullName: source.fullName,
    displayName: source.displayName,
    hasAccount: Boolean(source.userId),
    linkedAt: source.linkedAt ? source.linkedAt.toISOString() : null,
    contactEmail: source.contactEmail,
    contactPhone: source.contactPhone,
    gradeLevel: source.gradeLevel,
    proficiencyLevel: source.proficiencyLevel,
    proficiencyTag: source.proficiencyTag,
    learningGoals: source.learningGoals,
    status: source.status,
    activeClassCount: source.activeClassCount,
    linkedParentsCount: 0,
  };
}

export function toTutorStudentProfileDetailDTO(
  source: StudentProfileDetailSource,
): TutorStudentProfileDetailDTO {
  return {
    ...toTutorStudentProfileDTO(source),
    tutorNotes: source.tutorNotes,
    enrollments: source.enrollments.map((item) => ({
      enrollmentId: item.id,
      classId: item.class.id,
      className: item.class.name,
      subjectCode: item.class.subject,
      classType: item.class.classType,
      classStatus: item.class.status,
      enrollmentStatus: item.status,
      joinedAt: item.joinedAt.toISOString(),
    })),
  };
}

export function toStudentClassSummaryDTO(
  source: StudentEnrollmentViewSource,
): StudentClassSummaryDTO {
  const tutorDisplayName =
    source.class.ownerTutor.name?.trim() ||
    source.class.ownerTutor.username?.trim() ||
    'Tutor';

  return {
    id: source.class.id,
    name: source.class.name,
    nameEn: source.class.nameEn,
    subjectCode: source.class.subject,
    customSubjectLabel: source.class.customSubjectLabel,
    gradeLevel: source.class.gradeLevel,
    proficiencyLevel: source.class.proficiencyLevel,
    proficiencyTag: source.class.proficiencyTag,
    classType: source.class.classType,
    status: source.class.status,
    tutorName: tutorDisplayName,
    joinedAt: source.joinedAt.toISOString(),
    zaloPhone: source.class.zaloPhone ?? null,
    zaloGroupUrl: source.class.zaloGroupUrl ?? null,
    tutorZaloUrl: buildZaloPhoneUrl(source.class.zaloPhone),
  };
}

export function toStudentClassDetailDTO(
  source: StudentEnrollmentViewSource,
): StudentClassDetailDTO {
  return {
    ...toStudentClassSummaryDTO(source),
    description: source.class.description,
    timezone: source.class.timezone,
    myProfile: {
      displayName:
        source.studentProfile.displayName?.trim() || source.studentProfile.fullName,
      gradeLevel: source.studentProfile.gradeLevel,
      proficiencyLevel: source.studentProfile.proficiencyLevel,
      proficiencyTag: source.studentProfile.proficiencyTag,
      learningGoals: source.studentProfile.learningGoals,
    },
  };
}

export function toClassJoinRequestTutorDTO(
  request: {
    id: string;
    studentUserId: string;
    studentNote: string | null;
    status: JoinRequestStatus;
    createdAt: Date;
    studentUser: {
      name: string | null;
      username: string | null;
      email: string | null;
    };
  },
  candidateProfiles: Array<{
    id: string;
    fullName: string;
    contactEmail: string | null;
    gradeLevel: string | null;
  }>,
): ClassJoinRequestTutorDTO {
  return {
    requestId: request.id,
    studentUserId: request.studentUserId,
    studentDisplayName:
      request.studentUser.name?.trim() ||
      request.studentUser.username?.trim() ||
      request.studentUser.email ||
      'Student',
    studentEmail: request.studentUser.email,
    studentNote: request.studentNote,
    status: request.status,
    createdAt: request.createdAt.toISOString(),
    candidateManualProfiles: candidateProfiles.map((p) => ({
      profileId: p.id,
      fullName: p.fullName,
      contactEmail: p.contactEmail,
      gradeLevel: p.gradeLevel,
    })),
  };
}

export function maskRecipientEmailHint(rawEmail: string | null | undefined): string | null {
  if (!rawEmail) return null;
  const trimmed = rawEmail.trim().toLowerCase();
  const atIndex = trimmed.indexOf('@');
  if (atIndex <= 0 || atIndex === trimmed.length - 1) {
    return null;
  }
  const localPart = trimmed.slice(0, atIndex);
  const domain = trimmed.slice(atIndex + 1);
  if (!domain.includes('.')) {
    return null;
  }
  const visiblePrefix = localPart.length >= 3 ? localPart.slice(0, 2) : localPart.slice(0, 1);
  return `${visiblePrefix}***@${domain}`;
}

export function toActiveDirectInviteSummaryDTO(source: {
  id: string;
  recipientEmail: string | null;
  targetProfileId: string | null;
  expiresAt: Date;
  createdAt: Date;
  targetProfile: { fullName: string } | null;
}): ActiveDirectInviteSummaryDTO {
  return {
    invitationId: source.id,
    recipientEmail: source.recipientEmail ?? '',
    targetProfileId: source.targetProfileId,
    targetProfileName: source.targetProfile?.fullName ?? null,
    expiresAt: source.expiresAt.toISOString(),
    createdAt: source.createdAt.toISOString(),
  };
}
