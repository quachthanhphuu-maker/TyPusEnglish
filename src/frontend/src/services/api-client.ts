import {
  ClassSummaryDTO,
  LessonSummaryDTO,
  AssignmentDTO,
  TuitionSummaryDTO,
  ParentReportSnapshotDTO,
  VocabularySetDTO,
  StudyStreakDTO,
  ActionResult,
  TutorSubmissionReviewDTO,
  StudentDashboardAssignmentDTO,
  StudentPublishedResultDTO,
  ParentChildDashboardDTO,
  ListStudentClassesFilter,
  ListTutorClassesFilter,
  ListTutorStudentsFilter,
  PaginatedDTO,
  StudentClassSummaryDTO,
  StudentClassDetailDTO,
  TutorClassSummaryDTO,
  TutorClassDetailDTO,
  TutorStudentProfileDTO,
  TutorStudentProfileDetailDTO,
  MaterialSummaryDTO,
  MaterialDetailDTO,
  MaterialFolderDTO,
  ListMaterialsFilter,
  LessonPlanDTO,
} from '@/types';
import {
  MOCK_CLASSES,
  MOCK_LESSONS,
  MOCK_ASSIGNMENTS,
  MOCK_TUITION,
  MOCK_PARENT_REPORTS,
  MOCK_VOCABULARY_SETS,
  MOCK_STREAK,
  MOCK_TUTOR_SUBMISSIONS,
  MOCK_STUDENT_ASSIGNMENTS,
  MOCK_STUDENT_RESULTS,
  MOCK_PARENT_CHILDREN,
} from '@/mocks/data';

// Toggle mock mode through env variable or default to true for Frontend Foundation
export const isMockMode = () => {
  return process.env.NODE_ENV !== 'production' &&
    process.env.NEXT_PUBLIC_USE_MOCK !== 'false';
};

