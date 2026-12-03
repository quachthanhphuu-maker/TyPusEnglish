import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import enMessages from '../../../messages/en.json';
import viMessages from '../../../messages/vi.json';

const navMocks = vi.hoisted(() => ({
  pathname: '/vi/tutor/classes',
  push: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  usePathname: () => navMocks.pathname,
  useRouter: () => ({
    push: navMocks.push,
    refresh: navMocks.refresh,
  }),
}));

vi.mock('@/modules/accounts/actions', () => ({
  logoutAction: vi.fn(),
}));

import { TutorSidebar } from './tutor-sidebar';
import { TutorTopbar } from './tutor-topbar';

describe('TutorSidebar and TutorTopbar navigation links', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    navMocks.pathname = '/vi/tutor/classes';
  });

  it('links Classes, Student Profiles, and Settings to real routes and highlights active Classes path', () => {
    navMocks.pathname = '/vi/tutor/classes/cls_01';

    const html = renderToStaticMarkup(
      <NextIntlClientProvider locale="vi" timeZone="Asia/Ho_Chi_Minh" messages={viMessages}>
        <TutorSidebar locale="vi" />
      </NextIntlClientProvider>,
    );

    expect(html).toContain('href="/vi/tutor/classes"');
    expect(html).toContain('href="/vi/tutor/students"');
    expect(html).toContain('href="/vi/settings"');
    expect(html).toContain('aria-current="page"');
  });

  it('highlights Student Profiles and Settings when those routes are active in English', () => {
    navMocks.pathname = '/en/tutor/students';

    const studentsHtml = renderToStaticMarkup(
      <NextIntlClientProvider locale="en" timeZone="Asia/Ho_Chi_Minh" messages={enMessages}>
        <TutorSidebar locale="en" />
      </NextIntlClientProvider>,
    );
    expect(studentsHtml).toContain('href="/en/tutor/students"');
    expect(studentsHtml).toContain('Student Profiles');
    expect(studentsHtml).toContain('aria-current="page"');

    navMocks.pathname = '/en/settings';
    const settingsHtml = renderToStaticMarkup(
      <NextIntlClientProvider locale="en" timeZone="Asia/Ho_Chi_Minh" messages={enMessages}>
        <TutorSidebar locale="en" />
      </NextIntlClientProvider>,
    );
    expect(settingsHtml).toContain('href="/en/settings"');
    expect(settingsHtml).toContain('aria-current="page"');
  });

  it('keeps preview mode safe by using anchor links instead of protected portal routes', () => {
    navMocks.pathname = '/vi/preview/tutor';

    const sidebarHtml = renderToStaticMarkup(
      <NextIntlClientProvider locale="vi" timeZone="Asia/Ho_Chi_Minh" messages={viMessages}>
        <TutorSidebar locale="vi" basePath="/vi/preview/tutor" />
      </NextIntlClientProvider>,
    );

    expect(sidebarHtml).toContain('href="/vi/preview/tutor#classes"');
    expect(sidebarHtml).toContain('href="/vi/preview/tutor#students"');
    expect(sidebarHtml).toContain('href="/vi/preview/tutor#settings"');
    expect(sidebarHtml).not.toContain('href="/vi/tutor/classes"');

    const topbarHtml = renderToStaticMarkup(
      <NextIntlClientProvider locale="vi" timeZone="Asia/Ho_Chi_Minh" messages={viMessages}>
        <TutorTopbar locale="vi" userName="Nguyễn Minh Khôi" isPreview />
      </NextIntlClientProvider>,
    );

    expect(topbarHtml).toContain('href="/vi/preview/tutor#classes"');
    expect(topbarHtml).toContain('href="/vi/preview/tutor#settings"');
  });
});
