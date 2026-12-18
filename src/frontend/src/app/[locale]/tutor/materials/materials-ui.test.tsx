import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import enMessages from '../../../../../messages/en.json';
import viMessages from '../../../../../messages/vi.json';
import type {
  LessonPlanDTO,
  MaterialDetailDTO,
  MaterialFolderDTO,
  MaterialSummaryDTO,
  StudentMaterialDetailDTO,
} from '@/modules/materials/contracts/material-contract';
import type {
  TutorClassSummaryDTO,
  TutorStudentProfileDTO,
} from '@/modules/classes/contracts/class-contract';
import type { ClassSummaryDTO } from '@/types';

const mockRefs = vi.hoisted(() => ({
  logMaterialViewAction: vi.fn(),
  getStudentMaterialDetail: vi.fn(),
  listStudentSharedMaterials: vi.fn(),
  getChildren: vi.fn(),
  getParentChildOverviewBundleQuery: vi.fn(async () => null),
}));

vi.mock('server-only', () => ({}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
  }),
  usePathname: () => '/vi/tutor/materials',
}));

vi.mock('@/modules/materials/actions', () => ({
  createFolderAction: vi.fn(),
  createMaterialAction: vi.fn(),
  updateMaterialAction: vi.fn(),
  deleteMaterialAction: vi.fn(),
  duplicateMaterialAction: vi.fn(),
  toggleMaterialFavoriteAction: vi.fn(),
  shareMaterialAction: vi.fn(),
  revokeMaterialShareAction: vi.fn(),
  logMaterialViewAction: mockRefs.logMaterialViewAction,
  createFlashcardSetAction: vi.fn(),
  createLessonPlanAction: vi.fn(),
  updateLessonPlanAction: vi.fn(),
}));

vi.mock('@/services/api-client', () => ({
  materialService: {
    getStudentMaterialDetail: mockRefs.getStudentMaterialDetail,
    listStudentSharedMaterials: mockRefs.listStudentSharedMaterials,
  },
  parentService: {
    getChildren: mockRefs.getChildren,
  },
}));

vi.mock('@/modules/parents/queries', () => ({
  getParentChildOverviewBundleQuery: mockRefs.getParentChildOverviewBundleQuery,
}));

vi.mock('@/modules/parents/actions', () => ({
  redeemParentInvitationAction: vi.fn(),
  submitParentLinkRequestAction: vi.fn(),
}));

import { TutorMaterialsClient } from './tutor-materials-client';
import { MaterialDetailClient } from './[materialId]/material-detail-client';
import { TeachingToolsClient } from './tools/teaching-tools-client';
import { WhiteboardClient } from './whiteboard/whiteboard-client';
import { StudentMaterialsClient } from '../../student/materials/student-materials-client';
import { StudentMaterialDetailClient } from '../../student/materials/[materialId]/student-material-detail-client';
import StudentMaterialDetailPage from '../../student/materials/[materialId]/page';
import ParentMaterialsPage from '../../parent/materials/page';
import { ParentMaterialsClient } from '../../parent/materials/parent-materials-client';

const SAMPLE_FOLDERS: MaterialFolderDTO[] = [
  {
    id: 'fld_01',
    name: 'IELTS Reading',
    parentId: null,
    materialCount: 2,
    createdAt: '2026-11-20T09:00:00.000Z',
    updatedAt: '2026-11-20T09:00:00.000Z',
  },
];

const SAMPLE_MATERIALS: MaterialSummaryDTO[] = [
  {
    id: 'mat_pdf_01',
    title: 'Grammar Practice Sheet',
    description: 'Present perfect vs past simple drills',
    materialType: 'DOCUMENT',
    subjectCode: 'ENGLISH',
    gradeLevel: 'Grade 10',
    proficiencyLevel: 'INTERMEDIATE',
    tags: ['grammar', 'pdf'],
    attachmentId: 'att_01',
    fileUrl: null,
    downloadUrl: '/api/v1/materials/mat_pdf_01/download',
    previewUrl: '/api/v1/materials/mat_pdf_01/download?disposition=inline',
    fileName: 'grammar-sheet.pdf',
    fileSize: 512000,
    mimeType: 'application/pdf',
    isFavorite: true,
    folderId: 'fld_01',
    folderName: 'IELTS Reading',
    shareCount: 1,
    viewCount: 4,
    createdAt: '2026-11-25T10:00:00.000Z',
    updatedAt: '2026-11-25T10:00:00.000Z',
  },
  {
    id: 'mat_audio_01',
    title: 'Listening Section 1 Drill',
    description: 'Accommodation booking dialogue',
    materialType: 'AUDIO',
    subjectCode: 'ENGLISH',
    gradeLevel: 'Grade 11',
    proficiencyLevel: 'UPPER_INTERMEDIATE',
    tags: ['listening', 'audio'],
    attachmentId: 'att_02',
    fileUrl: null,
    downloadUrl: '/api/v1/materials/mat_audio_01/download',
    previewUrl: '/api/v1/materials/mat_audio_01/download?disposition=inline',
    fileName: 'listening-sec1.mp3',
    fileSize: 2048000,
    mimeType: 'audio/mpeg',
    isFavorite: false,
    folderId: null,
    folderName: null,
    shareCount: 2,
    viewCount: 9,
    createdAt: '2026-11-26T10:00:00.000Z',
    updatedAt: '2026-11-26T10:00:00.000Z',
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
    status: 'ACTIVE',
    maxStudents: 8,
    studentCount: 4,
    pendingJoinRequestsCount: 0,
    timezone: 'Asia/Ho_Chi_Minh',
    archivedAt: null,
  },
];