export const tutorService = {
  async getClasses(): Promise<ClassSummaryDTO[]> {
    if (isMockMode()) {
      return [...MOCK_CLASSES];
    }
    const [{ listTutorClassesQuery }, { toLegacyClassSummaryDTO }] = await Promise.all([
      import('@/modules/classes/queries'),
      import('@/modules/classes/contracts/class-contract'),
    ]);
    const page = await listTutorClassesQuery({ status: 'ACTIVE', limit: 50 });
    return page.items.map(toLegacyClassSummaryDTO);
  },

  async listTutorClasses(
    filters?: ListTutorClassesFilter,
  ): Promise<PaginatedDTO<TutorClassSummaryDTO>> {
    if (isMockMode()) {
      const items: TutorClassSummaryDTO[] = MOCK_CLASSES.map(
        (cls, idx): TutorClassSummaryDTO => ({
          id: cls.id,
          name: cls.name,
          nameEn: cls.nameEn ?? null,
          subjectCode: cls.subjectEn === 'Mathematics' ? 'MATH' : 'ENGLISH',
          customSubjectLabel: null,
          gradeLevel: cls.gradeLevel,
          proficiencyLevel: idx === 2 ? 'EXAM_PREP' : 'INTERMEDIATE',
          proficiencyTag: idx === 2 ? 'IELTS 6.5' : null,
          classType: cls.classType,
          maxStudents: cls.classType === 'ONE_TO_ONE' ? 1 : 15,
          studentCount: cls.studentCount,
          pendingJoinRequestsCount: 0,
          status: 'ACTIVE',
          timezone: 'Asia/Ho_Chi_Minh',
          archivedAt: null,
          ...(cls.nextLesson ? { nextLesson: cls.nextLesson } : {}),
        }),
      ).filter((item) => {
        if (filters?.status && filters.status !== 'ALL' && item.status !== filters.status) {
          return false;
        }
        if (filters?.classType && item.classType !== filters.classType) return false;
        if (filters?.subjectCode && item.subjectCode !== filters.subjectCode) return false;
        if (filters?.proficiencyLevel && item.proficiencyLevel !== filters.proficiencyLevel) {
          return false;
        }
        if (filters?.search) {
          const q = filters.search.toLowerCase();
          if (
            !item.name.toLowerCase().includes(q) &&
            !(item.nameEn ?? '').toLowerCase().includes(q)
          ) {
            return false;
          }
        }
        return true;
      });
      return {
        items,
        nextCursor: null,
        totalCount: items.length,
      };
    }
    const { listTutorClassesQuery } = await import('@/modules/classes/queries');
    return listTutorClassesQuery(filters);
  },

  async getTutorClassDetail(classId: string): Promise<TutorClassDetailDTO | null> {
    if (isMockMode()) {
      const page = await this.listTutorClasses({ status: 'ALL' });
      const found = page.items.find((cls) => cls.id === classId);
      if (!found) return null;
      const nowIso = new Date().toISOString();
      return {
        ...found,
        description: 'Lớp học theo lộ trình cá nhân hoá.',
        activeClassCode: null,
        members: [],
        createdAt: nowIso,
        updatedAt: nowIso,
      };
    }
    const { getTutorClassDetailQuery } = await import('@/modules/classes/queries');
    try {
      return await getTutorClassDetailQuery(classId);
    } catch {
      return null;
    }
  },

  async listTutorStudents(
    filters?: ListTutorStudentsFilter,
  ): Promise<PaginatedDTO<TutorStudentProfileDTO>> {
    if (isMockMode()) {
      const mockStudents: TutorStudentProfileDTO[] = [
        {
          id: 'sp_mock_01',
          fullName: 'Nguyễn Minh Anh',
          displayName: 'Minh Anh',
          hasAccount: true,
          linkedAt: new Date().toISOString(),
          contactEmail: 'minhanh.synthetic@example.test',
          contactPhone: null,
          gradeLevel: 'Lớp 11',
          proficiencyLevel: 'UPPER_INTERMEDIATE',
          proficiencyTag: 'IELTS 6.5',
          learningGoals: 'Cải thiện phản xạ giao tiếp học thuật.',
          status: 'ACTIVE',
          activeClassCount: 1,
          linkedParentsCount: 0,
        },
        {
          id: 'sp_mock_02',
          fullName: 'Trần Gia Bảo',
          displayName: 'Gia Bảo',
          hasAccount: false,
          linkedAt: null,
          contactEmail: null,
          contactPhone: null,
          gradeLevel: 'Lớp 10',
          proficiencyLevel: 'INTERMEDIATE',
          proficiencyTag: null,
          learningGoals: 'Nắm vững phương pháp giải đại số.',
          status: 'ACTIVE',
          activeClassCount: 1,
          linkedParentsCount: 0,
        },
      ];
      const items = mockStudents.filter((student) => {
        if (filters?.status && filters.status !== 'ALL' && student.status !== filters.status) {
          return false;
        }
        if (filters?.hasAccount !== undefined && student.hasAccount !== filters.hasAccount) {
          return false;
        }
        if (filters?.search) {
          const q = filters.search.toLowerCase();
          if (!student.fullName.toLowerCase().includes(q)) return false;
        }
        return true;
      });
      return {
        items,
        nextCursor: null,
        totalCount: items.length,
      };
    }
    const { listTutorStudentsQuery } = await import('@/modules/classes/queries');
    return listTutorStudentsQuery(filters);
  },

  async getTutorStudentDetail(
    profileId: string,
  ): Promise<TutorStudentProfileDetailDTO | null> {
    if (isMockMode()) {
      const page = await this.listTutorStudents({ status: 'ALL' });
      const found = page.items.find((student) => student.id === profileId);
      if (!found) return null;
      return {
        ...found,
        tutorNotes: null,
        enrollments: [],
      };
    }
    const { getTutorStudentProfileQuery } = await import('@/modules/classes/queries');
    try {
      return await getTutorStudentProfileQuery(profileId);
    } catch {
      return null;
    }
  },

  async getLessons(classId?: string): Promise<LessonSummaryDTO[]> {
    if (isMockMode()) {
      if (classId) return MOCK_LESSONS.filter((l) => l.classId === classId);
      return [...MOCK_LESSONS];
    }
    throw new Error('Backend API not yet connected');
  },

  async getSubmissionsToGrade(): Promise<TutorSubmissionReviewDTO[]> {
    if (isMockMode()) {
      return MOCK_TUTOR_SUBMISSIONS.filter((submission) => submission.status === 'UNGRADED');
    }
    const { listTutorPendingSubmissionReviewsQuery } = await import(
      '@/modules/assessments/queries'
    );
    return listTutorPendingSubmissionReviewsQuery();
  },

  async getTuitionSummary(classId: string): Promise<TuitionSummaryDTO | null> {
    if (isMockMode()) {
      return MOCK_TUITION[classId] || null;
    }
    throw new Error('Backend API not yet connected');
  },
};

