import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it, vi } from 'vitest';
import enMessages from '../../../../../messages/en.json';
import viMessages from '../../../../../messages/vi.json';

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
  }),
  usePathname: () => '/vi/tutor/classes',
}));

vi.mock('@/modules/classes/actions', () => ({
  createClassAction: vi.fn(),
  updateClassAction: vi.fn(),
  archiveClassAction: vi.fn(),
  restoreClassAction: vi.fn(),
  createStudentProfileAction: vi.fn(),
  updateStudentProfileAction: vi.fn(),
  enrollStudentInClassAction: vi.fn(),
  removeStudentFromClassAction: vi.fn(),
  issueDirectStudentInviteAction: vi.fn(),
  rotateClassJoinCodeAction: vi.fn(),
  revokeClassInvitationAction: vi.fn(),
  resolveClassJoinRequestAction: vi.fn(),
}));

import {
  SYNTHETIC_TUTOR_CLASSES,
  SYNTHETIC_TUTOR_STUDENTS,
  filterTutorClasses,
  filterTutorStudents,
  getSyntheticClassJoinRequests,
  getSyntheticDirectInvites,
  getSyntheticTutorClassDetail,
} from '@/modules/dashboards/lib/classes-ui-helpers';
import { TutorClassesClient } from './tutor-classes-client';
import { TutorClassDetailClient } from './[classId]/tutor-class-detail-client';
import { TutorStudentsClient } from '../students/tutor-students-client';

describe('Tutor Classes, Class Detail, and Student Profiles UI', () => {
  it('renders active and archived classes with proficiency badges, tags, and pending request counts', () => {
    const html = renderToStaticMarkup(
      <NextIntlClientProvider locale="en" timeZone="Asia/Ho_Chi_Minh" messages={enMessages}>
        <TutorClassesClient
          locale="en"
          initialClasses={SYNTHETIC_TUTOR_CLASSES}
        />
      </NextIntlClientProvider>,
    );

    expect(html).toContain('Advanced English Communication 1:1');
    expect(html).toContain('Mathematics &amp; Logical Thinking 10A');
    expect(html).toContain('IELTS 6.5');
    expect(html).toContain('Upper-Intermediate (B2)');
    expect(html).toContain('1 pending');
    expect(html).toContain('href="/en/tutor/classes/cls_01"');
  });

  it('filters tutor classes by status, classType, subjectCode, and search query', () => {
    expect(
      filterTutorClasses(SYNTHETIC_TUTOR_CLASSES, { status: 'ARCHIVED' }),
    ).toHaveLength(1);
    expect(
      filterTutorClasses(SYNTHETIC_TUTOR_CLASSES, { classType: 'ONE_TO_ONE' }),
    ).toHaveLength(1);
    expect(
      filterTutorClasses(SYNTHETIC_TUTOR_CLASSES, { subjectCode: 'MATH' }),
    ).toHaveLength(1);
    expect(
      filterTutorClasses(SYNTHETIC_TUTOR_CLASSES, { search: 'IELTS 6.5' })[0]?.id,
    ).toBe('cls_01');
  });

  it('renders SMALL_GROUP class detail with roster, join code controls, and candidate profile linking', () => {
    const detail = getSyntheticTutorClassDetail('cls_02')!;
    const joinRequests = getSyntheticClassJoinRequests('cls_02');

    const html = renderToStaticMarkup(
      <NextIntlClientProvider locale="vi" timeZone="Asia/Ho_Chi_Minh" messages={viMessages}>
        <TutorClassDetailClient
          locale="vi"
          initialDetail={detail}
          initialJoinRequests={joinRequests}
          initialDirectInvitations={[]}
          initialAvailableStudents={[SYNTHETIC_TUTOR_STUDENTS[0]]}
        />
      </NextIntlClientProvider>,
    );

    expect(html).toContain('Trần Gia Bảo');
    expect(html).toContain('Lê Thảo Nhi');
    expect(html).toContain('TYP-••9M');
    expect(html).toContain('Phạm Quốc Khánh');
    expect(html).toContain('Gắn với hồ sơ thủ công: Trần Gia Bảo (Lớp 10)');
  });

  it('enforces 1:1 personal-invite-only notice on ONE_TO_ONE class detail', () => {
    const detail = getSyntheticTutorClassDetail('cls_01')!;
    const invites = getSyntheticDirectInvites('cls_01');

    const html = renderToStaticMarkup(
      <NextIntlClientProvider locale="en" timeZone="Asia/Ho_Chi_Minh" messages={enMessages}>
        <TutorClassDetailClient
          locale="en"
          initialDetail={detail}
          initialJoinRequests={[]}
          initialDirectInvitations={invites}
          initialAvailableStudents={[]}
        />
      </NextIntlClientProvider>,
    );

    expect(html).toContain(
      '1:1 classes exclusively use personal invite links above',
    );
    expect(html).toContain('minh.anh.synthetic@example.test');
  });

  it('renders TutorStudentsClient with roster filters, learningGoals, private tutorNotes, and enrollments', () => {
    const selected = SYNTHETIC_TUTOR_STUDENTS[0];
    const summaries = SYNTHETIC_TUTOR_STUDENTS.map(
      ({ tutorNotes: _n, enrollments: _e, ...rest }) => rest,
    );

    expect(
      filterTutorStudents(summaries, { accountState: 'LINKED' }),
    ).toHaveLength(1);
    expect(
      filterTutorStudents(summaries, { accountState: 'MANUAL' }),
    ).toHaveLength(2);

    const html = renderToStaticMarkup(
      <NextIntlClientProvider locale="vi" timeZone="Asia/Ho_Chi_Minh" messages={viMessages}>
        <TutorStudentsClient
          locale="vi"
          initialStudents={summaries}
          activeClasses={SYNTHETIC_TUTOR_CLASSES.filter((c) => c.status === 'ACTIVE')}
          selectedProfile={selected}
        />
      </NextIntlClientProvider>,
    );

    expect(html).toContain('Nguyễn Minh Anh');
    expect(html).toContain(selected.learningGoals!);
    expect(html).toContain(selected.tutorNotes!);
    expect(html).toContain('Tiếng Anh Giao Tiếp Nâng Cao 1-1');
  });
});
