import type {
  ActiveDirectInviteSummaryDTO,
  ClassJoinRequestTutorDTO,
  ClassStatus,
  ClassType,
  ProficiencyLevel,
  StudentClassDetailDTO,
  StudentClassSummaryDTO,
  StudentProfileStatus,
  SubjectCode,
  TutorClassDetailDTO,
  TutorClassSummaryDTO,
  TutorStudentProfileDTO,
  TutorStudentProfileDetailDTO,
} from '@/modules/classes/contracts/class-contract';
import type { ThemePreference } from '@/modules/accounts/contracts/auth-contract';

export const COMMON_TIMEZONES = [
  'Asia/Ho_Chi_Minh',
  'Asia/Bangkok',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Asia/Seoul',
  'Australia/Sydney',
  'Europe/London',
  'Europe/Berlin',
  'America/New_York',
  'America/Los_Angeles',
  'UTC',
] as const;

export function applyThemePreference(theme: ThemePreference): 'light' | 'dark' {
  const prefersDark =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;

  const resolved: 'light' | 'dark' =
    theme === 'system' ? (prefersDark ? 'dark' : 'light') : theme;

  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.classList.remove('light', 'dark');
    document.documentElement.classList.add(resolved);
    document.documentElement.setAttribute('data-theme', theme);
  }

  return resolved;
}

export function filterTutorClasses(
  items: readonly TutorClassSummaryDTO[],
  filters: {
    status?: ClassStatus | 'ALL';
    classType?: ClassType | 'ALL';
    subjectCode?: SubjectCode | 'ALL';
    search?: string;
  },
): TutorClassSummaryDTO[] {
  const query = (filters.search ?? '').trim().toLowerCase();

  return items.filter((cls) => {
    if (filters.status && filters.status !== 'ALL' && cls.status !== filters.status) {
      return false;
    }
    if (filters.classType && filters.classType !== 'ALL' && cls.classType !== filters.classType) {
      return false;
    }
    if (
      filters.subjectCode &&
      filters.subjectCode !== 'ALL' &&
      cls.subjectCode !== filters.subjectCode
    ) {
      return false;
    }
    if (!query) return true;

    const haystack = [
      cls.name,
      cls.nameEn ?? '',
      cls.gradeLevel,
      cls.proficiencyTag ?? '',
      cls.customSubjectLabel ?? '',
      cls.subjectCode,
    ]
      .join(' ')
      .toLowerCase();

    return haystack.includes(query);
  });
}

export function filterTutorStudents(
  items: readonly TutorStudentProfileDTO[],
  filters: {
    status?: StudentProfileStatus | 'ALL';
    accountState?: 'ALL' | 'LINKED' | 'MANUAL';
    proficiencyLevel?: ProficiencyLevel | 'ALL';
    search?: string;
  },
): TutorStudentProfileDTO[] {
  const query = (filters.search ?? '').trim().toLowerCase();

  return items.filter((student) => {
    if (filters.status && filters.status !== 'ALL' && student.status !== filters.status) {
      return false;
    }
    if (filters.accountState === 'LINKED' && !student.hasAccount) {
      return false;
    }
    if (filters.accountState === 'MANUAL' && student.hasAccount) {
      return false;
    }
    if (
      filters.proficiencyLevel &&
      filters.proficiencyLevel !== 'ALL' &&
      student.proficiencyLevel !== filters.proficiencyLevel
    ) {
      return false;
    }
    if (!query) return true;

    const haystack = [
      student.fullName,
      student.displayName ?? '',
      student.contactEmail ?? '',
      student.contactPhone ?? '',
      student.gradeLevel ?? '',
      student.proficiencyTag ?? '',
    ]
      .join(' ')
      .toLowerCase();

    return haystack.includes(query);
  });
}

export const SYNTHETIC_TUTOR_CLASSES: TutorClassSummaryDTO[] = [
  {
    id: 'cls_01',
    name: 'Tiếng Anh Giao Tiếp Nâng Cao 1-1',
    nameEn: 'Advanced English Communication 1:1',
    subjectCode: 'ENGLISH',
    customSubjectLabel: null,
    gradeLevel: 'Lớp 11',
    proficiencyLevel: 'UPPER_INTERMEDIATE',
    proficiencyTag: 'IELTS 6.5',
    classType: 'ONE_TO_ONE',
    maxStudents: 1,
    studentCount: 1,
    pendingJoinRequestsCount: 0,
    status: 'ACTIVE',
    timezone: 'Asia/Ho_Chi_Minh',
    archivedAt: null,
  },
  {
    id: 'cls_02',
    name: 'Toán Học & Tư Duy Logic 10A',
    nameEn: 'Mathematics & Logical Thinking 10A',
    subjectCode: 'MATH',
    customSubjectLabel: null,
    gradeLevel: 'Lớp 10',
    proficiencyLevel: 'INTERMEDIATE',
    proficiencyTag: 'Chuyên đề Đại số',
    classType: 'SMALL_GROUP',
    maxStudents: 8,
    studentCount: 2,
    pendingJoinRequestsCount: 1,
    status: 'ACTIVE',
    timezone: 'Asia/Ho_Chi_Minh',
    archivedAt: null,
  },
  {
    id: 'cls_03',
    name: 'IELTS Writing & Speaking Focus',
    nameEn: 'IELTS Writing & Speaking Focus',
    subjectCode: 'ENGLISH',
    customSubjectLabel: null,
    gradeLevel: 'Luyện thi',
    proficiencyLevel: 'EXAM_PREP',
    proficiencyTag: 'Target 7.0+',
    classType: 'SMALL_GROUP',
    maxStudents: 6,
    studentCount: 1,
    pendingJoinRequestsCount: 0,
    status: 'ARCHIVED',
    timezone: 'Asia/Ho_Chi_Minh',
    archivedAt: '2026-10-15T09:00:00.000Z',
  },
];

