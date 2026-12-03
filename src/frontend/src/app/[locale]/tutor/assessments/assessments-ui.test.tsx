import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import enMessages from '../../../../../messages/en.json';
import viMessages from '../../../../../messages/vi.json';
import {
  QUESTION_TYPES,
  type ExamDetailDTO,
  type ExamSummaryDTO,
  type StudentAssignmentDetailDTO,
  type StudentAssignmentListItemDTO,
  type StudentQuestionRedactedDTO,
  type TutorAssignmentDetailDTO,
  type TutorAssignmentSummaryDTO,
  type TutorSubmissionDetailDTO,
} from '@/modules/assessments/contracts/assessment-contract';
import type { TutorClassSummaryDTO } from '@/modules/classes/contracts/class-contract';
import type { MaterialSummaryDTO } from '@/modules/materials/contracts/material-contract';

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
  }),
  usePathname: () => '/vi/tutor/assessments',
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock('@/modules/assessments/actions', () => ({
  createExamAction: vi.fn(),
  updateExamAction: vi.fn(),
  duplicateExamAction: vi.fn(),
  archiveExamAction: vi.fn(),
  createAssignmentAction: vi.fn(),
  updateAssignmentAction: vi.fn(),
  publishAssignmentAction: vi.fn(),
  duplicateAssignmentAction: vi.fn(),
  archiveAssignmentAction: vi.fn(),
  grantAssignmentExtensionAction: vi.fn(),
  submitStudentWorkAction: vi.fn(),
  gradeSubmissionAction: vi.fn(),
  tutorRecordOfflineSubmissionAction: vi.fn(),
  publishAssignmentGradesAction: vi.fn(),
}));

import { ExamBankClient } from './exam-bank-client';
import { ExamBuilderClient } from './_components/exam-builder-client';
import { createDefaultQuestion } from './_components/assessment-helpers';
import { TutorAssignmentsClient } from '../assignments/tutor-assignments-client';
import { TutorAssignmentDetailClient } from '../assignments/[assignmentId]/tutor-assignment-detail-client';
import { TutorSubmissionGradingClient } from '../assignments/[assignmentId]/submissions/[submissionId]/tutor-submission-grading-client';
import { StudentAssignmentsView } from '@/modules/dashboards/components/student-assignments-view';
import { StudentAssignmentSolverClient } from '../../student/assignments/[assignmentId]/student-assignment-solver-client';

const SAMPLE_AUDIO_MATERIALS: MaterialSummaryDTO[] = [
  {
    id: 'mat_aud_01',
    title: 'Listening Section 1 Track',
    description: null,
    materialType: 'AUDIO',
    subjectCode: 'ENGLISH',
    gradeLevel: 'Grade 10',
    proficiencyLevel: 'INTERMEDIATE',
    tags: ['audio'],
    fileUrl: null,
    fileName: 'track1.mp3',
    fileSize: 102400,
    mimeType: 'audio/mpeg',
    isFavorite: false,
    folderId: null,
    shareCount: 0,
    viewCount: 0,
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
  },
];

const SAMPLE_EXAMS: ExamSummaryDTO[] = [
  {
    id: 'exm_01',
    title: 'Unit 4 Mixed Skills Check',
    description: 'Covers grammar, listening, reading, and speaking',
    subjectCode: 'ENGLISH',
    gradeLevel: 'Grade 10',
    proficiencyLevel: 'INTERMEDIATE',
    tags: ['unit-4', 'mixed'],
    questionCount: 11,
    totalPoints: 130,
    status: 'ACTIVE',
    createdAt: '2026-12-01T09:00:00.000Z',
    updatedAt: '2026-12-01T09:00:00.000Z',
  },
];

const SAMPLE_CLASSES: TutorClassSummaryDTO[] = [
  {
    id: 'cls_01',
    name: 'IELTS Foundation 10A',
    nameEn: 'IELTS Foundation 10A',
    subjectCode: 'ENGLISH',
    customSubjectLabel: null,
    gradeLevel: 'Grade 10',
    proficiencyLevel: 'INTERMEDIATE',
    proficiencyTag: 'IELTS 6.0',
    classType: 'SMALL_GROUP',
    maxStudents: 8,
    studentCount: 2,
    pendingJoinRequestsCount: 0,
    status: 'ACTIVE',
    timezone: 'Asia/Ho_Chi_Minh',
    archivedAt: null,
  },
];

