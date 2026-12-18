import type { ClassSummaryDTO } from '@/types';

export const CLASS_TYPES = ['ONE_TO_ONE', 'SMALL_GROUP'] as const;
export type ClassType = (typeof CLASS_TYPES)[number];

export const CLASS_STATUSES = ['ACTIVE', 'ARCHIVED'] as const;
export type ClassStatus = (typeof CLASS_STATUSES)[number];

export const SUBJECT_CODES = [
  'ENGLISH',
  'MATH',
  'PHYSICS',
  'CHEMISTRY',
  'LITERATURE',
  'SCIENCE',
  'OTHER',
] as const;
export type SubjectCode = (typeof SUBJECT_CODES)[number];

export const PROFICIENCY_LEVELS = [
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
export type ProficiencyLevel = (typeof PROFICIENCY_LEVELS)[number];

export const STUDENT_PROFILE_STATUSES = ['ACTIVE', 'ARCHIVED'] as const;
export type StudentProfileStatus = (typeof STUDENT_PROFILE_STATUSES)[number];

export const ENROLLMENT_STATUSES = ['ACTIVE', 'REMOVED'] as const;
export type EnrollmentStatus = (typeof ENROLLMENT_STATUSES)[number];

export const CLASS_INVITATION_MODES = ['DIRECT_INVITE', 'CLASS_CODE'] as const;
export type ClassInvitationMode = (typeof CLASS_INVITATION_MODES)[number];

export const JOIN_REQUEST_STATUSES = [
  'PENDING',
  'APPROVED',
  'REJECTED',
  'CANCELLED',
] as const;
export type JoinRequestStatus = (typeof JOIN_REQUEST_STATUSES)[number];

export type ClassErrorCode =
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'VALIDATION_ERROR'
  | 'CLASS_NOT_FOUND'
  | 'STUDENT_PROFILE_NOT_FOUND'
  | 'ENROLLMENT_NOT_FOUND'
  | 'INVITATION_NOT_FOUND'
  | 'JOIN_REQUEST_NOT_FOUND'
  | 'CLASS_ARCHIVED'
  | 'STUDENT_PROFILE_ARCHIVED'
  | 'CLASS_CAPACITY_REACHED'
  | 'CLASS_CAPACITY_CONFLICT'
  | 'CLASS_CODE_NOT_ALLOWED_FOR_ONE_TO_ONE'
  | 'ALREADY_ENROLLED'
  | 'PROFILE_ALREADY_LINKED'
  | 'PROFILE_LINK_CONFLICT'
  | 'EMAIL_VERIFICATION_REQUIRED'
  | 'INVITATION_INVALID'
  | 'RATE_LIMITED'
  | 'INTERNAL_ERROR';

export type ClassActionResult<T> =
  | { success: true; data: T }
  | {
      success: false;
      errorCode: ClassErrorCode;
      fieldErrors?: Partial<Record<string, string>>;
    };

export interface PaginatedDTO<T> {
  items: T[];
  nextCursor: string | null;
  totalCount: number;
}

// === Inputs ===
export interface CreateClassInput {
  name: string;
  nameEn?: string | null;
  subjectCode: SubjectCode;
  customSubjectLabel?: string | null;
  gradeLevel: string;
  proficiencyLevel?: ProficiencyLevel;
  proficiencyTag?: string | null;
  classType: ClassType;
  maxStudents?: number;
  timezone?: string;
  description?: string | null;
  zaloPhone?: string | null;
  zaloGroupUrl?: string | null;
}

export interface UpdateClassInput {
  name?: string;
  nameEn?: string | null;
  subjectCode?: SubjectCode;
  customSubjectLabel?: string | null;
  gradeLevel?: string;
  proficiencyLevel?: ProficiencyLevel;
  proficiencyTag?: string | null;
  classType?: ClassType;
  maxStudents?: number;
  timezone?: string;
  description?: string | null;
  zaloPhone?: string | null;
  zaloGroupUrl?: string | null;
}

export interface ListTutorClassesFilter {
  status?: ClassStatus | 'ALL';
  classType?: ClassType;
  subjectCode?: SubjectCode;
  proficiencyLevel?: ProficiencyLevel;
  gradeLevel?: string;
  search?: string;
  cursor?: string;
  limit?: number;
}

export interface CreateStudentProfileInput {
  fullName: string;
  displayName?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
  gradeLevel?: string | null;
  proficiencyLevel?: ProficiencyLevel;
  proficiencyTag?: string | null;
  learningGoals?: string | null;
  tutorNotes?: string | null;
  initialClassId?: string | null;
}

export interface UpdateStudentProfileInput {
  fullName?: string;
  displayName?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
  gradeLevel?: string | null;
  proficiencyLevel?: ProficiencyLevel;
  proficiencyTag?: string | null;
  learningGoals?: string | null;
  tutorNotes?: string | null;
  status?: StudentProfileStatus;
}

export interface ListTutorStudentsFilter {
  status?: StudentProfileStatus | 'ALL';
  hasAccount?: boolean;
  proficiencyLevel?: ProficiencyLevel;
  gradeLevel?: string;
  classId?: string;
  excludeClassId?: string;
  search?: string;
  cursor?: string;
  limit?: number;
}

export interface EnrollStudentInput {
  studentProfileId?: string;
  newStudent?: Omit<CreateStudentProfileInput, 'initialClassId'>;
}

export interface IssueDirectInviteInput {
  recipientEmail: string;
  targetProfileId?: string | null;
  locale?: 'vi' | 'en';
  expiresInDays?: number;
}

export interface RotateClassCodeInput {
  maxUses?: number;
  expiresInDays?: number;
}

export interface SubmitClassCodeJoinInput {
  code: string;
  fullName?: string | null;
  contactPhone?: string | null;
  studentNote?: string | null;
}

export interface ClassInviteLinkDTO {
  invitationId: string;
  code: string;
  invitePath: string;
  expiresAt: string;
}

export interface ClassCodeInvitationPreviewDTO {
  valid: boolean;
  className: string | null;
  subjectCode: SubjectCode | null;
  customSubjectLabel: string | null;
  gradeLevel: string | null;
  classType: ClassType | null;
  tutorName: string | null;
  isFull: boolean;
  expired: boolean;
  revoked: boolean;
}

export interface ResolveJoinRequestInput {
  decision: 'APPROVE' | 'REJECT';
  linkToProfileId?: string | null;
}

export interface ListStudentClassesFilter {
  includeArchived?: boolean;
}

// === Tutor-facing DTOs ===
export interface TutorClassSummaryDTO {
  id: string;
  name: string;
  nameEn: string | null;
  subjectCode: SubjectCode;
  customSubjectLabel: string | null;
  gradeLevel: string;
  proficiencyLevel: ProficiencyLevel;
  proficiencyTag: string | null;
  classType: ClassType;
  maxStudents: number;
  studentCount: number;
  pendingJoinRequestsCount: number;
  status: ClassStatus;
  timezone: string;
  archivedAt: string | null;
  nextLesson?: string;
  zaloPhone?: string | null;
  zaloGroupUrl?: string | null;
  tutorZaloUrl?: string | null;
}

export interface ActiveClassCodeSummaryDTO {
  invitationId: string;
  codeHint: string;
  usedCount: number;
  maxUses: number;
  expiresAt: string;
}

export interface EnrollmentMemberDTO {
  enrollmentId: string;
  studentProfileId: string;
  fullName: string;
  displayName: string | null;
  hasAccount: boolean;
  contactEmail: string | null;
  contactPhone: string | null;
  gradeLevel: string | null;
  proficiencyLevel: ProficiencyLevel;
  proficiencyTag: string | null;
  status: EnrollmentStatus;
  joinedAt: string;
  rejoinedAt: string | null;
  removedAt: string | null;
  linkedParentsCount: number;
}

export interface TutorClassDetailDTO extends TutorClassSummaryDTO {
  description: string | null;
  activeClassCode: ActiveClassCodeSummaryDTO | null;
  members: EnrollmentMemberDTO[];
  createdAt: string;
  updatedAt: string;
}

export interface TutorStudentProfileDTO {
  id: string;
  fullName: string;
  displayName: string | null;
  hasAccount: boolean;
  linkedAt: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  gradeLevel: string | null;
  proficiencyLevel: ProficiencyLevel;
  proficiencyTag: string | null;
  learningGoals: string | null;
  status: StudentProfileStatus;
  activeClassCount: number;
  linkedParentsCount: number;
}

export interface TutorStudentProfileDetailDTO extends TutorStudentProfileDTO {
  tutorNotes: string | null;
  enrollments: Array<{
    enrollmentId: string;
    classId: string;
    className: string;
    subjectCode: SubjectCode;
    classType: ClassType;
    classStatus: ClassStatus;
    enrollmentStatus: EnrollmentStatus;
    joinedAt: string;
  }>;
}

// === Invitation & Linking DTOs ===
export interface IssuedDirectInviteDTO {
  invitationId: string;
  inviteUrl: string;
  recipientEmail: string;
  targetProfileId: string | null;
  expiresAt: string;
}

export interface ActiveDirectInviteSummaryDTO {
  invitationId: string;
  recipientEmail: string;
  targetProfileId: string | null;
  targetProfileName: string | null;
  expiresAt: string;
  createdAt: string;
}

export type DirectInvitationPreviewStatus =
  | 'VALID'
  | 'INVALID_OR_EXPIRED'
  | 'REVOKED'
  | 'ALREADY_REDEEMED'
  | 'CLASS_ARCHIVED';

export type DirectInvitationViewerState =
  | 'UNAUTHENTICATED'
  | 'EMAIL_UNVERIFIED'
  | 'EMAIL_MISMATCH'
  | 'READY_TO_REDEEM';

export interface DirectInvitationPreviewDTO {
  status: DirectInvitationPreviewStatus;
  viewerState: DirectInvitationViewerState;
  className: string | null;
  subjectCode: SubjectCode | null;
  customSubjectLabel: string | null;
  gradeLevel: string | null;
  tutorName: string | null;
  recipientEmailHint: string | null;
  expiresAt: string | null;
}

export interface IssuedClassCodeDTO {
  invitationId: string;
  joinCode: string;
  codeHint: string;
  maxUses: number;
  expiresAt: string;
}

export interface ClassJoinRequestTutorDTO {
  requestId: string;
  studentUserId: string;
  studentDisplayName: string;
  studentEmail: string | null;
  studentNote: string | null;
  status: JoinRequestStatus;
  createdAt: string;
  candidateManualProfiles: Array<{
    profileId: string;
    fullName: string;
    contactEmail: string | null;
    gradeLevel: string | null;
  }>;
}

export interface ClassJoinRequestResolutionDTO {
  requestId: string;
  status: 'APPROVED' | 'REJECTED';
  enrollmentId: string | null;
  studentProfileId: string | null;
}

export interface SubmittedJoinRequestDTO {
  requestId: string;
  status: 'PENDING';
  createdAt: string;
}

export interface RedeemedInvitationResultDTO {
  classId: string;
  studentProfileId: string;
  grantedRole: 'student';
  redirectPath: string;
}

// === Student-facing DTOs (Redacted) ===
export interface StudentClassSummaryDTO {
  id: string;
  name: string;
  nameEn: string | null;
  subjectCode: SubjectCode;
  customSubjectLabel: string | null;
  gradeLevel: string;
  proficiencyLevel: ProficiencyLevel;
  proficiencyTag: string | null;
  classType: ClassType;
  status: ClassStatus;
  tutorName: string;
  joinedAt: string;
  nextLesson?: string;
  zaloPhone?: string | null;
  zaloGroupUrl?: string | null;
  tutorZaloUrl?: string | null;
}

export interface StudentClassDetailDTO extends StudentClassSummaryDTO {
  description: string | null;
  timezone: string;
  myProfile: {
    displayName: string;
    gradeLevel: string | null;
    proficiencyLevel: ProficiencyLevel;
    proficiencyTag: string | null;
    learningGoals: string | null;
  };
}

export interface IClassService {
  listTutorClasses(filters?: ListTutorClassesFilter): Promise<PaginatedDTO<TutorClassSummaryDTO>>;
  getTutorClassDetail(classId: string): Promise<TutorClassDetailDTO>;
  createClass(input: CreateClassInput): Promise<TutorClassDetailDTO>;
  updateClass(classId: string, input: UpdateClassInput): Promise<TutorClassDetailDTO>;
  archiveClass(classId: string): Promise<TutorClassDetailDTO>;
  restoreClass(classId: string): Promise<TutorClassDetailDTO>;
  listStudentClasses(filters?: ListStudentClassesFilter): Promise<StudentClassSummaryDTO[]>;
  getStudentClassDetail(classId: string): Promise<StudentClassDetailDTO>;
}

const SUBJECT_LABELS_VI: Record<SubjectCode, string> = {
  ENGLISH: 'Tiếng Anh',
  MATH: 'Toán',
  PHYSICS: 'Vật lý',
  CHEMISTRY: 'Hóa học',
  LITERATURE: 'Ngữ văn',
  SCIENCE: 'Khoa học',
  OTHER: 'Môn khác',
};

const SUBJECT_LABELS_EN: Record<SubjectCode, string> = {
  ENGLISH: 'English',
  MATH: 'Mathematics',
  PHYSICS: 'Physics',
  CHEMISTRY: 'Chemistry',
  LITERATURE: 'Literature',
  SCIENCE: 'Science',
  OTHER: 'Other',
};

export function toLegacyClassSummaryDTO(
  cls: TutorClassSummaryDTO | StudentClassSummaryDTO,
): ClassSummaryDTO {
  const customLabel = cls.subjectCode === 'OTHER' ? cls.customSubjectLabel : null;
  return {
    id: cls.id,
    name: cls.name,
    ...(cls.nameEn ? { nameEn: cls.nameEn } : {}),
    subject: customLabel ?? SUBJECT_LABELS_VI[cls.subjectCode],
    subjectEn: customLabel ?? SUBJECT_LABELS_EN[cls.subjectCode],
    gradeLevel: cls.gradeLevel,
    gradeLevelEn: cls.gradeLevel,
    classType: cls.classType,
    studentCount: 'studentCount' in cls ? cls.studentCount : 1,
    ...(cls.nextLesson ? { nextLesson: cls.nextLesson } : {}),
  };
}
