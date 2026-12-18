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

// Strict opt-in mock mode: real PostgreSQL data is used unless NEXT_PUBLIC_USE_MOCK === 'true'
export const isMockMode = () => {
  return (
    process.env.NODE_ENV !== 'production' &&
    process.env.NEXT_PUBLIC_USE_MOCK === 'true'
  );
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
    const { getTutorCalendarBundleQuery } = await import('@/modules/lessons/queries');
    const bundle = await getTutorCalendarBundleQuery(classId ? { classId } : undefined);
    return bundle.lessons.map((l) => ({
      id: l.id,
      classId: l.classId,
      scheduledAt: l.scheduledStartAt,
      topic: l.title,
      attendedCount: l.presentCount + l.lateCount,
      totalStudents: l.totalStudents,
      status: l.status === 'POSTPONED' ? 'CANCELLED' : l.status,
    }));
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
    const { listTutorTuitionChargesQuery } = await import(
      '@/modules/tuition/queries'
    );
    const charges = await listTutorTuitionChargesQuery({ classId });
    const currency = charges[0]?.currencyCode ?? 'VND';
    const exponent = charges[0]?.currencyExponent ?? 0;
    const scale = 10 ** exponent;

    let totalChargedMinor = 0;
    let totalPaidMinor = 0;
    let outstandingMinor = 0;
    let overdueCount = 0;

    for (const c of charges) {
      totalChargedMinor += c.amountDueMinor;
      totalPaidMinor += c.confirmedPaidMinor;
      outstandingMinor += c.outstandingBalanceMinor;
      if (c.status === 'OVERDUE') {
        overdueCount += 1;
      }
    }

    return {
      classId,
      totalCharged: totalChargedMinor / scale,
      totalPaid: totalPaidMinor / scale,
      outstandingBalance: outstandingMinor / scale,
      currency,
      overdueCount,
    };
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
    const { listStudentLessonsQuery } = await import('@/modules/lessons/queries');
    const lessons = await listStudentLessonsQuery();
    return lessons.map((l) => ({
      id: l.id,
      classId: l.classId,
      scheduledAt: l.scheduledStartAt,
      topic: l.title,
      attendedCount:
        l.myAttendance?.status === 'PRESENT' || l.myAttendance?.status === 'LATE' ? 1 : 0,
      totalStudents: 1,
      status: l.status === 'POSTPONED' ? 'CANCELLED' : l.status,
    }));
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
    const {
      getParentChildOverviewBundleQuery,
      listParentLinkedChildrenQuery,
    } = await import('@/modules/parents/queries');
    const children = await listParentLinkedChildrenQuery();
    const bundles = await Promise.all(
      children.map((c) => getParentChildOverviewBundleQuery(c.parentLinkId)),
    );
    const out: ParentReportSnapshotDTO[] = [];
    for (const bundle of bundles) {
      if (!bundle) continue;
      for (const rep of bundle.publishedReports) {
        out.push({
          id: rep.id,
          studentName: rep.studentName,
          className: rep.className,
          periodStart: rep.periodStart,
          periodEnd: rep.periodEnd,
          attendancePresent: Math.round(rep.attendanceRatePercent),
          attendanceTotal: 100,
          averageScore: rep.averageScorePercent ?? 0,
          tutorFeedback: rep.tutorCommentsPreview,
          publishedAt: rep.publishedAt ?? rep.updatedAt,
        });
      }
    }
    return out;
  },

  async getChildren(): Promise<ParentChildDashboardDTO[]> {
    if (isMockMode()) {
      return [...MOCK_PARENT_CHILDREN];
    }
    const {
      getParentChildOverviewBundleQuery,
      listParentLinkedChildrenQuery,
    } = await import('@/modules/parents/queries');
    const children = await listParentLinkedChildrenQuery();
    const bundles = await Promise.all(
      children.map((c) => getParentChildOverviewBundleQuery(c.parentLinkId)),
    );
    return children.map((child, idx) => {
      const bundle = bundles[idx] ?? null;
      const skillMap = new Map(
        (bundle?.skillBreakdown ?? []).map((s) => [s.skill, s.accuracyPercent ?? 0]),
      );
      return {
        id: child.parentLinkId,
        name: child.studentName,
        gradeLevel: child.gradeLevel ?? '',
        className: child.className,
        tutorName: child.tutorName,
        schedule: (bundle?.lessons ?? []).slice(0, 5).map((l) => ({
          scheduledAt: l.scheduledStartAt,
          topic: l.title,
        })),
        attendancePresent: Math.round(child.attendanceRatePercent),
        attendanceTotal: 100,
        averageScore: child.averagePublishedScorePercent ?? 0,
        feedback: bundle?.publishedReports[0]?.tutorCommentsPreview ?? '',
        progress: [
          { skill: 'listening', percentage: skillMap.get('LISTENING') ?? 0 },
          { skill: 'speaking', percentage: skillMap.get('SPEAKING') ?? 0 },
          { skill: 'writing', percentage: skillMap.get('WRITING') ?? 0 },
          { skill: 'grammar', percentage: skillMap.get('GRAMMAR_VOCAB') ?? 0 },
        ],
      };
    });
  },
};