const ALL_11_EXAM_DETAIL: ExamDetailDTO = {
  ...SAMPLE_EXAMS[0],
  questions: QUESTION_TYPES.map((qType, idx) => {
    const base = createDefaultQuestion(qType, idx);
    return {
      id: `q_${qType}`,
      position: idx,
      questionType: qType,
      prompt: `Sample prompt for ${qType}`,
      points: base.points,
      explanation: `Explanation for ${qType}`,
      rubric: null,
      options: (base.options ?? []).map((o, oIdx) => ({
        id: `opt_${qType}_${oIdx}`,
        position: oIdx,
        text: `Option ${oIdx + 1}`,
        imageUrl: null,
        isCorrect: o.isCorrect,
      })),
      metadata: base.metadata ?? {},
    };
  }),
};

const SAMPLE_ASSIGNMENT_SUMMARY: TutorAssignmentSummaryDTO = {
  id: 'asg_01',
  classId: 'cls_01',
  className: 'IELTS Foundation 10A',
  sourceExamId: 'exm_01',
  currentVersionId: 'ver_01',
  versionNumber: 1,
  title: 'Week 4 Comprehensive Practice',
  subjectCode: 'ENGLISH',
  status: 'PUBLISHED',
  targetScope: 'CLASS',
  openAt: '2026-12-01T08:00:00.000Z',
  dueAt: '2026-12-10T23:59:00.000Z',
  scheduledPublishAt: null,
  publishedAt: '2026-12-01T08:00:00.000Z',
  latePolicy: 'ALLOW_LATE',
  allowResubmission: true,
  totalPoints: 100,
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
  createdAt: '2026-12-01T08:00:00.000Z',
  updatedAt: '2026-12-01T08:00:00.000Z',
};

const SAMPLE_ASSIGNMENT_DETAIL: TutorAssignmentDetailDTO = {
  ...SAMPLE_ASSIGNMENT_SUMMARY,
  instructions: 'Complete all sections before the due date.',
  targetStudentProfileIds: [],
  questions: ALL_11_EXAM_DETAIL.questions.slice(0, 2),
  attachments: [],
  attachedMaterials: [],
  extensions: [],
  rosterStatuses: [
    {
      enrollmentId: 'enr_01',
      studentProfileId: 'sp_01',
      studentName: 'Nguyễn Minh Anh',
      hasAccount: true,
      effectiveDueAt: '2026-12-10T23:59:00.000Z',
      hasExtension: false,
      timingStatus: 'ON_TIME',
      gradingStatus: 'UNGRADED',
      latestSubmissionId: 'sub_01',
      attemptCount: 1,
      submittedAt: '2026-12-02T14:00:00.000Z',
      source: 'STUDENT',
      totalScore: null,
      isGradePublished: false,
    },
    {
      enrollmentId: 'enr_02',
      studentProfileId: 'sp_02',
      studentName: 'Trần Gia Bảo',
      hasAccount: false,
      effectiveDueAt: '2026-12-10T23:59:00.000Z',
      hasExtension: false,
      timingStatus: 'NOT_SUBMITTED',
      gradingStatus: 'UNGRADED',
      latestSubmissionId: null,
      attemptCount: 0,
      submittedAt: null,
      source: null,
      totalScore: 0,
      isGradePublished: false,
    },
  ],
};

const REDACTED_STUDENT_QUESTIONS: StudentQuestionRedactedDTO[] = [
  {
    id: 'q_MCQ_SINGLE',
    position: 0,
    questionType: 'MCQ_SINGLE',
    prompt: 'Choose the correct tense.',
    points: 10,
    options: [
      { id: 'opt_1', position: 0, text: 'have lived' },
      { id: 'opt_2', position: 1, text: 'lived' },
    ],
    metadata: {},
  },
  {
    id: 'q_SPEAKING',
    position: 1,
    questionType: 'SPEAKING',
    prompt: 'Describe your favorite teacher.',
    points: 20,
    options: [],
    metadata: { maxRecordingSeconds: 90 },
  },
];