export const studentService = {
  async getMyClasses(): Promise<ClassSummaryDTO[]> {
    if (isMockMode()) {
      return MOCK_CLASSES.slice(0, 2);
    }
    const [{ listStudentClassesQuery }, { toLegacyClassSummaryDTO }] = await Promise.all([
      import('@/modules/classes/queries'),
      import('@/modules/classes/contracts/class-contract'),
    ]);
    const items = await listStudentClassesQuery({ includeArchived: false });
    return items.map(toLegacyClassSummaryDTO);
  },

  async getStudentClasses(
    filters?: ListStudentClassesFilter,
  ): Promise<StudentClassSummaryDTO[]> {
    if (isMockMode()) {
      return MOCK_CLASSES.slice(0, 2).map((cls, idx) => ({
        id: cls.id,
        name: cls.name,
        nameEn: cls.nameEn ?? null,
        subjectCode: 'ENGLISH',
        customSubjectLabel: null,
        gradeLevel: cls.gradeLevel,
        proficiencyLevel: idx === 0 ? 'INTERMEDIATE' : 'UPPER_INTERMEDIATE',
        proficiencyTag: idx === 0 ? 'IELTS 6.0' : 'B2',
        classType: cls.classType,
        status: 'ACTIVE',
        tutorName: idx === 0 ? 'Nguyễn Minh Anh' : 'Trần Hoàng Nam',
        joinedAt: new Date(Date.now() - (idx + 1) * 86_400_000 * 14).toISOString(),
        ...(cls.nextLesson ? { nextLesson: cls.nextLesson } : {}),
      }));
    }
    const { listStudentClassesQuery } = await import('@/modules/classes/queries');
    return listStudentClassesQuery(filters);
  },

  async getStudentClassDetail(classId: string): Promise<StudentClassDetailDTO | null> {
    if (isMockMode()) {
      const list = await this.getStudentClasses({ includeArchived: true });
      const found = list.find((c) => c.id === classId);
      if (!found) return null;
      return {
        ...found,
        description: 'Lớp luyện kỹ năng học thuật theo lộ trình cá nhân hoá.',
        timezone: 'Asia/Ho_Chi_Minh',
        myProfile: {
          displayName: 'Học viên',
          gradeLevel: found.gradeLevel,
          proficiencyLevel: found.proficiencyLevel,
          proficiencyTag: found.proficiencyTag,
          learningGoals: 'Đạt mục tiêu đầu ra trong học kỳ hiện tại.',
        },
      };
    }
    const { getStudentClassDetailQuery } = await import('@/modules/classes/queries');
    try {
      return await getStudentClassDetailQuery(classId);
    } catch {
      return null;
    }
  },

  async getAssignments(): Promise<AssignmentDTO[]> {
    if (isMockMode()) {
      return [...MOCK_ASSIGNMENTS];
    }
    const { listStudentAssignmentsQuery } = await import('@/modules/assessments/queries');
    const items = await listStudentAssignmentsQuery();
    return items.map((item) => ({
      id: item.assignmentId,
      classId: item.classId,
      title: item.title,
      dueDate: item.effectiveDueAt,
      totalSubmissions: item.timingStatus === 'NOT_SUBMITTED' ? 0 : 1,
      gradedCount: item.publishedScore !== null ? 1 : 0,
      totalStudents: 1,
    }));
  },

  async getSchedule(): Promise<LessonSummaryDTO[]> {
    if (isMockMode()) {
      return MOCK_LESSONS.filter((lesson) => lesson.classId === 'cls_01' || lesson.classId === 'cls_02');
    }
    throw new Error('Backend API not yet connected');
  },

  async getDashboardAssignments(): Promise<StudentDashboardAssignmentDTO[]> {
    if (isMockMode()) {
      return [...MOCK_STUDENT_ASSIGNMENTS];
    }
    const { listStudentAssignmentsQuery } = await import('@/modules/assessments/queries');
    const items = await listStudentAssignmentsQuery();
    return items.map((item) => ({
      id: item.assignmentId,
      className: item.className,
      title: item.title,
      dueDate: item.effectiveDueAt,
      status:
        item.timingStatus === 'NOT_SUBMITTED'
          ? 'NOT_SUBMITTED'
          : item.publishedScore !== null
            ? 'GRADED'
            : 'SUBMITTED',
    }));
  },

  async getPublishedResults(): Promise<StudentPublishedResultDTO[]> {
    if (isMockMode()) {
      return [...MOCK_STUDENT_RESULTS];
    }
    const { listStudentPublishedResultItemsQuery } = await import(
      '@/modules/assessments/queries'
    );
    return listStudentPublishedResultItemsQuery();
  },
};