const SAMPLE_STUDENTS: TutorStudentProfileDTO[] = [
  {
    id: 'sp_01',
    fullName: 'Nguyễn Minh Anh',
    displayName: 'Minh Anh',
    hasAccount: true,
    linkedAt: '2026-11-10T10:00:00.000Z',
    contactEmail: 'minhanh.synthetic@example.test',
    contactPhone: null,
    gradeLevel: 'Grade 10',
    proficiencyLevel: 'INTERMEDIATE',
    proficiencyTag: 'IELTS 6.0',
    learningGoals: 'Build listening fluency',
    status: 'ACTIVE',
    activeClassCount: 1,
    linkedParentsCount: 0,
  },
];

const SAMPLE_LESSON_PLANS: LessonPlanDTO[] = [
  {
    id: 'lp_01',
    title: 'Speaking Part 2 Cue Card Plan',
    subjectCode: 'ENGLISH',
    gradeLevel: 'Grade 11',
    durationMinutes: 60,
    objectives: ['Structure 2-minute monologue clearly'],
    timelineStages: [
      { name: 'Warm-up', durationMinutes: 10, description: 'Rapid Q&A' },
    ],
    attachedMaterialIds: ['mat_pdf_01'],
    notes: 'Record 2-minute voice memo',
    createdAt: '2026-11-24T10:00:00.000Z',
    updatedAt: '2026-11-24T10:00:00.000Z',
  },
];