export const selfStudyService = {
  async getVocabularySets(): Promise<VocabularySetDTO[]> {
    if (isMockMode()) {
      return [...MOCK_VOCABULARY_SETS];
    }
    return [];
  },

  async getStreak(): Promise<StudyStreakDTO> {
    if (isMockMode()) {
      return { ...MOCK_STREAK };
    }
    const { getStudentPersonalProgressBundleQuery } = await import(
      '@/modules/reports/queries'
    );
    const bundle = await getStudentPersonalProgressBundleQuery();
    return {
      currentStreak: bundle.streak.currentStreakDays,
      longestStreak: bundle.streak.longestStreakDays,
      dailyGoalProgress: bundle.streak.todayActive ? 1 : 0,
      dailyGoalTarget: 1,
    };
  },
};

export const materialService = {
  async listTutorMaterials(
    filters?: ListMaterialsFilter,
  ): Promise<{ items: MaterialSummaryDTO[]; totalCount: number }> {
    const { listTutorMaterialsQuery } = await import('@/modules/materials/queries');
    return listTutorMaterialsQuery(filters);
  },

  async getTutorMaterialDetail(materialId: string): Promise<MaterialDetailDTO | null> {
    const { getTutorMaterialDetailQuery } = await import('@/modules/materials/queries');
    return getTutorMaterialDetailQuery(materialId);
  },

  async listMaterialFolders(): Promise<MaterialFolderDTO[]> {
    const { listMaterialFoldersQuery } = await import('@/modules/materials/queries');
    return listMaterialFoldersQuery();
  },

  async listStudentSharedMaterials(
    filters?: { classId?: string; search?: string },
  ) {
    const { listStudentSharedMaterialsQuery } = await import('@/modules/materials/queries');
    return listStudentSharedMaterialsQuery(filters);
  },

  async getStudentMaterialDetail(materialId: string) {
    const { getStudentMaterialDetailQuery } = await import('@/modules/materials/queries');
    return getStudentMaterialDetailQuery(materialId);
  },

  async listLessonPlans(): Promise<LessonPlanDTO[]> {
    const { listLessonPlansQuery } = await import('@/modules/materials/queries');
    return listLessonPlansQuery();
  },

  async getLessonPlanDetail(planId: string): Promise<LessonPlanDTO | null> {
    const { getLessonPlanDetailQuery } = await import('@/modules/materials/queries');
    return getLessonPlanDetailQuery(planId);
  },
};

