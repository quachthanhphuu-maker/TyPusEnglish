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

  it('links simplified TutorSidebar routes and highlights active Classes path', () => {
    navMocks.pathname = '/vi/tutor/classes/cls_01';

    const html = renderToStaticMarkup(
      <NextIntlClientProvider locale="vi" timeZone="Asia/Ho_Chi_Minh" messages={viMessages}>
        <TutorSidebar locale="vi" />
      </NextIntlClientProvider>,
    );

    expect(html).toContain('href="/vi/tutor"');
    expect(html).toContain('href="/vi/tutor/classes"');
    expect(html).toContain('href="/vi/tutor/schedule"');
    expect(html).toContain('href="/vi/tutor/lessons"');
    expect(html).toContain('href="/vi/tutor/ai"');
    expect(html).toContain('href="/vi/tutor/tuition"');
    expect(html).toContain('href="/vi/settings"');
    expect(html).not.toContain('href="/vi/tutor#billing"');
    expect(html).toContain('aria-current="page"');

    // Removed standalone items should not appear
    expect(html).not.toContain('href="/vi/tutor/materials"');
    expect(html).not.toContain('href="/vi/tutor/assignments"');
    expect(html).not.toContain('href="/vi/tutor/assessments"');
    expect(html).not.toContain('href="/vi/tutor/attendance"');
    expect(html).not.toContain('href="/vi/tutor/analytics"');
    expect(html).not.toContain('href="/vi/tutor/students"');
    expect(html).not.toContain('href="/vi/tutor/parents"');
    expect(html).not.toContain('href="/vi/tutor/messages"');
    expect(html).not.toContain('href="/vi/tutor/operations"');
    expect(html).not.toContain('href="/vi/help"');
  });

  it('highlights Schedule, Lesson Notebook, AI Studio, and Settings routes when active', () => {
    navMocks.pathname = '/en/tutor/schedule';
    const scheduleHtml = renderToStaticMarkup(
      <NextIntlClientProvider locale="en" timeZone="Asia/Ho_Chi_Minh" messages={enMessages}>
        <TutorSidebar locale="en" />
      </NextIntlClientProvider>,
    );
    expect(scheduleHtml).toContain('href="/en/tutor/schedule"');
    expect(scheduleHtml).toContain('aria-current="page"');

    navMocks.pathname = '/en/tutor/lessons/les_01';
    const lessonsHtml = renderToStaticMarkup(
      <NextIntlClientProvider locale="en" timeZone="Asia/Ho_Chi_Minh" messages={enMessages}>
        <TutorSidebar locale="en" />
      </NextIntlClientProvider>,
    );
    expect(lessonsHtml).toContain('href="/en/tutor/lessons"');
    expect(lessonsHtml).toContain('aria-current="page"');

    navMocks.pathname = '/en/tutor/ai';
    const aiHtml = renderToStaticMarkup(
      <NextIntlClientProvider locale="en" timeZone="Asia/Ho_Chi_Minh" messages={enMessages}>
        <TutorSidebar locale="en" />
      </NextIntlClientProvider>,
    );
    expect(aiHtml).toContain('href="/en/tutor/ai"');
    expect(aiHtml).toContain('aria-current="page"');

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
    expect(sidebarHtml).toContain('href="/vi/preview/tutor#schedule"');
    expect(sidebarHtml).toContain('href="/vi/preview/tutor#notebook"');
    expect(sidebarHtml).toContain('href="/vi/preview/tutor#ai"');
    expect(sidebarHtml).toContain('href="/vi/preview/tutor#tuition"');
    expect(sidebarHtml).toContain('href="/vi/preview/tutor#settings"');
    expect(sidebarHtml).not.toContain('href="/vi/tutor/classes"');
    expect(sidebarHtml).not.toContain('href="/vi/tutor/schedule"');
    expect(sidebarHtml).not.toContain('href="/vi/tutor/ai"');
    expect(sidebarHtml).not.toContain('href="/vi/tutor/tuition"');

    const topbarHtml = renderToStaticMarkup(
      <NextIntlClientProvider locale="vi" timeZone="Asia/Ho_Chi_Minh" messages={viMessages}>
        <TutorTopbar locale="vi" userName="Nguyễn Minh Khôi" isPreview />
      </NextIntlClientProvider>,
    );

    expect(topbarHtml).toContain('href="/vi/preview/tutor#classes"');
    expect(topbarHtml).toContain('href="/vi/preview/tutor#notifications"');
    expect(topbarHtml).toContain('href="/vi/preview/tutor#settings"');
  });
});
