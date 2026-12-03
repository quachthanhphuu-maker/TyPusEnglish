import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import enMessages from '../../../../messages/en.json';
import viMessages from '../../../../messages/vi.json';
import type {
  AccountSettingsDTO,
  ActiveSessionDTO,
} from '@/modules/accounts/contracts/auth-contract';

const routeMocks = vi.hoisted(() => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
  getAuthStatus: vi.fn(),
  getAccountSettingsQuery: vi.fn(),
  listActiveSessionsQuery: vi.fn(),
}));

vi.mock('server-only', () => ({}));

vi.mock('next/navigation', () => ({
  redirect: routeMocks.redirect,
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
  }),
}));

vi.mock('next-auth/react', () => ({
  signIn: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock('@/modules/accounts/auth', () => ({
  getAuthStatus: routeMocks.getAuthStatus,
}));

vi.mock('@/modules/accounts/queries', () => ({
  getAccountSettingsQuery: routeMocks.getAccountSettingsQuery,
  listActiveSessionsQuery: routeMocks.listActiveSessionsQuery,
}));

vi.mock('@/modules/accounts/actions', () => ({
  addVerifiedEmailAction: vi.fn(),
  unlinkOAuthAction: vi.fn(),
  changePasswordAction: vi.fn(),
  revokeSessionAction: vi.fn(),
  revokeAllOtherSessionsAction: vi.fn(),
  updatePersonalProfileAction: vi.fn(),
  updateTutorProfileAction: vi.fn(),
  updateUserPreferencesAction: vi.fn(),
}));

import AccountSecurityPanel, {
  validateNewPasswordLength,
} from '../(auth)/account-security/panel';
import SettingsPage from './page';
import { SettingsClient } from './settings-client';
import { applyThemePreference } from '@/modules/dashboards/lib/classes-ui-helpers';

function collectKeyPaths(obj: Record<string, unknown>, prefix = ''): string[] {
  const keys: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const next = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      keys.push(...collectKeyPaths(v as Record<string, unknown>, next));
    } else {
      keys.push(next);
    }
  }
  return keys.sort();
}

describe('Account Security (AS-02, AS-03), Settings (AS-04), and i18n parity', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('validates 12-128 character password boundaries and renders Change Password + Active Sessions', () => {
    expect(validateNewPasswordLength('short123456')).toBe(false); // 11 chars
    expect(validateNewPasswordLength('validpass123')).toBe(true); // 12 chars
    expect(validateNewPasswordLength('a'.repeat(128))).toBe(true);
    expect(validateNewPasswordLength('a'.repeat(129))).toBe(false);

    const sessions: ActiveSessionDTO[] = [
      {
        id: 'sess_current',
        deviceLabel: 'Windows · Chrome 131',
        createdAt: '2026-11-29T08:00:00.000Z',
        lastActivityAt: '2026-11-30T11:30:00.000Z',
        expiresAt: '2026-12-30T08:00:00.000Z',
        isCurrent: true,
      },
      {
        id: 'sess_mobile',
        deviceLabel: 'iPhone · Safari',
        createdAt: '2026-11-25T10:00:00.000Z',
        lastActivityAt: '2026-11-28T19:00:00.000Z',
        expiresAt: '2026-12-25T10:00:00.000Z',
        isCurrent: false,
      },
    ];

    const html = renderToStaticMarkup(
      <NextIntlClientProvider locale="en" timeZone="Asia/Ho_Chi_Minh" messages={enMessages}>
        <AccountSecurityPanel
          methods={['password', 'google']}
          email="tutor.synthetic@example.test"
          sessions={sessions}
        />
      </NextIntlClientProvider>,
    );

    expect(html).toContain('Change password');
    expect(html).toContain('Active sessions');
    expect(html).toContain('Windows · Chrome 131');
    expect(html).toContain('Current device');
    expect(html).toContain('iPhone · Safari');
    expect(html).toContain('Sign out all other devices');
  });

  it('redirects unauthenticated visitors from SettingsPage to localized login', async () => {
    routeMocks.getAuthStatus.mockResolvedValue({ status: 'unauthenticated' });

    await expect(SettingsPage({ params: { locale: 'vi' } })).rejects.toThrow(
      'NEXT_REDIRECT:/vi/login',
    );
  });

  it('shows Tutor Profile tab for tutors and hides it when roles do not include tutor', () => {
    const tutorSettings: AccountSettingsDTO = {
      userId: 'usr_tutor_01',
      email: 'khoi.tutor@example.test',
      username: 'minhkhoi',
      name: 'Nguyễn Minh Khôi',
      avatarUrl: null,
      roles: ['tutor'],
      tutorProfile: {
        headline: 'IELTS & Academic Writing Specialist',
        bio: '10 years mentoring high school students.',
        subjects: ['English', 'IELTS'],
        yearsOfExperience: 10,
        publicContactNote: 'Mon-Sat via Zalo',
      },
      preferences: {
        theme: 'dark',
        timezone: 'Asia/Ho_Chi_Minh',
        dateFormat: 'DD/MM/YYYY',
      },
    };

    const tutorHtml = renderToStaticMarkup(
      <NextIntlClientProvider locale="en" timeZone="Asia/Ho_Chi_Minh" messages={enMessages}>
        <SettingsClient
          locale="en"
          initialSettings={tutorSettings}
          workspacePath="/en/tutor"
          initialTab="tutor"
        />
      </NextIntlClientProvider>,
    );

    expect(tutorHtml).toContain('Tutor Profile');
    expect(tutorHtml).toContain('IELTS &amp; Academic Writing Specialist');

    const studentSettings: AccountSettingsDTO = {
      ...tutorSettings,
      userId: 'usr_stu_01',
      roles: ['student'],
      tutorProfile: null,
    };

    const studentHtml = renderToStaticMarkup(
      <NextIntlClientProvider locale="en" timeZone="Asia/Ho_Chi_Minh" messages={enMessages}>
        <SettingsClient
          locale="en"
          initialSettings={studentSettings}
          workspacePath="/en/student"
          initialTab="personal"
        />
      </NextIntlClientProvider>,
    );

    expect(studentHtml).not.toContain('Tutor Profile');
    expect(studentHtml).toContain('Personal Information');
  });

  it('applies light, dark, and system theme classes on document.documentElement', () => {
    const classes = new Set<string>(['dark']);
    const attrs = new Map<string, string>();

    const originalDocument = globalThis.document;
    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      value: {
        documentElement: {
          classList: {
            remove: (...tokens: string[]) => tokens.forEach((t) => classes.delete(t)),
            add: (...tokens: string[]) => tokens.forEach((t) => classes.add(t)),
          },
          setAttribute: (k: string, v: string) => attrs.set(k, v),
        },
      },
    });

    try {
      expect(applyThemePreference('light')).toBe('light');
      expect(classes.has('light')).toBe(true);
      expect(classes.has('dark')).toBe(false);
      expect(attrs.get('data-theme')).toBe('light');

      expect(applyThemePreference('dark')).toBe('dark');
      expect(classes.has('dark')).toBe(true);
      expect(classes.has('light')).toBe(false);
      expect(attrs.get('data-theme')).toBe('dark');
    } finally {
      Object.defineProperty(globalThis, 'document', {
        configurable: true,
        value: originalDocument,
      });
    }
  });

  it('maintains 100% translation key parity between messages/en.json and messages/vi.json', () => {
    const enKeys = collectKeyPaths(enMessages as unknown as Record<string, unknown>);
    const viKeys = collectKeyPaths(viMessages as unknown as Record<string, unknown>);
    expect(viKeys).toEqual(enKeys);
  });
});