export const assessmentService = {
  async listTutorExams(
    filters?: { status?: import('@/types').ExamStatus | 'ALL'; search?: string },
  ): Promise<import('@/types').ExamSummaryDTO[]> {
    const { listTutorExamsQuery } = await import('@/modules/assessments/queries');
    return listTutorExamsQuery(filters);
  },

  async getTutorExamDetail(examId: string): Promise<import('@/types').ExamDetailDTO | null> {
    const { getTutorExamDetailQuery } = await import('@/modules/assessments/queries');
    return getTutorExamDetailQuery(examId);
  },

  async listTutorAssignments(filters?: {
    classId?: string;
    status?: import('@/types').AssignmentStatus | 'ALL';
  }): Promise<import('@/types').TutorAssignmentSummaryDTO[]> {
    const { listTutorAssignmentsQuery } = await import('@/modules/assessments/queries');
    return listTutorAssignmentsQuery(filters);
  },

  async getTutorAssignmentDetail(
    assignmentId: string,
  ): Promise<import('@/types').TutorAssignmentDetailDTO | null> {
    const { getTutorAssignmentDetailQuery } = await import('@/modules/assessments/queries');
    return getTutorAssignmentDetailQuery(assignmentId);
  },

  async listTutorAssignmentSubmissions(assignmentId: string) {
    const { listTutorAssignmentSubmissionsQuery } = await import(
      '@/modules/assessments/queries'
    );
    return listTutorAssignmentSubmissionsQuery(assignmentId);
  },

  async getTutorSubmissionDetail(
    submissionId: string,
  ): Promise<import('@/types').TutorSubmissionDetailDTO | null> {
    const { getTutorSubmissionDetailQuery } = await import('@/modules/assessments/queries');
    return getTutorSubmissionDetailQuery(submissionId);
  },

  async listStudentAssignments(filters?: {
    classId?: string;
  }): Promise<import('@/types').StudentAssignmentListItemDTO[]> {
    const { listStudentAssignmentsQuery } = await import('@/modules/assessments/queries');
    return listStudentAssignmentsQuery(filters);
  },

  async getStudentAssignmentDetail(
    assignmentId: string,
  ): Promise<import('@/types').StudentAssignmentDetailDTO | null> {
    const { getStudentAssignmentDetailQuery } = await import('@/modules/assessments/queries');
    return getStudentAssignmentDetailQuery(assignmentId);
  },
};

export const lessonService = {
  async getTutorCalendarBundle(
    filters?: import('@/modules/lessons/contracts/lesson-contract').CalendarLessonsFilter,
  ): Promise<import('@/modules/lessons/contracts/lesson-contract').TutorCalendarBundleDTO> {
    const { getTutorCalendarBundleQuery } = await import('@/modules/lessons/queries');
    return getTutorCalendarBundleQuery(filters);
  },

  async listTutorLessonSeries(
    classId?: string,
  ): Promise<import('@/modules/lessons/contracts/lesson-contract').LessonSeriesDTO[]> {
    const { listTutorLessonSeriesQuery } = await import('@/modules/lessons/queries');
    return listTutorLessonSeriesQuery(classId);
  },

  async getTutorLessonDetail(
    lessonId: string,
  ): Promise<import('@/modules/lessons/contracts/lesson-contract').TutorLessonDetailDTO | null> {
    const { getTutorLessonDetailQuery } = await import('@/modules/lessons/queries');
    return getTutorLessonDetailQuery(lessonId);
  },

  async listTutorRescheduleRequests(
    status?: import('@/modules/lessons/contracts/lesson-contract').RescheduleRequestStatus | 'ALL',
  ): Promise<
    import('@/modules/lessons/contracts/lesson-contract').LessonRescheduleRequestDTO[]
  > {
    const { listTutorRescheduleRequestsQuery } = await import('@/modules/lessons/queries');
    return listTutorRescheduleRequestsQuery(status);
  },

  async listStudentLessons(
    filters?: import('@/modules/lessons/contracts/lesson-contract').CalendarLessonsFilter,
  ): Promise<import('@/modules/lessons/contracts/lesson-contract').StudentLessonItemDTO[]> {
    const { listStudentLessonsQuery } = await import('@/modules/lessons/queries');
    return listStudentLessonsQuery(filters);
  },

  async getStudentLessonDetail(
    lessonId: string,
  ): Promise<import('@/modules/lessons/contracts/lesson-contract').StudentLessonItemDTO | null> {
    const { getStudentLessonDetailQuery } = await import('@/modules/lessons/queries');
    return getStudentLessonDetailQuery(lessonId);
  },
};

