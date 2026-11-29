import * as fs from 'node:fs';
import * as path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { UserDTO } from '../../src/modules/accounts/contracts/auth-contract';

const mocks = vi.hoisted(() => ({
  redirect: vi.fn((url: string) => {
    const error = new Error(`NEXT_REDIRECT:${url}`);
    (error as any).digest = `NEXT_REDIRECT;${url}`;
    throw error;
  }),
  getAuthStatus: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({
  redirect: mocks.redirect,
}));
vi.mock('../../src/modules/accounts/auth', () => ({
  getAuthStatus: mocks.getAuthStatus,
}));

import { redirectIfAuthenticated, requireWorkspaceAccess } from '../../src/modules/accounts/server/access';

describe('Auth route guards and signed-in redirects', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('redirectIfAuthenticated', () => {
    it('does nothing when the visitor is unauthenticated', async () => {
      mocks.getAuthStatus.mockResolvedValue({ status: 'unauthenticated' });

      await expect(redirectIfAuthenticated('en')).resolves.toBeUndefined();
      expect(mocks.redirect).not.toHaveBeenCalled();
    });

    it('redirects an authenticated user without roles to onboarding', async () => {
      const user: UserDTO = {
        id: 'u1',
        email: 'new@example.test',
        username: 'newuser',
        name: null,
        authMethods: ['password'],
        roles: [],
        onboardingStatus: 'NOT_STARTED',
        activeWorkspace: null,
      };
      mocks.getAuthStatus.mockResolvedValue({ status: 'authenticated', session: { user } });

      await expect(redirectIfAuthenticated('vi')).rejects.toThrow('NEXT_REDIRECT:/vi/onboarding');
      expect(mocks.redirect).toHaveBeenCalledWith('/vi/onboarding');
    });

    it('redirects an authenticated tutor to /tutor', async () => {
      const user: UserDTO = {
        id: 'u2',
        email: 'tutor@example.test',
        username: 'tutor',
        name: 'Tutor',
        authMethods: ['password'],
        roles: ['tutor'],
        onboardingStatus: 'COMPLETE',
        activeWorkspace: null,
      };
      mocks.getAuthStatus.mockResolvedValue({ status: 'authenticated', session: { user } });

      await expect(redirectIfAuthenticated('en')).rejects.toThrow('NEXT_REDIRECT:/en/tutor');
      expect(mocks.redirect).toHaveBeenCalledWith('/en/tutor');
    });

    it('redirects an authenticated multi-role user to their active workspace', async () => {
      const user: UserDTO = {
        id: 'u3',
        email: 'multi@example.test',
        username: 'multi',
        name: 'Multi',
        authMethods: ['password', 'google'],
        roles: ['tutor', 'independent_learner'],
        onboardingStatus: 'COMPLETE',
        activeWorkspace: 'independent_learner',
      };
      mocks.getAuthStatus.mockResolvedValue({ status: 'authenticated', session: { user } });

      await expect(redirectIfAuthenticated('vi')).rejects.toThrow('NEXT_REDIRECT:/vi/self-study');
      expect(mocks.redirect).toHaveBeenCalledWith('/vi/self-study');
    });
  });

  describe('requireWorkspaceAccess', () => {
    it('redirects unauthenticated visitor to login with return callback URL', async () => {
      mocks.getAuthStatus.mockResolvedValue({ status: 'unauthenticated' });

      await expect(requireWorkspaceAccess('tutor', 'en')).rejects.toThrow('NEXT_REDIRECT:/en/login?callbackUrl=%2Fen%2Ftutor');
      expect(mocks.redirect).toHaveBeenCalledWith('/en/login?callbackUrl=%2Fen%2Ftutor');
    });

    it('redirects an authenticated user without the required role to their authorized landing path', async () => {
      const studentUser: UserDTO = {
        id: 'u4',
        email: 'student@example.test',
        username: 'student',
        name: 'Student',
        authMethods: ['password'],
        roles: ['student'],
        onboardingStatus: 'COMPLETE',
        activeWorkspace: null,
      };
      mocks.getAuthStatus.mockResolvedValue({ status: 'authenticated', session: { user: studentUser } });

      // Student attempting to access tutor workspace is redirected to student landing
      await expect(requireWorkspaceAccess('tutor', 'vi')).rejects.toThrow('NEXT_REDIRECT:/vi/student');
      expect(mocks.redirect).toHaveBeenCalledWith('/vi/student');
    });

    it('returns the user when the user has the required role', async () => {
      const tutorUser: UserDTO = {
        id: 'u5',
        email: 'tutor@example.test',
        username: 'tutor',
        name: 'Tutor',
        authMethods: ['password'],
        roles: ['tutor'],
        onboardingStatus: 'COMPLETE',
        activeWorkspace: null,
      };
      mocks.getAuthStatus.mockResolvedValue({ status: 'authenticated', session: { user: tutorUser } });

      const result = await requireWorkspaceAccess('tutor', 'en');
      expect(result).toEqual(tutorUser);
      expect(mocks.redirect).not.toHaveBeenCalled();
    });
  });

  describe('Server Route Page Entry Points', () => {
    it('verifies login/page.tsx wires redirectIfAuthenticated before rendering LoginForm', () => {
      const filePath = path.resolve(__dirname, '../../src/app/[locale]/(auth)/login/page.tsx');
      expect(fs.existsSync(filePath)).toBe(true);
      const content = fs.readFileSync(filePath, 'utf-8');
      expect(content).toContain("import { redirectIfAuthenticated } from '@/modules/accounts/server/access'");
      expect(content).toContain('await redirectIfAuthenticated(locale)');
      expect(content).toContain('<LoginForm');
    });

    it('verifies register/page.tsx wires redirectIfAuthenticated before rendering RegisterForm', () => {
      const filePath = path.resolve(__dirname, '../../src/app/[locale]/(auth)/register/page.tsx');
      expect(fs.existsSync(filePath)).toBe(true);
      const content = fs.readFileSync(filePath, 'utf-8');
      expect(content).toContain("import { redirectIfAuthenticated } from '@/modules/accounts/server/access'");
      expect(content).toContain('await redirectIfAuthenticated(locale)');
      expect(content).toContain('<RegisterForm');
    });

    it('verifies forgot-password/page.tsx wires redirectIfAuthenticated before rendering ForgotPasswordForm', () => {
      const filePath = path.resolve(__dirname, '../../src/app/[locale]/(auth)/forgot-password/page.tsx');
      expect(fs.existsSync(filePath)).toBe(true);
      const content = fs.readFileSync(filePath, 'utf-8');
      expect(content).toContain("import { redirectIfAuthenticated } from '@/modules/accounts/server/access'");
      expect(content).toContain('await redirectIfAuthenticated(locale)');
      expect(content).toContain('<ForgotPasswordForm');
    });

    it('verifies reset-password/page.tsx wires redirectIfAuthenticated before rendering ResetPasswordForm', () => {
      const filePath = path.resolve(__dirname, '../../src/app/[locale]/(auth)/reset-password/page.tsx');
      expect(fs.existsSync(filePath)).toBe(true);
      const content = fs.readFileSync(filePath, 'utf-8');
      expect(content).toContain("import { redirectIfAuthenticated } from '@/modules/accounts/server/access'");
      expect(content).toContain('await redirectIfAuthenticated(locale)');
      expect(content).toContain('<ResetPasswordForm');
    });
  });
});