export const parentService = {
  async getReports(): Promise<ParentReportSnapshotDTO[]> {
    if (isMockMode()) {
      return [...MOCK_PARENT_REPORTS];
    }
    throw new Error('Backend API not yet connected');
  },

  async getChildren(): Promise<ParentChildDashboardDTO[]> {
    if (isMockMode()) {
      return [...MOCK_PARENT_CHILDREN];
    }
    throw new Error('Backend API not yet connected');
  },
};

export const selfStudyService = {
  async getVocabularySets(): Promise<VocabularySetDTO[]> {
    if (isMockMode()) {
      return [...MOCK_VOCABULARY_SETS];
    }
    throw new Error('Backend API not yet connected');
  },

  async getStreak(): Promise<StudyStreakDTO> {
    if (isMockMode()) {
      return { ...MOCK_STREAK };
    }
    throw new Error('Backend API not yet connected');
  },
};

const MOCK_FOLDERS: MaterialFolderDTO[] = [
  {
    id: 'fld_grammar',
    name: 'IELTS Grammar',
    parentId: null,
    materialCount: 3,
    subfolders: [
      {
        id: 'fld_tenses',
        name: 'Verb Tenses',
        parentId: 'fld_grammar',
        materialCount: 1,
        subfolders: [],
        createdAt: '2026-11-20T08:00:00.000Z',
        updatedAt: '2026-11-20T08:00:00.000Z',
      },
    ],
    createdAt: '2026-11-15T08:00:00.000Z',
    updatedAt: '2026-11-15T08:00:00.000Z',
  },
  {
    id: 'fld_vocab',
    name: 'Vocabulary Drills',
    parentId: null,
    materialCount: 2,
    subfolders: [],
    createdAt: '2026-11-16T08:00:00.000Z',
    updatedAt: '2026-11-16T08:00:00.000Z',
  },
];

const MOCK_MATERIALS: MaterialDetailDTO[] = [
  {
    id: 'mat_01',
    title: 'Essential Grammar in Use - Unit 1',
    description: 'Present continuous vs simple present exercises and explanations',
    materialType: 'DOCUMENT',
    subjectCode: 'ENGLISH',
    gradeLevel: 'GRADE_10',
    proficiencyLevel: 'INTERMEDIATE',
    tags: ['grammar', 'tenses', 'ielts'],
    fileUrl: 'https://example.com/materials/grammar_u1.pdf',
    fileName: 'grammar_u1.pdf',
    fileSize: 2457600,
    mimeType: 'application/pdf',
    isFavorite: true,
    folderId: 'fld_tenses',
    folderName: 'Verb Tenses',
    shareCount: 2,
    viewCount: 14,
    createdAt: '2026-11-20T09:00:00.000Z',
    updatedAt: '2026-11-20T09:00:00.000Z',
    shares: [
      {
        id: 'shr_01',
        materialId: 'mat_01',
        targetType: 'CLASS',
        targetId: 'cls_01',
        targetName: 'IELTS Intensive 6.5+',
        sharedAt: '2026-11-21T10:00:00.000Z',
        revokedAt: null,
      },
    ],
    viewLogs: [
      {
        id: 'log_01',
        materialId: 'mat_01',
        viewerUserId: 'usr_stu_01',
        viewerName: 'Nguyễn Văn An',
        studentProfileId: 'stu_01',
        viewedAt: '2026-11-22T14:30:00.000Z',
      },
    ],
    flashcardSet: null,
    audioMetadata: null,
  },
  {
    id: 'mat_02',
    title: 'IELTS Listening Section 1 Practice',
    description: 'Conversation between two students with audio drills and transcript',
    materialType: 'AUDIO',
    subjectCode: 'ENGLISH',
    gradeLevel: 'GRADE_11',
    proficiencyLevel: 'UPPER_INTERMEDIATE',
    tags: ['listening', 'section1', 'audio'],
    fileUrl: 'https://example.com/materials/listening_sec1.mp3',
    fileName: 'listening_sec1.mp3',
    fileSize: 8388608,
    mimeType: 'audio/mpeg',
    isFavorite: false,
    folderId: 'fld_vocab',
    folderName: 'Vocabulary Drills',
    shareCount: 1,
    viewCount: 8,
    createdAt: '2026-11-22T11:00:00.000Z',
    updatedAt: '2026-11-22T11:00:00.000Z',
    shares: [],
    viewLogs: [],
    flashcardSet: null,
    audioMetadata: {
      durationSeconds: 180,
      transcripts: [
        { startTime: 0, endTime: 12, text: 'Hello, welcome to the student accommodation office.' },
        { startTime: 13, endTime: 25, text: 'Hi, I would like to inquire about room availability for next semester.' },
      ],
      loopPoints: { a: 0, b: 25 },
    },
  },
  {
    id: 'mat_03',
    title: 'Academic Collocations Flashcards',
    description: '50 key academic collocations for IELTS Writing Task 2',
    materialType: 'FLASHCARD_SET',
    subjectCode: 'ENGLISH',
    gradeLevel: 'GRADE_12',
    proficiencyLevel: 'ADVANCED',
    tags: ['collocations', 'flashcard', 'writing'],
    fileUrl: null,
    fileName: null,
    fileSize: null,
    mimeType: null,
    isFavorite: true,
    folderId: 'fld_vocab',
    folderName: 'Vocabulary Drills',
    shareCount: 3,
    viewCount: 22,
    createdAt: '2026-11-25T15:00:00.000Z',
    updatedAt: '2026-11-25T15:00:00.000Z',
    shares: [],
    viewLogs: [],
    flashcardSet: {
      id: 'fcs_01',
      materialId: 'mat_03',
      title: 'Academic Collocations Flashcards',
      description: 'Key collocations for IELTS Writing Task 2',
      cards: [
        {
          id: 'card_01',
          term: 'Profound impact',
          definition: 'A very deep, significant, or powerful influence or effect',
          phonetic: '/prəˈfaʊnd ˈɪm.pækt/',
          example: 'Technology has had a profound impact on education.',
          audioUrl: null,
          orderIndex: 0,
        },
      ],
    },
    audioMetadata: null,
  },
];