export const reportService = {
  async getTutorAnalyticsOverview(filters?: {
    classId?: string;
  }): Promise<
    import('@/modules/reports/contracts/report-contract').TutorAnalyticsOverviewDTO
  > {
    const { getTutorAnalyticsOverviewQuery } = await import('@/modules/reports/queries');
    return getTutorAnalyticsOverviewQuery(filters);
  },

  async getClassAnalyticsDetail(
    classId: string,
  ): Promise<
    import('@/modules/reports/contracts/report-contract').ClassAnalyticsDetailDTO | null
  > {
    const { getClassAnalyticsDetailQuery } = await import('@/modules/reports/queries');
    return getClassAnalyticsDetailQuery(classId);
  },

  async getTutorStudentAnalyticsDetail(
    studentProfileId: string,
    classId?: string,
  ): Promise<
    import('@/modules/reports/contracts/report-contract').StudentAnalyticsDetailDTO | null
  > {
    const { getTutorStudentAnalyticsDetailQuery } = await import('@/modules/reports/queries');
    return getTutorStudentAnalyticsDetailQuery(studentProfileId, classId);
  },

  async listTutorPeriodicReports(filters?: {
    classId?: string;
    studentProfileId?: string;
    periodType?:
      | import('@/modules/reports/contracts/report-contract').ReportPeriodType
      | 'ALL';
    status?:
      | import('@/modules/reports/contracts/report-contract').ReportStatus
      | 'ALL';
  }): Promise<import('@/modules/reports/contracts/report-contract').ReportSummaryDTO[]> {
    const { listTutorPeriodicReportsQuery } = await import('@/modules/reports/queries');
    return listTutorPeriodicReportsQuery(filters);
  },

  async getTutorPeriodicReportDetail(
    reportId: string,
  ): Promise<import('@/modules/reports/contracts/report-contract').ReportDetailDTO | null> {
    const { getTutorPeriodicReportDetailQuery } = await import('@/modules/reports/queries');
    return getTutorPeriodicReportDetailQuery(reportId);
  },

  async getStudentPersonalProgressBundle(): Promise<
    import('@/modules/reports/contracts/report-contract').StudentPersonalProgressBundleDTO
  > {
    const { getStudentPersonalProgressBundleQuery } = await import(
      '@/modules/reports/queries'
    );
    return getStudentPersonalProgressBundleQuery();
  },

  async getStudentPublishedReportDetail(reportId: string) {
    const { getStudentPublishedReportDetailQuery } = await import(
      '@/modules/reports/queries'
    );
    return getStudentPublishedReportDetailQuery(reportId);
  },
};

export const parentPortalService = {
  async listTutorParentInvitations(
    classId?: string,
  ): Promise<
    import('@/modules/parents/contracts/parent-contract').ParentInvitationSummaryDTO[]
  > {
    const { listTutorParentInvitationsQuery } = await import('@/modules/parents/queries');
    return listTutorParentInvitationsQuery(classId);
  },

  async listTutorParentLinkRequests(
    status?:
      | import('@/modules/parents/contracts/parent-contract').ParentLinkRequestStatus
      | 'ALL',
  ): Promise<
    import('@/modules/parents/contracts/parent-contract').ParentLinkRequestDTO[]
  > {
    const { listTutorParentLinkRequestsQuery } = await import('@/modules/parents/queries');
    return listTutorParentLinkRequestsQuery(status);
  },

  async listTutorActiveParentLinks(classId?: string) {
    const { listTutorActiveParentLinksQuery } = await import('@/modules/parents/queries');
    return listTutorActiveParentLinksQuery(classId);
  },

  async listTutorParentLeaveRequests(
    status?:
      | import('@/modules/parents/contracts/parent-contract').ParentLeaveRequestStatus
      | 'ALL',
  ): Promise<
    import('@/modules/parents/contracts/parent-contract').ParentLeaveRequestDTO[]
  > {
    const { listTutorParentLeaveRequestsQuery } = await import('@/modules/parents/queries');
    return listTutorParentLeaveRequestsQuery(status);
  },

  async listTutorParentPedagogicalNotes(
    classId?: string,
  ): Promise<
    import('@/modules/parents/contracts/parent-contract').ParentPedagogicalNoteDTO[]
  > {
    const { listTutorParentPedagogicalNotesQuery } = await import(
      '@/modules/parents/queries'
    );
    return listTutorParentPedagogicalNotesQuery(classId);
  },

  async listParentLinkedChildren(): Promise<
    import('@/modules/parents/contracts/parent-contract').ParentLinkedChildSummaryDTO[]
  > {
    const { listParentLinkedChildrenQuery } = await import('@/modules/parents/queries');
    return listParentLinkedChildrenQuery();
  },

  async getParentChildOverviewBundle(
    parentLinkId?: string,
  ): Promise<
    import('@/modules/parents/contracts/parent-contract').ParentChildOverviewBundleDTO | null
  > {
    const { getParentChildOverviewBundleQuery } = await import('@/modules/parents/queries');
    return getParentChildOverviewBundleQuery(parentLinkId);
  },

  async getParentReportDetail(parentLinkId: string, reportId: string) {
    const { getParentReportDetailQuery } = await import('@/modules/parents/queries');
    return getParentReportDetailQuery(parentLinkId, reportId);
  },
};