describe('Module 03 Learning Materials & Teaching Tools UI (Wave 1)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders TutorMaterialsClient in English and Vietnamese with real folder & upload actions (no mock URLs)', () => {
    const enHtml = renderToStaticMarkup(
      <NextIntlClientProvider locale="en" timeZone="Asia/Ho_Chi_Minh" messages={enMessages}>
        <TutorMaterialsClient
          locale="en"
          initialMaterials={SAMPLE_MATERIALS}
          initialFolders={SAMPLE_FOLDERS}
          classes={SAMPLE_CLASSES}
          students={SAMPLE_STUDENTS}
        />
      </NextIntlClientProvider>,
    );

    expect(enHtml).toContain('Learning Materials &amp; Teaching Tools');
    expect(enHtml).toContain('Grammar Practice Sheet');
    expect(enHtml).toContain('Listening Section 1 Drill');
    expect(enHtml).toContain('IELTS Reading');
    expect(enHtml).toContain('Upload Material');
    expect(enHtml).toContain('Create Flashcards');
    expect(enHtml).not.toContain('/mock/sample.pdf');

    const viHtml = renderToStaticMarkup(
      <NextIntlClientProvider locale="vi" timeZone="Asia/Ho_Chi_Minh" messages={viMessages}>
        <TutorMaterialsClient
          locale="vi"
          initialMaterials={SAMPLE_MATERIALS}
          initialFolders={SAMPLE_FOLDERS}
          classes={SAMPLE_CLASSES}
          students={SAMPLE_STUDENTS}
        />
      </NextIntlClientProvider>,
    );

    expect(viHtml).toContain('Kho tài liệu &amp; Công cụ giảng dạy');
    expect(viHtml).toContain('Tải tài liệu lên');
  });

  it('renders real in-app PDF iframe, image preview, and HTML5 audio player in MaterialDetailClient without fake fallback data', () => {
    const pdfDetail: MaterialDetailDTO = {
      ...SAMPLE_MATERIALS[0],
      shares: [],
      viewLogs: [],
      flashcardSet: null,
      audioMetadata: null,
    };

    const pdfHtml = renderToStaticMarkup(
      <NextIntlClientProvider locale="en" timeZone="Asia/Ho_Chi_Minh" messages={enMessages}>
        <MaterialDetailClient
          locale="en"
          initialDetail={pdfDetail}
          classes={SAMPLE_CLASSES}
          students={SAMPLE_STUDENTS}
        />
      </NextIntlClientProvider>,
    );

    expect(pdfHtml).toContain('<iframe');
    expect(pdfHtml).toContain('/api/v1/materials/mat_pdf_01/download?disposition=inline');
    expect(pdfHtml).toContain('/api/v1/materials/mat_pdf_01/download');

    const imgDetail: MaterialDetailDTO = {
      ...SAMPLE_MATERIALS[0],
      id: 'mat_img_01',
      title: 'Tenses Diagram',
      materialType: 'IMAGE',
      mimeType: 'image/png',
      fileName: 'tenses.png',
      previewUrl: '/api/v1/materials/mat_img_01/download?disposition=inline',
      downloadUrl: '/api/v1/materials/mat_img_01/download',
      shares: [],
      viewLogs: [],
    };

    const imgHtml = renderToStaticMarkup(
      <NextIntlClientProvider locale="en" timeZone="Asia/Ho_Chi_Minh" messages={enMessages}>
        <MaterialDetailClient
          locale="en"
          initialDetail={imgDetail}
          classes={SAMPLE_CLASSES}
          students={SAMPLE_STUDENTS}
        />
      </NextIntlClientProvider>,
    );

    expect(imgHtml).toContain('<img');
    expect(imgHtml).toContain('/api/v1/materials/mat_img_01/download?disposition=inline');

    const audioDetail: MaterialDetailDTO = {
      ...SAMPLE_MATERIALS[1],
      shares: [],
      viewLogs: [],
      audioMetadata: { durationSeconds: 120, transcripts: [], loopPoints: null },
    };

    const audioHtml = renderToStaticMarkup(
      <NextIntlClientProvider locale="en" timeZone="Asia/Ho_Chi_Minh" messages={enMessages}>
        <MaterialDetailClient
          locale="en"
          initialDetail={audioDetail}
          classes={SAMPLE_CLASSES}
          students={SAMPLE_STUDENTS}
        />
      </NextIntlClientProvider>,
    );

    expect(audioHtml).toContain('<audio');
    expect(audioHtml).toContain('/api/v1/materials/mat_audio_01/download?disposition=inline');
    expect(audioHtml).toContain('0.5x');
    expect(audioHtml).toContain('0.75x');
    expect(audioHtml).toContain('1x');
    expect(audioHtml).toContain('1.25x');
    expect(audioHtml).toContain('1.5x');
    expect(audioHtml).toContain('2x');
    expect(audioHtml).toContain('Set A');
    expect(audioHtml).toContain('Set B');
    expect(audioHtml).toContain('No timestamped transcript has been added to this audio material yet.');
    expect(audioHtml).not.toContain('Hello everyone, welcome back to our daily English listening drill.');
  });

  it('renders TeachingToolsClient with 6 audio speeds, A-B loop controls, tabs for dictionary/worksheet/lessonPlan, and WhiteboardClient', () => {
    const toolsHtml = renderToStaticMarkup(
      <NextIntlClientProvider locale="vi" timeZone="Asia/Ho_Chi_Minh" messages={viMessages}>
        <TeachingToolsClient
          locale="vi"
          initialLessonPlans={SAMPLE_LESSON_PLANS}
          materials={SAMPLE_MATERIALS}
        />
      </NextIntlClientProvider>,
    );

    expect(toolsHtml).toContain('<audio');
    expect(toolsHtml).toContain('0.5x');
    expect(toolsHtml).toContain('0.75x');
    expect(toolsHtml).toContain('1x');
    expect(toolsHtml).toContain('1.25x');
    expect(toolsHtml).toContain('1.5x');
    expect(toolsHtml).toContain('2x');
    expect(toolsHtml).toContain('Đặt A');
    expect(toolsHtml).toContain('Đặt B');
    expect(toolsHtml).toContain('Từ điển Anh–Việt');
    expect(toolsHtml).toContain('Phiếu in bài tập');
    expect(toolsHtml).toContain('Soạn giáo án');

    const wbHtml = renderToStaticMarkup(
      <NextIntlClientProvider locale="en" timeZone="Asia/Ho_Chi_Minh" messages={enMessages}>
        <WhiteboardClient locale="en" />
      </NextIntlClientProvider>,
    );

    expect(wbHtml).toContain('Interactive Whiteboard');
    expect(wbHtml).toContain('<canvas');
    expect(wbHtml).toContain('Export PNG');
    expect(wbHtml).toContain('14px');
  });

  it('renders StudentMaterialsClient and StudentMaterialDetailClient with StudentMaterialDetailDTO without exposing tutor shares/viewLogs', async () => {
    const studentClasses: ClassSummaryDTO[] = [
      {
        id: 'cls_01',
        name: 'IELTS Foundation 10A',
        subject: 'English',
        gradeLevel: 'Grade 10',
        classType: 'SMALL_GROUP',
        studentCount: 4,
      },
    ];

    const feedHtml = renderToStaticMarkup(
      <NextIntlClientProvider locale="en" timeZone="Asia/Ho_Chi_Minh" messages={enMessages}>
        <StudentMaterialsClient
          locale="en"
          initialMaterials={SAMPLE_MATERIALS}
          classes={studentClasses}
        />
      </NextIntlClientProvider>,
    );

    expect(feedHtml).toContain('Classroom Learning Materials');
    expect(feedHtml).toContain('Quick English–Vietnamese Dictionary');
    expect(feedHtml).toContain('Grammar Practice Sheet');

    const studentDetail: StudentMaterialDetailDTO = {
      id: 'mat_audio_01',
      title: 'Listening Section 1 Drill',
      description: 'Accommodation booking dialogue',
      materialType: 'AUDIO',
      subjectCode: 'ENGLISH',
      gradeLevel: 'Grade 11',
      proficiencyLevel: 'UPPER_INTERMEDIATE',
      tags: ['listening'],
      fileName: 'listening-sec1.mp3',
      fileSize: 2048000,
      mimeType: 'audio/mpeg',
      downloadUrl: '/api/v1/materials/mat_audio_01/download',
      previewUrl: '/api/v1/materials/mat_audio_01/download?disposition=inline',
      flashcardSet: null,
      audioMetadata: {
        durationSeconds: 180,
        transcripts: [
          { startTime: 0, endTime: 12, text: 'Welcome to accommodation services.' },
        ],
        loopPoints: null,
      },
      createdAt: '2026-11-26T10:00:00.000Z',
      updatedAt: '2026-11-26T10:00:00.000Z',
    };

    const detailHtml = renderToStaticMarkup(
      <NextIntlClientProvider locale="en" timeZone="Asia/Ho_Chi_Minh" messages={enMessages}>
        <StudentMaterialDetailClient locale="en" detail={studentDetail} />
      </NextIntlClientProvider>,
    );

    expect(detailHtml).toContain('<audio');
    expect(detailHtml).toContain('/api/v1/materials/mat_audio_01/download');
    expect(detailHtml).toContain('Welcome to accommodation services.');
    expect(detailHtml).toContain('0.5x');
    expect(detailHtml).toContain('2x');
    expect(detailHtml).not.toContain('Share Target');
    expect(detailHtml).not.toContain('Audit Trail');

    // Verify RSC page does NOT call logMaterialViewAction during server render and redacts tutor fields
    mockRefs.getStudentMaterialDetail.mockResolvedValueOnce({
      ...studentDetail,
      shares: [{ id: 'shr_secret', targetName: 'Secret Student' }],
      viewLogs: [{ id: 'vl_secret', viewerName: 'Other Student' }],
    });

    const element = (await StudentMaterialDetailPage({
      params: { locale: 'en', materialId: 'mat_audio_01' },
    })) as React.ReactElement<{ detail: Record<string, unknown> }>;

    expect(mockRefs.logMaterialViewAction).not.toHaveBeenCalled();
    expect(element.props.detail.shares).toBeUndefined();
    expect(element.props.detail.viewLogs).toBeUndefined();
  });

  it('renders ParentMaterialsPage bilingual child-linking empty state when unlinked without calling student material queries', async () => {
    const pageEl = await ParentMaterialsPage({ params: { locale: 'vi' } });
    expect(pageEl).toBeTruthy();
    expect(mockRefs.listStudentSharedMaterials).not.toHaveBeenCalled();
    expect(mockRefs.getChildren).not.toHaveBeenCalled();

    const viHtml = renderToStaticMarkup(
      <NextIntlClientProvider locale="vi" timeZone="Asia/Ho_Chi_Minh" messages={viMessages}>
        <ParentMaterialsClient locale="vi" bundle={null} />
      </NextIntlClientProvider>,
    );
    expect(viHtml).toContain('Chưa có hồ sơ con nào được liên kết');

    const enHtml = renderToStaticMarkup(
      <NextIntlClientProvider locale="en" timeZone="Asia/Ho_Chi_Minh" messages={enMessages}>
        <ParentMaterialsClient locale="en" bundle={null} />
      </NextIntlClientProvider>,
    );
    expect(enHtml).toContain('No linked children yet');
  });
});