const MOCK_LESSON_PLANS: LessonPlanDTO[] = [
  {
    id: 'lp_01',
    title: 'Mastering IELTS Speaking Part 2',
    subjectCode: 'ENGLISH',
    gradeLevel: 'GRADE_11',
    durationMinutes: 90,
    objectives: [
      'Learn the 1-minute cue card prep structure',
      'Use past-present-future storytelling technique',
      'Expand lexical resource on hobbies and memorable trips',
    ],
    timelineStages: [
      { name: 'Warm-up', durationMinutes: 10, description: 'Rapid Q&A on travel destinations' },
      { name: 'Strategy', durationMinutes: 25, description: 'Mind mapping under 60 seconds' },
      { name: 'Practice', durationMinutes: 35, description: 'Paired speaking drills with timer' },
      { name: 'Feedback & Wrap-up', durationMinutes: 20, description: 'Pronunciation and fluency critique' },
    ],
    attachedMaterialIds: ['mat_01'],
    notes: 'Assign recording homework: talk about a memorable trip for 2 minutes.',
    createdAt: '2026-11-24T10:00:00.000Z',
    updatedAt: '2026-11-24T10:00:00.000Z',
  },
];

export const materialService = {
  async listTutorMaterials(
    filters?: ListMaterialsFilter,
  ): Promise<{ items: MaterialSummaryDTO[]; totalCount: number }> {
    if (isMockMode()) {
      let filtered = [...MOCK_MATERIALS];
      if (filters?.folderId) filtered = filtered.filter((m) => m.folderId === filters.folderId);
      if (filters?.materialType && filters.materialType !== 'ALL') {
        filtered = filtered.filter((m) => m.materialType === filters.materialType);
      }
      if (filters?.subjectCode && filters.subjectCode !== 'ALL') {
        filtered = filtered.filter((m) => m.subjectCode === filters.subjectCode);
      }
      if (filters?.proficiencyLevel && filters.proficiencyLevel !== 'ALL') {
        filtered = filtered.filter((m) => m.proficiencyLevel === filters.proficiencyLevel);
      }
      if (filters?.isFavorite !== undefined) {
        filtered = filtered.filter((m) => m.isFavorite === filters.isFavorite);
      }
      if (filters?.search) {
        const q = filters.search.toLowerCase();
        filtered = filtered.filter(
          (m) =>
            m.title.toLowerCase().includes(q) ||
            (m.description ?? '').toLowerCase().includes(q),
        );
      }
      return { items: filtered, totalCount: filtered.length };
    }
    const { listTutorMaterialsQuery } = await import('@/modules/materials/queries');
    return listTutorMaterialsQuery(filters);
  },

  async getTutorMaterialDetail(materialId: string): Promise<MaterialDetailDTO | null> {
    if (isMockMode()) {
      return MOCK_MATERIALS.find((m) => m.id === materialId) ?? null;
    }
    const { getTutorMaterialDetailQuery } = await import('@/modules/materials/queries');
    return getTutorMaterialDetailQuery(materialId);
  },

  async listMaterialFolders(): Promise<MaterialFolderDTO[]> {
    if (isMockMode()) {
      return [...MOCK_FOLDERS];
    }
    const { listMaterialFoldersQuery } = await import('@/modules/materials/queries');
    return listMaterialFoldersQuery();
  },

  async listStudentSharedMaterials(
    filters?: { classId?: string; search?: string },
  ): Promise<MaterialSummaryDTO[]> {
    if (isMockMode()) {
      let items = [...MOCK_MATERIALS];
      if (filters?.search) {
        const q = filters.search.toLowerCase();
        items = items.filter(
          (m) =>
            m.title.toLowerCase().includes(q) ||
            (m.description ?? '').toLowerCase().includes(q),
        );
      }
      return items.map((m) => {
        const hasFile = Boolean(m.fileUrl || m.fileName);
        const downloadUrl = hasFile ? `/api/v1/materials/${m.id}/download` : null;
        const previewUrl = hasFile
          ? `/api/v1/materials/${m.id}/download?disposition=inline`
          : null;
        return {
          id: m.id,
          title: m.title,
          description: m.description,
          materialType: m.materialType,
          subjectCode: m.subjectCode,
          gradeLevel: m.gradeLevel,
          proficiencyLevel: m.proficiencyLevel,
          tags: m.tags,
          attachmentId: null,
          fileUrl: downloadUrl,
          downloadUrl,
          previewUrl,
          fileName: m.fileName,
          fileSize: m.fileSize,
          mimeType: m.mimeType,
          isFavorite: false,
          folderId: null,
          folderName: null,
          shareCount: 0,
          viewCount: 0,
          createdAt: m.createdAt,
          updatedAt: m.updatedAt,
        };
      });
    }
    const { listStudentSharedMaterialsQuery } = await import('@/modules/materials/queries');
    return listStudentSharedMaterialsQuery(filters);
  },

  async getStudentMaterialDetail(
    materialId: string,
  ): Promise<import('@/types').StudentMaterialDetailDTO | null> {
    if (isMockMode()) {
      const found = MOCK_MATERIALS.find((m) => m.id === materialId);
      if (!found) return null;
      const hasFile = Boolean(found.fileUrl || found.fileName);
      return {
        id: found.id,
        title: found.title,
        description: found.description,
        materialType: found.materialType,
        subjectCode: found.subjectCode,
        gradeLevel: found.gradeLevel,
        proficiencyLevel: found.proficiencyLevel,
        tags: found.tags,
        fileName: found.fileName,
        fileSize: found.fileSize,
        mimeType: found.mimeType,
        downloadUrl: hasFile ? `/api/v1/materials/${found.id}/download` : null,
        previewUrl: hasFile
          ? `/api/v1/materials/${found.id}/download?disposition=inline`
          : null,
        flashcardSet: found.flashcardSet ?? null,
        audioMetadata: found.audioMetadata ?? null,
        createdAt: found.createdAt,
        updatedAt: found.updatedAt,
      };
    }
    const { getStudentMaterialDetailQuery } = await import('@/modules/materials/queries');
    return getStudentMaterialDetailQuery(materialId);
  },

  async listLessonPlans(): Promise<LessonPlanDTO[]> {
    if (isMockMode()) {
      return [...MOCK_LESSON_PLANS];
    }
    const { listLessonPlansQuery } = await import('@/modules/materials/queries');
    return listLessonPlansQuery();
  },

  async getLessonPlanDetail(planId: string): Promise<LessonPlanDTO | null> {
    if (isMockMode()) {
      return MOCK_LESSON_PLANS.find((lp) => lp.id === planId) ?? null;
    }
    const { getLessonPlanDetailQuery } = await import('@/modules/materials/queries');
    return getLessonPlanDetailQuery(planId);
  },
};