export const tuitionService = {
  async listTutorFeePlans(
    classId?: string,
  ): Promise<import('@/modules/tuition/contracts/tuition-contract').FeePlanDTO[]> {
    const { listTutorFeePlansQuery } = await import('@/modules/tuition/queries');
    return listTutorFeePlansQuery(classId);
  },

  async listTutorTuitionCharges(filters?: {
    classId?: string;
    studentProfileId?: string;
    status?:
      | import('@/modules/tuition/contracts/tuition-contract').TuitionChargeStatus
      | 'ALL';
    billingMonth?: string;
  }): Promise<
    import('@/modules/tuition/contracts/tuition-contract').TuitionChargeSummaryDTO[]
  > {
    const { listTutorTuitionChargesQuery } = await import('@/modules/tuition/queries');
    return listTutorTuitionChargesQuery(filters);
  },

  async getTutorTuitionChargeDetail(
    chargeId: string,
  ): Promise<
    import('@/modules/tuition/contracts/tuition-contract').TuitionChargeDetailDTO | null
  > {
    const { getTutorTuitionChargeDetailQuery } = await import('@/modules/tuition/queries');
    return getTutorTuitionChargeDetailQuery(chargeId);
  },

  async listTutorBankAccounts(): Promise<
    import('@/modules/tuition/contracts/tuition-contract').TutorBankAccountDTO[]
  > {
    const { listTutorBankAccountsQuery } = await import('@/modules/tuition/queries');
    return listTutorBankAccountsQuery();
  },

  async getTutorFinanceAnalytics(
    window?: import('@/modules/tuition/contracts/tuition-contract').RevenuePeriodWindow,
  ): Promise<
    import('@/modules/tuition/contracts/tuition-contract').TutorFinanceAnalyticsBundleDTO
  > {
    const { getTutorFinanceAnalyticsQuery } = await import('@/modules/tuition/queries');
    return getTutorFinanceAnalyticsQuery(window);
  },

  async getParentChildTuitionBundle(
    parentLinkId?: string,
  ): Promise<
    import('@/modules/tuition/contracts/tuition-contract').ParentChildTuitionBundleDTO | null
  > {
    const { getParentChildTuitionBundleQuery } = await import('@/modules/tuition/queries');
    return getParentChildTuitionBundleQuery(parentLinkId);
  },
};

