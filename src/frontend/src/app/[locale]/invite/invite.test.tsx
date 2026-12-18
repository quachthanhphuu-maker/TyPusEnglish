import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it, vi } from 'vitest';
import enMessages from '../../../../messages/en.json';
import viMessages from '../../../../messages/vi.json';
import type { DirectInvitationPreviewDTO } from '@/modules/classes/contracts/class-contract';

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
  }),
}));

vi.mock('next-auth/react', () => ({
  signOut: vi.fn(),
}));

vi.mock('@/modules/classes/actions', () => ({
  redeemDirectInvitationAction: vi.fn(),
  submitClassCodeJoinAction: vi.fn(),
}));

import { InviteClient } from './invite-client';

const baseValidPreview: DirectInvitationPreviewDTO = {
  status: 'VALID',
  viewerState: 'UNAUTHENTICATED',
  className: 'Advanced English Communication 1:1',
  subjectCode: 'ENGLISH',
  customSubjectLabel: null,
  gradeLevel: 'Grade 11',
  tutorName: 'Nguyễn Minh Khôi',
  recipientEmailHint: 'm***h@example.test',
  expiresAt: '2026-12-20T00:00:00.000Z',
};

describe('InviteClient states for direct links and class join codes', () => {
  it('renders safe class preview with login callbackUrl and register links when UNAUTHENTICATED', () => {
    const html = renderToStaticMarkup(
      <NextIntlClientProvider locale="en" timeZone="Asia/Ho_Chi_Minh" messages={enMessages}>
        <InviteClient
          locale="en"
          token="tok_abc123"
          preview={{ ...baseValidPreview, viewerState: 'UNAUTHENTICATED' }}
          viewer={{ isAuthenticated: false, email: null, name: null }}
        />
      </NextIntlClientProvider>,
    );

    expect(html).toContain('Advanced English Communication 1:1');
    expect(html).toContain('Tutor: Nguyễn Minh Khôi');
    expect(html).toContain(
      'href="/en/login?callbackUrl=%2Fen%2Finvite%3Ftoken%3Dtok_abc123"',
    );
    expect(html).toContain(
      'href="/en/register?callbackUrl=%2Fen%2Finvite%3Ftoken%3Dtok_abc123"',
    );
  });

  it('prompts email verification when viewerState is EMAIL_UNVERIFIED', () => {
    const html = renderToStaticMarkup(
      <NextIntlClientProvider locale="vi" timeZone="Asia/Ho_Chi_Minh" messages={viMessages}>
        <InviteClient
          locale="vi"
          token="tok_abc123"
          preview={{ ...baseValidPreview, viewerState: 'EMAIL_UNVERIFIED' }}
          viewer={{ isAuthenticated: true, email: null, name: 'Minh Anh' }}
        />
      </NextIntlClientProvider>,
    );

    expect(html).toContain('Cần xác minh địa chỉ email');
    expect(html).toContain('href="/vi/account-security"');
    expect(html).toContain('href="/vi/verify-request"');
  });

  it('renders account mismatch warning and switch account action when viewerState is EMAIL_MISMATCH', () => {
    const html = renderToStaticMarkup(
      <NextIntlClientProvider locale="en" timeZone="Asia/Ho_Chi_Minh" messages={enMessages}>
        <InviteClient
          locale="en"
          token="tok_abc123"
          preview={{ ...baseValidPreview, viewerState: 'EMAIL_MISMATCH' }}
          viewer={{
            isAuthenticated: true,
            email: 'other.student@example.test',
            name: 'Trần Gia Bảo',
          }}
        />
      </NextIntlClientProvider>,
    );

    expect(html).toContain('Account email does not match invitation');
    expect(html).toContain('m***h@example.test');
    expect(html).toContain('other.student@example.test');
    expect(html).toContain('Switch account');
  });

  it('renders Accept Invitation CTA when viewerState is READY_TO_REDEEM', () => {
    const html = renderToStaticMarkup(
      <NextIntlClientProvider locale="en" timeZone="Asia/Ho_Chi_Minh" messages={enMessages}>
        <InviteClient
          locale="en"
          token="tok_abc123"
          preview={{ ...baseValidPreview, viewerState: 'READY_TO_REDEEM' }}
          viewer={{
            isAuthenticated: true,
            email: 'minh.anh@example.test',
            name: 'Nguyễn Minh Anh',
          }}
        />
      </NextIntlClientProvider>,
    );

    expect(html).toContain('Ready to join this class');
    expect(html).toContain('Accept invitation &amp; join class');
  });

  it('handles INVALID_OR_EXPIRED, REVOKED, ALREADY_REDEEMED, and CLASS_ARCHIVED states cleanly', () => {
    for (const [status, expectedHeading] of [
      ['INVALID_OR_EXPIRED', 'Invitation link is invalid or expired'],
      ['REVOKED', 'Invitation was revoked'],
      ['ALREADY_REDEEMED', 'Invitation already used'],
      ['CLASS_ARCHIVED', 'Class is currently archived'],
    ] as const) {
      const html = renderToStaticMarkup(
        <NextIntlClientProvider locale="en" timeZone="Asia/Ho_Chi_Minh" messages={enMessages}>
          <InviteClient
            locale="en"
            token="tok_state"
            preview={{ ...baseValidPreview, status }}
            viewer={{ isAuthenticated: false, email: null, name: null }}
          />
        </NextIntlClientProvider>,
      );
      expect(html).toContain(expectedHeading);
    }
  });

  it('renders class join code submission form when no token is provided for a verified student', () => {
    const html = renderToStaticMarkup(
      <NextIntlClientProvider locale="vi" timeZone="Asia/Ho_Chi_Minh" messages={viMessages}>
        <InviteClient
          locale="vi"
          token=""
          initialCode="TYP-84K9M2"
          preview={null}
          viewer={{
            isAuthenticated: true,
            email: 'minh.anh@example.test',
            name: 'Nguyễn Minh Anh',
          }}
        />
      </NextIntlClientProvider>,
    );

    expect(html).toContain('Gửi yêu cầu tham gia bằng Mã lớp');
    expect(html).toContain('value="TYP-84K9M2"');
  });
});
