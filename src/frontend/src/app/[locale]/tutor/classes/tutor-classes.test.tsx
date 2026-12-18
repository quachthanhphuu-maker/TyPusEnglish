import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it, vi } from 'vitest';
import enMessages from '../../../../../messages/en.json';
import viMessages from '../../../../../messages/vi.json';

vi.mock('@/components/tutor/class-assignments-section', () => ({
  ClassAssignmentsSection: () => <div data-testid="class-assignments-section" />,
}));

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
  it('renders active and archived classes with simplified fields, invite link button, and pending request counts', () => {
    const html = renderToStaticMarkup(
      <NextIntlClientProvider locale="en" timeZone="Asia/Ho_Chi_Minh" messages={enMessages}>
        <TutorClassesClient
          locale="en"
          initialClasses={SYNTHETIC_TUTOR_CLASSES}
        />
      </NextIntlClientProvider>,
    );

    expect(html).toContain(SYNTHETIC_TUTOR_CLASSES[0].name);
    expect(html).toContain('Toán Học &amp; Tư Duy Logic 10A');
    expect(html).toContain('Invite link');
    expect(html).toContain('1 pending');
    expect(html).not.toContain('href="/en/tutor/classes/cls_01"');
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

  it('renders SMALL_GROUP class detail header, navigation links, and assignments section', () => {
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

    expect(html).toContain('Toán Học &amp; Tư Duy Logic 10A');
    expect(html).toContain('href="/vi/tutor/classes/cls_02/lessons"');
    expect(html).toContain('href="/vi/tutor/classes/cls_02/reports"');
    expect(html).toContain('href="/vi/tutor/classes/cls_02/tuition"');
    expect(html).toContain('data-testid="class-assignments-section"');
  });

  it('renders ONE_TO_ONE class detail header with invite link button and class workspace links', () => {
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

    expect(html).toContain('1:1 Tutoring');
    expect(html).toContain('Get invite link / code');
    expect(html).toContain('href="/en/tutor/classes/cls_01/tuition"');
  });

  it('renders TutorStudentsClient with roster filters and student cards', () => {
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
    expect(html).toContain('Trần Gia Bảo');
    expect(html).toContain('Lê Thảo Nhi');
  });
});