export const SYNTHETIC_TUTOR_STUDENTS: TutorStudentProfileDetailDTO[] = [
  {
    id: 'stu_prof_01',
    fullName: 'Nguyễn Minh Anh',
    displayName: 'Minh Anh',
    hasAccount: true,
    linkedAt: '2026-09-10T08:30:00.000Z',
    contactEmail: 'minh.anh.synthetic@example.test',
    contactPhone: '0901000101',
    gradeLevel: 'Lớp 11',
    proficiencyLevel: 'UPPER_INTERMEDIATE',
    proficiencyTag: 'IELTS 6.5',
    learningGoals: 'Đạt IELTS Overall 7.0 trong học kỳ II, tập trung Writing Task 2.',
    tutorNotes: 'Phát âm tốt, cần mở rộng từ vựng học thuật chủ đề công nghệ và môi trường.',
    status: 'ACTIVE',
    activeClassCount: 1,
    linkedParentsCount: 1,
    enrollments: [
      {
        enrollmentId: 'enr_01',
        classId: 'cls_01',
        className: 'Tiếng Anh Giao Tiếp Nâng Cao 1-1',
        subjectCode: 'ENGLISH',
        classType: 'ONE_TO_ONE',
        classStatus: 'ACTIVE',
        enrollmentStatus: 'ACTIVE',
        joinedAt: '2026-09-10T09:00:00.000Z',
      },
    ],
  },
  {
    id: 'stu_prof_02',
    fullName: 'Trần Gia Bảo',
    displayName: 'Gia Bảo',
    hasAccount: false,
    linkedAt: null,
    contactEmail: 'gia.bao.synthetic@example.test',
    contactPhone: '0901000202',
    gradeLevel: 'Lớp 10',
    proficiencyLevel: 'INTERMEDIATE',
    proficiencyTag: 'Đại số 10',
    learningGoals: 'Nắm vững định lý Vi-et và hàm số bậc hai.',
    tutorNotes: 'Tư duy nhanh nhưng cần rèn trình bày từng bước rõ ràng.',
    status: 'ACTIVE',
    activeClassCount: 1,
    linkedParentsCount: 1,
    enrollments: [
      {
        enrollmentId: 'enr_02',
        classId: 'cls_02',
        className: 'Toán Học & Tư Duy Logic 10A',
        subjectCode: 'MATH',
        classType: 'SMALL_GROUP',
        classStatus: 'ACTIVE',
        enrollmentStatus: 'ACTIVE',
        joinedAt: '2026-09-15T10:00:00.000Z',
      },
    ],
  },
  {
    id: 'stu_prof_03',
    fullName: 'Lê Thảo Nhi',
    displayName: 'Thảo Nhi',
    hasAccount: false,
    linkedAt: null,
    contactEmail: 'thao.nhi.synthetic@example.test',
    contactPhone: '0901000303',
    gradeLevel: 'Lớp 10',
    proficiencyLevel: 'PRE_INTERMEDIATE',
    proficiencyTag: 'B1-',
    learningGoals: 'Xây dựng nền tảng ngữ pháp và tự tin phản xạ giao tiếp.',
    tutorNotes: 'Chăm chỉ hoàn thành bài tập về nhà đúng hạn.',
    status: 'ACTIVE',
    activeClassCount: 1,
    linkedParentsCount: 0,
    enrollments: [
      {
        enrollmentId: 'enr_03',
        classId: 'cls_02',
        className: 'Toán Học & Tư Duy Logic 10A',
        subjectCode: 'MATH',
        classType: 'SMALL_GROUP',
        classStatus: 'ACTIVE',
        enrollmentStatus: 'ACTIVE',
        joinedAt: '2026-09-20T10:00:00.000Z',
      },
    ],
  },
];