const MOCK_EXAMS: import('@/types').ExamDetailDTO[] = [
  {
    id: 'exm_01',
    title: 'IELTS Grammar & Reading Diagnostic',
    description: 'Comprehensive assessment covering tenses, collocations, and academic reading.',
    subjectCode: 'ENGLISH',
    gradeLevel: 'Lớp 11',
    proficiencyLevel: 'UPPER_INTERMEDIATE',
    tags: ['ielts', 'diagnostic'],
    questionCount: 2,
    totalPoints: 20,
    status: 'ACTIVE',
    createdAt: '2026-11-28T08:00:00.000Z',
    updatedAt: '2026-11-28T08:00:00.000Z',
    questions: [
      {
        id: 'q_mock_01',
        position: 0,
        questionType: 'MCQ_SINGLE',
        prompt: 'Choose the most accurate academic collocation to complete the sentence.',
        points: 10,
        explanation: '"Profound impact" is the standard academic collocation.',
        rubric: null,
        options: [
          { id: 'opt_1', position: 0, text: 'Profound impact', isCorrect: true },
          { id: 'opt_2', position: 1, text: 'Tall impact', isCorrect: false },
        ],
        metadata: {},
      },
      {
        id: 'q_mock_02',
        position: 1,
        questionType: 'WRITING',
        prompt: 'Write a 150-word paragraph discussing online vs. face-to-face tutoring.',
        points: 10,
        explanation: null,
        rubric: 'Coherence (4 pts), Lexical Resource (3 pts), Grammatical Range (3 pts).',
        options: [],
        metadata: { minWords: 120, maxWords: 200 },
      },
    ],
  },
];