export const notificationService = {
  async listChatThreads(): Promise<
    import('@/modules/notifications/contracts/notification-contract').ChatThreadSummaryDTO[]
  > {
    const { listChatThreadsQuery } = await import('@/modules/notifications/queries');
    return listChatThreadsQuery();
  },

  async getChatThreadDetail(
    threadId: string,
  ): Promise<
    import('@/modules/notifications/contracts/notification-contract').ChatThreadDetailDTO | null
  > {
    const { getChatThreadDetailQuery } = await import('@/modules/notifications/queries');
    return getChatThreadDetailQuery(threadId);
  },

  async searchChatMessages(
    query: string,
    threadId?: string,
  ): Promise<
    import('@/modules/notifications/contracts/notification-contract').ChatMessageDTO[]
  > {
    const { searchChatMessagesQuery } = await import('@/modules/notifications/queries');
    return searchChatMessagesQuery(query, threadId);
  },

  async listAnnouncements(
    classId?: string,
  ): Promise<
    import('@/modules/notifications/contracts/notification-contract').AnnouncementDTO[]
  > {
    const { listAnnouncementsQuery } = await import('@/modules/notifications/queries');
    return listAnnouncementsQuery(classId);
  },

  async getNotificationInboxBundle(): Promise<
    import('@/modules/notifications/contracts/notification-contract').NotificationInboxBundleDTO
  > {
    const { getNotificationInboxBundleQuery } = await import(
      '@/modules/notifications/queries'
    );
    return getNotificationInboxBundleQuery();
  },
};

export const aiService = {
  async getTutorEntitlement(): Promise<
    import('@/modules/ai/contracts/ai-contract').TutorEntitlementDTO
  > {
    const { getTutorEntitlementQuery } = await import('@/modules/ai/queries');
    return getTutorEntitlementQuery();
  },

  async listTutorAiDrafts(filters?: {
    kind?: import('@/modules/ai/contracts/ai-contract').AiDraftKind | 'ALL';
    reviewStatus?:
      | import('@/modules/ai/contracts/ai-contract').AiReviewStatus
      | 'ALL';
  }): Promise<import('@/modules/ai/contracts/ai-contract').AiDraftRecordDTO[]> {
    const { listTutorAiDraftsQuery } = await import('@/modules/ai/queries');
    return listTutorAiDraftsQuery(filters);
  },

  async getTutorAiDraftDetail(
    draftId: string,
  ): Promise<import('@/modules/ai/contracts/ai-contract').AiDraftRecordDTO | null> {
    const { getTutorAiDraftDetailQuery } = await import('@/modules/ai/queries');
    return getTutorAiDraftDetailQuery(draftId);
  },

  async listTutorClassAiPolicies(): Promise<
    import('@/modules/ai/contracts/ai-contract').ClassAiPolicyDTO[]
  > {
    const { listTutorClassAiPoliciesQuery } = await import('@/modules/ai/queries');
    return listTutorClassAiPoliciesQuery();
  },

  async getStudentAiWorkspaceBundle(): Promise<
    import('@/modules/ai/contracts/ai-contract').StudentAiWorkspaceBundleDTO
  > {
    const { getStudentAiWorkspaceBundleQuery } = await import('@/modules/ai/queries');
    return getStudentAiWorkspaceBundleQuery();
  },
};

export const opsService = {
  async getSystemHealthProbe(): Promise<
    import('@/modules/ops/contracts/ops-contract').SystemHealthProbeDTO
  > {
    const { getSystemHealthProbeQuery } = await import('@/modules/ops/queries');
    return getSystemHealthProbeQuery();
  },

  async getOpsObservatoryBundle(): Promise<
    import('@/modules/ops/contracts/ops-contract').OpsObservatoryBundleDTO
  > {
    const { getOpsObservatoryBundleQuery } = await import('@/modules/ops/queries');
    return getOpsObservatoryBundleQuery();
  },

  async listRoleOnboardingGuides(): Promise<
    import('@/modules/ops/contracts/ops-contract').RoleOnboardingGuideSectionDTO[]
  > {
    const { listRoleOnboardingGuidesQuery } = await import('@/modules/ops/queries');
    return listRoleOnboardingGuidesQuery();
  },

  async listUserFeedbackReports(
    status?:
      | import('@/modules/ops/contracts/ops-contract').FeedbackStatus
      | 'ALL',
  ): Promise<import('@/modules/ops/contracts/ops-contract').UserFeedbackReportDTO[]> {
    const { listUserFeedbackReportsQuery } = await import('@/modules/ops/queries');
    return listUserFeedbackReportsQuery(status);
  },
};