export function getSyntheticTutorClassDetail(classId: string): TutorClassDetailDTO | null {
  const summary = SYNTHETIC_TUTOR_CLASSES.find((item) => item.id === classId);
  if (!summary) return null;

  const members = SYNTHETIC_TUTOR_STUDENTS.filter((stu) =>
    stu.enrollments.some((enr) => enr.classId === classId && enr.enrollmentStatus === 'ACTIVE'),
  ).map((stu, idx) => ({
    enrollmentId: `enr_${classId}_${idx + 1}`,
    studentProfileId: stu.id,
    fullName: stu.fullName,
    displayName: stu.displayName,
    hasAccount: stu.hasAccount,
    contactEmail: stu.contactEmail,
    contactPhone: stu.contactPhone,
    gradeLevel: stu.gradeLevel,
    proficiencyLevel: stu.proficiencyLevel,
    proficiencyTag: stu.proficiencyTag,
    status: 'ACTIVE' as const,
    joinedAt: '2026-09-12T09:00:00.000Z',
    rejoinedAt: null,
    removedAt: null,
    linkedParentsCount: stu.linkedParentsCount,
  }));

  return {
    ...summary,
    description:
      summary.classType === 'ONE_TO_ONE'
        ? 'Lộ trình cá nhân hoá 1:1 theo mục tiêu đầu ra học kỳ.'
        : 'Lớp nhóm tương tác cao kết hợp luyện đề hàng tuần.',
    activeClassCode:
      summary.classType === 'SMALL_GROUP' && summary.status === 'ACTIVE'
        ? {
            invitationId: `inv_code_${summary.id}`,
            codeHint: 'TYP-••9M',
            usedCount: 2,
            maxUses: 10,
            expiresAt: '2026-12-30T23:59:59.000Z',
          }
        : null,
    members,
    createdAt: '2026-09-01T08:00:00.000Z',
    updatedAt: '2026-11-15T08:00:00.000Z',
  };
}

export function getSyntheticClassJoinRequests(classId: string): ClassJoinRequestTutorDTO[] {
  if (classId !== 'cls_02') return [];
  return [
    {
      requestId: 'req_synthetic_01',
      studentUserId: 'usr_synthetic_09',
      studentDisplayName: 'Phạm Quốc Khánh',
      studentEmail: 'quoc.khanh.synthetic@example.test',
      studentNote: 'Em xin tham gia lớp Toán 10A ca chiều Thứ 5 ạ.',
      status: 'PENDING',
      createdAt: '2026-11-28T10:15:00.000Z',
      candidateManualProfiles: [
        {
          profileId: 'stu_prof_02',
          fullName: 'Trần Gia Bảo',
          contactEmail: 'gia.bao.synthetic@example.test',
          gradeLevel: 'Lớp 10',
        },
      ],
    },
  ];
}

export function getSyntheticDirectInvites(classId: string): ActiveDirectInviteSummaryDTO[] {
  if (classId !== 'cls_01') return [];
  return [
    {
      invitationId: 'inv_direct_01',
      recipientEmail: 'minh.anh.synthetic@example.test',
      targetProfileId: 'stu_prof_01',
      targetProfileName: 'Nguyễn Minh Anh',
      expiresAt: '2026-12-15T23:59:59.000Z',
      createdAt: '2026-11-25T08:00:00.000Z',
    },
  ];
}

export const SYNTHETIC_STUDENT_CLASSES: StudentClassSummaryDTO[] = [
  {
    id: 'cls_01',
    name: 'Tiếng Anh Giao Tiếp Nâng Cao 1-1',
    nameEn: 'Advanced English Communication 1:1',
    subjectCode: 'ENGLISH',
    customSubjectLabel: null,
    gradeLevel: 'Lớp 11',
    proficiencyLevel: 'UPPER_INTERMEDIATE',
    proficiencyTag: 'IELTS 6.5',
    classType: 'ONE_TO_ONE',
    status: 'ACTIVE',
    tutorName: 'Nguyễn Minh Khôi',
    joinedAt: '2026-10-05T09:00:00.000Z',
    nextLesson: '2026-12-01T09:00:00.000Z',
  },
  {
    id: 'cls_02',
    name: 'Toán Học & Tư Duy Logic 10A',
    nameEn: 'Mathematics & Logical Thinking 10A',
    subjectCode: 'MATH',
    customSubjectLabel: null,
    gradeLevel: 'Lớp 10',
    proficiencyLevel: 'INTERMEDIATE',
    proficiencyTag: 'B2',
    classType: 'SMALL_GROUP',
    status: 'ACTIVE',
    tutorName: 'Trần Hoàng Nam',
    joinedAt: '2026-10-12T09:00:00.000Z',
    nextLesson: '2026-12-02T10:30:00.000Z',
  },
];

export function getSyntheticStudentClassDetail(classId: string): StudentClassDetailDTO | null {
  const found = SYNTHETIC_STUDENT_CLASSES.find((item) => item.id === classId);
  if (!found) return null;
  return {
    ...found,
    description: 'Lớp luyện kỹ năng học thuật theo lộ trình cá nhân hoá.',
    timezone: 'Asia/Ho_Chi_Minh',
    myProfile: {
      displayName: 'Nguyễn Minh Anh',
      gradeLevel: found.gradeLevel,
      proficiencyLevel: found.proficiencyLevel,
      proficiencyTag: found.proficiencyTag,
      learningGoals: 'Đạt mục tiêu đầu ra IELTS 7.0 và hoàn thành trọn vẹn lộ trình học kỳ.',
    },
  };
}