describe('Module 04 Assessments, Assignments, Grading & Student Solver UI', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders Question Bank and ExamBuilderClient supporting all 11 QuestionType formats', () => {
    const bankHtml = renderToStaticMarkup(
      <NextIntlClientProvider locale="en" timeZone="Asia/Ho_Chi_Minh" messages={enMessages}>
        <ExamBankClient locale="en" initialExams={SAMPLE_EXAMS} />
      </NextIntlClientProvider>,
    );

    expect(bankHtml).toContain('Question Bank &amp; Exam Templates');
    expect(bankHtml).toContain('Unit 4 Mixed Skills Check');
    expect(bankHtml).toContain('Assign Now');

    const builderHtml = renderToStaticMarkup(
      <NextIntlClientProvider locale="vi" timeZone="Asia/Ho_Chi_Minh" messages={viMessages}>
        <ExamBuilderClient
          locale="vi"
          initialExam={ALL_11_EXAM_DETAIL}
          audioMaterials={SAMPLE_AUDIO_MATERIALS}
        />
      </NextIntlClientProvider>,
    );

    expect(builderHtml).toContain('Chỉnh sửa đề thi');
    expect(builderHtml).toContain('Trắc nghiệm (1 đáp án)');
    expect(builderHtml).toContain('Trắc nghiệm (nhiều đáp án)');
    expect(builderHtml).toContain('Điền từ vào chỗ trống');
    expect(builderHtml).toContain('Nối từ với nghĩa / hình');
    expect(builderHtml).toContain('Sắp xếp câu / từ');
    expect(builderHtml).toContain('Đúng / Sai');
    expect(builderHtml).toContain('Viết &amp; Tự luận');
    expect(builderHtml).toContain('Nghe Audio / Video');
    expect(builderHtml).toContain('Nói &amp; Ghi âm');
    expect(builderHtml).toContain('Đọc hiểu');
    expect(builderHtml).toContain('Thẻ từ Flashcard');
  });

  it('renders TutorAssignmentsClient, TutorAssignmentDetailClient (stats, offline entry, publish grades), and SubmissionGradingClient', () => {
    const listHtml = renderToStaticMarkup(
      <NextIntlClientProvider locale="en" timeZone="Asia/Ho_Chi_Minh" messages={enMessages}>
        <TutorAssignmentsClient
          locale="en"
          initialAssignments={[SAMPLE_ASSIGNMENT_SUMMARY]}
          classes={SAMPLE_CLASSES}
          exams={SAMPLE_EXAMS}
          materials={SAMPLE_AUDIO_MATERIALS}
        />
      </NextIntlClientProvider>,
    );

    expect(listHtml).toContain('Week 4 Comprehensive Practice');
    expect(listHtml).toContain('Track &amp; Grade');

    const detailHtml = renderToStaticMarkup(
      <NextIntlClientProvider locale="vi" timeZone="Asia/Ho_Chi_Minh" messages={viMessages}>
        <TutorAssignmentDetailClient
          locale="vi"
          initialDetail={SAMPLE_ASSIGNMENT_DETAIL}
          classes={SAMPLE_CLASSES}
          exams={SAMPLE_EXAMS}
          materials={SAMPLE_AUDIO_MATERIALS}
        />
      </NextIntlClientProvider>,
    );

    expect(detailHtml).toContain('Công bố điểm &amp; Đáp án');
    expect(detailHtml).toContain('Nhập kết quả hộ');
    expect(detailHtml).toContain('Gia hạn');
    expect(detailHtml).toContain('Nguyễn Minh Anh');
    expect(detailHtml).toContain('Trần Gia Bảo');
    expect(detailHtml).toContain('Chưa có TK');
    expect(detailHtml).toContain('Chưa chấm');
    expect(detailHtml).toContain('0 / 100');

    const submissionDetail: TutorSubmissionDetailDTO = {
      submissionId: 'sub_01',
      assignmentId: 'asg_01',
      versionId: 'ver_01',
      enrollmentId: 'enr_01',
      studentProfileId: 'sp_01',
      studentName: 'Nguyễn Minh Anh',
      hasAccount: true,
      attemptNumber: 1,
      isLatest: true,
      source: 'STUDENT',
      enteredByUserId: 'usr_stu_01',
      timingStatus: 'ON_TIME',
      gradingStatus: 'UNGRADED',
      submittedAt: '2026-12-02T14:00:00.000Z',
      submissionNote: 'Please check question 2 speaking audio.',
      attachments: [],
      answers: [
        {
          questionId: 'q_MCQ_SINGLE',
          answerPayload: { questionId: 'q_MCQ_SINGLE', selectedOptionIds: ['opt_1'] },
          isCorrect: true,
          autoGraded: true,
          awardedScore: 10,
          maxPoints: 10,
          feedback: null,
        },
        {
          questionId: 'q_MCQ_MULTIPLE',
          answerPayload: {
            questionId: 'q_MCQ_MULTIPLE',
            speakingAttachmentId: 'att_spk_01',
          },
          isCorrect: null,
          autoGraded: false,
          awardedScore: null,
          maxPoints: 20,
          feedback: null,
        },
      ],
      totalScore: null,
      maxPoints: 30,
      overallFeedback: null,
      gradedAt: null,
      isGradePublished: false,
      attemptHistory: [],
    };

    const gradingHtml = renderToStaticMarkup(
      <NextIntlClientProvider locale="en" timeZone="Asia/Ho_Chi_Minh" messages={enMessages}>
        <TutorSubmissionGradingClient
          locale="en"
          assignment={SAMPLE_ASSIGNMENT_DETAIL}
          initialSubmission={submissionDetail}
        />
      </NextIntlClientProvider>,
    );

    expect(gradingHtml).toContain('Submission Grading Workspace');
    expect(gradingHtml).toContain('Save Grade');
    expect(gradingHtml).toContain('Return for Revision');
    expect(gradingHtml).toContain('/api/v1/assessments/attachments/att_spk_01/download');
  });

  it('hides unpublished scores/answers in StudentAssignmentSolverClient and reveals them after gradesPublishedAt is set', () => {
    const realList: StudentAssignmentListItemDTO[] = [
      {
        assignmentId: 'asg_01',
        classId: 'cls_01',
        className: 'IELTS Foundation 10A',
        tutorName: 'Nguyễn Minh Khôi',
        subjectCode: 'ENGLISH',
        title: 'Week 4 Comprehensive Practice',
        openAt: '2026-12-01T08:00:00.000Z',
        effectiveDueAt: '2026-12-10T23:59:00.000Z',
        hasExtension: false,
        latePolicy: 'ALLOW_LATE',
        canSubmitNow: true,
        timingStatus: 'NOT_SUBMITTED',
        gradingStatus: 'UNGRADED',
        totalPoints: 30,
        publishedScore: null,
        gradesPublishedAt: null,
      },
    ];

    const listHtml = renderToStaticMarkup(
      <NextIntlClientProvider locale="en" timeZone="Asia/Ho_Chi_Minh" messages={enMessages}>
        <StudentAssignmentsView
          locale="en"
          assignments={[]}
          results={[]}
          realAssignments={realList}
        />
      </NextIntlClientProvider>,
    );

    expect(listHtml).toContain('href="/en/student/assignments/asg_01"');
    expect(listHtml).toContain('Open &amp; Solve');

    const unpublishedDetail: StudentAssignmentDetailDTO = {
      ...realList[0],
      instructions: 'Answer carefully.',
      attachments: [],
      attachedMaterials: [],
      questions: REDACTED_STUDENT_QUESTIONS,
      revealedQuestions: null,
      latestSubmission: null,
      attemptHistory: [],
    };

    const hiddenHtml = renderToStaticMarkup(
      <NextIntlClientProvider locale="en" timeZone="Asia/Ho_Chi_Minh" messages={enMessages}>
        <StudentAssignmentSolverClient
          locale="en"
          initialDetail={unpublishedDetail}
        />
      </NextIntlClientProvider>,
    );

    expect(hiddenHtml).toContain('Grades have not been published yet');
    expect(hiddenHtml).toContain('Start Recording');
    expect(hiddenHtml).not.toContain('Official grades have been published');
    expect(hiddenHtml).not.toContain('Expected Answer:');

    const publishedDetail: StudentAssignmentDetailDTO = {
      ...unpublishedDetail,
      canSubmitNow: false,
      timingStatus: 'ON_TIME',
      gradingStatus: 'GRADED',
      publishedScore: 28,
      gradesPublishedAt: '2026-12-03T10:00:00.000Z',
      revealedQuestions: [
        {
          id: 'q_MCQ_SINGLE',
          position: 0,
          questionType: 'MCQ_SINGLE',
          prompt: 'Choose the correct tense.',
          points: 10,
          explanation: 'Use present perfect with since/for.',
          rubric: null,
          options: [
            { id: 'opt_1', position: 0, text: 'have lived', isCorrect: true },
            { id: 'opt_2', position: 1, text: 'lived', isCorrect: false },
          ],
          metadata: {},
        },
      ],
      latestSubmission: {
        submissionId: 'sub_01',
        attemptNumber: 1,
        source: 'STUDENT',
        timingStatus: 'ON_TIME',
        gradingStatus: 'GRADED',
        submittedAt: '2026-12-02T14:00:00.000Z',
        submissionNote: null,
        attachments: [],
        answers: [
          {
            questionId: 'q_MCQ_SINGLE',
            answerPayload: { questionId: 'q_MCQ_SINGLE', selectedOptionIds: ['opt_1'] },
            isCorrect: true,
            awardedScore: 10,
            feedback: 'Great job!',
          },
        ],
        publishedScore: 28,
        publishedOverallFeedback: 'Strong fluency overall.',
      },
    };

    const revealedHtml = renderToStaticMarkup(
      <NextIntlClientProvider locale="en" timeZone="Asia/Ho_Chi_Minh" messages={enMessages}>
        <StudentAssignmentSolverClient
          locale="en"
          initialDetail={publishedDetail}
        />
      </NextIntlClientProvider>,
    );

    expect(revealedHtml).toContain('Official grades have been published');
    expect(revealedHtml).toContain('Your Score: 28 / 30');
    expect(revealedHtml).toContain('Expected Answer:');
    expect(revealedHtml).toContain('have lived');
    expect(revealedHtml).toContain('Use present perfect with since/for.');
    expect(revealedHtml).toContain('Great job!');
  });
});