const MOCK_TUTOR_ASSIGNMENT_DETAILS: import('@/types').TutorAssignmentDetailDTO[] = [
  {
    id: 'asg_01',
    classId: 'cls_01',
    className: 'IELTS Intensive 6.5+',
    sourceExamId: 'exm_01',
    currentVersionId: 'ver_01',
    versionNumber: 1,
    title: 'Weekly Grammar & Writing Checkpoint',
    instructions: 'Complete all questions before the deadline.',
    subjectCode: 'ENGLISH',
    status: 'PUBLISHED',
    targetScope: 'CLASS',
    openAt: '2026-11-29T08:00:00.000Z',
    dueAt: '2026-12-10T16:59:00.000Z',
    scheduledPublishAt: null,
    publishedAt: '2026-11-29T08:00:00.000Z',
    latePolicy: 'ALLOW_LATE',
    allowResubmission: true,
    totalPoints: 20,
    gradesPublishedAt: null,
    publishAnswerKey: false,
    stats: {
      assignedCount: 2,
      notSubmittedCount: 1,
      submittedOnTimeCount: 1,
      submittedLateCount: 0,
      ungradedCount: 1,
      gradedCount: 0,
      returnedForRevisionCount: 0,
      gradesPublishedCount: 0,
      averagePublishedScore: null,
    },
    targetStudentProfileIds: [],
    questions: MOCK_EXAMS[0]!.questions,
    attachments: [],
    attachedMaterials: [],
    extensions: [],
    rosterStatuses: [],
    createdAt: '2026-11-29T08:00:00.000Z',
    updatedAt: '2026-11-29T08:00:00.000Z',
  },
];

export const assessmentService = {
  async listTutorExams(
    filters?: import('@/types').ListExamsFilter,
  ): Promise<import('@/types').ExamSummaryDTO[]> {
    if (isMockMode()) {
      return MOCK_EXAMS.filter((ex) => {
        if (filters?.status && filters.status !== 'ALL' && ex.status !== filters.status) {
          return false;
        }
        if (filters?.search) {
          const q = filters.search.toLowerCase();
          if (!ex.title.toLowerCase().includes(q)) return false;
        }
        return true;
      }).map(({ questions: _questions, ...summary }) => summary);
    }
    const { listTutorExamsQuery } = await import('@/modules/assessments/queries');
    return listTutorExamsQuery(filters);
  },

  async getTutorExamDetail(examId: string): Promise<import('@/types').ExamDetailDTO | null> {
    if (isMockMode()) {
      return MOCK_EXAMS.find((ex) => ex.id === examId) ?? null;
    }
    const { getTutorExamDetailQuery } = await import('@/modules/assessments/queries');
    return getTutorExamDetailQuery(examId);
  },

  async listTutorAssignments(filters?: {
    classId?: string;
    status?: import('@/types').AssignmentStatus | 'ALL';
  }): Promise<import('@/types').TutorAssignmentSummaryDTO[]> {
    if (isMockMode()) {
      return MOCK_TUTOR_ASSIGNMENT_DETAILS.filter((asg) => {
        if (filters?.classId && asg.classId !== filters.classId) return false;
        if (filters?.status && filters.status !== 'ALL' && asg.status !== filters.status) {
          return false;
        }
        return true;
      }).map(
        ({
          instructions: _i,
          targetStudentProfileIds: _t,
          questions: _q,
          attachments: _a,
          attachedMaterials: _am,
          extensions: _e,
          rosterStatuses: _r,
          ...summary
        }) => summary,
      );
    }
    const { listTutorAssignmentsQuery } = await import('@/modules/assessments/queries');
    return listTutorAssignmentsQuery(filters);
  },

  async getTutorAssignmentDetail(
    assignmentId: string,
  ): Promise<import('@/types').TutorAssignmentDetailDTO | null> {
    if (isMockMode()) {
      return MOCK_TUTOR_ASSIGNMENT_DETAILS.find((asg) => asg.id === assignmentId) ?? null;
    }
    const { getTutorAssignmentDetailQuery } = await import('@/modules/assessments/queries');
    return getTutorAssignmentDetailQuery(assignmentId);
  },

  async listTutorAssignmentSubmissions(
    assignmentId: string,
  ): Promise<import('@/types').TutorSubmissionDetailDTO[]> {
    if (isMockMode()) {
      return [];
    }
    const { listTutorAssignmentSubmissionsQuery } = await import(
      '@/modules/assessments/queries'
    );
    return listTutorAssignmentSubmissionsQuery(assignmentId);
  },

  async getTutorSubmissionDetail(
    submissionId: string,
  ): Promise<import('@/types').TutorSubmissionDetailDTO | null> {
    if (isMockMode()) {
      return null;
    }
    const { getTutorSubmissionDetailQuery } = await import('@/modules/assessments/queries');
    return getTutorSubmissionDetailQuery(submissionId);
  },

  async listStudentAssignments(filters?: {
    classId?: string;
  }): Promise<import('@/types').StudentAssignmentListItemDTO[]> {
    if (isMockMode()) {
      return MOCK_TUTOR_ASSIGNMENT_DETAILS.filter(
        (asg) => !filters?.classId || asg.classId === filters.classId,
      ).map((asg) => ({
        assignmentId: asg.id,
        classId: asg.classId,
        className: asg.className,
        tutorName: 'Nguyễn Minh Anh',
        subjectCode: asg.subjectCode,
        title: asg.title,
        openAt: asg.openAt,
        effectiveDueAt: asg.dueAt,
        hasExtension: false,
        latePolicy: asg.latePolicy,
        canSubmitNow: true,
        timingStatus: 'NOT_SUBMITTED',
        gradingStatus: 'UNGRADED',
        totalPoints: asg.totalPoints,
        publishedScore: null,
        gradesPublishedAt: null,
      }));
    }
    const { listStudentAssignmentsQuery } = await import('@/modules/assessments/queries');
    return listStudentAssignmentsQuery(filters);
  },

  async getStudentAssignmentDetail(
    assignmentId: string,
  ): Promise<import('@/types').StudentAssignmentDetailDTO | null> {
    if (isMockMode()) {
      const found = MOCK_TUTOR_ASSIGNMENT_DETAILS.find((asg) => asg.id === assignmentId);
      if (!found) return null;
      return {
        assignmentId: found.id,
        classId: found.classId,
        className: found.className,
        tutorName: 'Nguyễn Minh Anh',
        subjectCode: found.subjectCode,
        title: found.title,
        openAt: found.openAt,
        effectiveDueAt: found.dueAt,
        hasExtension: false,
        latePolicy: found.latePolicy,
        canSubmitNow: true,
        timingStatus: 'NOT_SUBMITTED',
        gradingStatus: 'UNGRADED',
        totalPoints: found.totalPoints,
        publishedScore: null,
        gradesPublishedAt: null,
        instructions: found.instructions,
        attachments: [],
        attachedMaterials: [],
        questions: found.questions.map((q) => ({
          id: q.id,
          position: q.position,
          questionType: q.questionType,
          prompt: q.prompt,
          points: q.points,
          options: q.options.map((opt) => ({
            id: opt.id,
            position: opt.position,
            text: opt.text,
            ...(opt.imageUrl !== undefined ? { imageUrl: opt.imageUrl } : {}),
          })),
          metadata: {
            ...(q.metadata.minWords !== undefined ? { minWords: q.metadata.minWords } : {}),
            ...(q.metadata.maxWords !== undefined ? { maxWords: q.metadata.maxWords } : {}),
          },
        })),
        revealedQuestions: null,
        latestSubmission: null,
        attemptHistory: [],
      };
    }
    const { getStudentAssignmentDetailQuery } = await import('@/modules/assessments/queries');
    return getStudentAssignmentDetailQuery(assignmentId);
  },
};


