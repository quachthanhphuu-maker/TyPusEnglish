import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  queryRaw: vi.fn(),
  findToken: vi.fn(),
  updateManyTokens: vi.fn(),
  updateUser: vi.fn(),
  deleteSessions: vi.fn(),
  transaction: vi.fn(),
  clientIp: '198.51.100.50',
}));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/db/prisma', () => ({
  prisma: {
    $queryRaw: mocks.queryRaw,
    $transaction: mocks.transaction,
    accountToken: { findUnique: mocks.findToken },
  },
}));
vi.mock('../../src/modules/accounts/lib/request-context', () => ({
  getAuthRequestContext: () => ({
    clientIp: mocks.clientIp,
    userAgent: 'test-agent',
    requestId: 'req-2',
  }),
}));

import { consumeAccountToken } from '../../src/modules/accounts/services/credential-service';

describe('consumeAccountToken lifecycle, replay rejection, and expiry', () => {
  const validToken = 'valid-test-token-12345678901234567890';
  const futureDate = new Date(Date.now() + 10 * 60 * 1000);
  const pastDate = new Date(Date.now() - 5 * 60 * 1000);

  beforeEach(() => {
    process.env.AUTH_SECRET = 'test-auth-secret';
    mocks.queryRaw.mockResolvedValue([{ count: 1 }]); // rate limit allows
    mocks.updateManyTokens.mockResolvedValue({ count: 1 });
    mocks.updateUser.mockResolvedValue({ id: 'user-1' });
    mocks.deleteSessions.mockResolvedValue({ count: 2 });
    mocks.transaction.mockImplementation(async (callback: (tx: any) => Promise<unknown>) => {
      const tx = {
        accountToken: { updateMany: mocks.updateManyTokens },
        user: { update: mocks.updateUser },
        session: { deleteMany: mocks.deleteSessions },
      };
      return callback(tx);
    });
  });

  afterEach(() => {
    vi.clearAllMocks();
    delete process.env.AUTH_SECRET;
  });

  describe('VERIFY_EMAIL', () => {
    it('successfully consumes a valid email verification token and sets emailVerified', async () => {
      mocks.findToken.mockResolvedValue({
        id: 'tok-1',
        userId: 'user-1',
        purpose: 'VERIFY_EMAIL',
        consumedAt: null,
        expiresAt: futureDate,
        email: null,
        user: { email: 'person@example.test' },
      });

      const result = await consumeAccountToken(validToken, 'VERIFY_EMAIL');

      expect(result).toBe(true);
      expect(mocks.updateManyTokens).toHaveBeenCalledWith(expect.objectContaining({
        where: expect.objectContaining({ id: 'tok-1', consumedAt: null }),
        data: expect.objectContaining({ consumedAt: expect.any(Date) }),
      }));
      expect(mocks.updateUser).toHaveBeenCalledWith(expect.objectContaining({
        where: { id: 'user-1' },
        data: expect.objectContaining({ email: 'person@example.test', emailVerified: expect.any(Date) }),
      }));
    });

    it('rejects an already-consumed verification token (replay prevention)', async () => {
      mocks.findToken.mockResolvedValue({
        id: 'tok-1',
        userId: 'user-1',
        purpose: 'VERIFY_EMAIL',
        consumedAt: pastDate, // already used
        expiresAt: futureDate,
        email: null,
        user: { email: 'person@example.test' },
      });

      const result = await consumeAccountToken(validToken, 'VERIFY_EMAIL');

      expect(result).toBe(false);
      expect(mocks.updateUser).not.toHaveBeenCalled();
    });

    it('rejects an expired verification token', async () => {
      mocks.findToken.mockResolvedValue({
        id: 'tok-1',
        userId: 'user-1',
        purpose: 'VERIFY_EMAIL',
        consumedAt: null,
        expiresAt: pastDate, // expired
        email: null,
        user: { email: 'person@example.test' },
      });

      const result = await consumeAccountToken(validToken, 'VERIFY_EMAIL');

      expect(result).toBe(false);
      expect(mocks.updateUser).not.toHaveBeenCalled();
    });

    it('rejects when transaction-level concurrent consumption detects replay', async () => {
      mocks.findToken.mockResolvedValue({
        id: 'tok-1',
        userId: 'user-1',
        purpose: 'VERIFY_EMAIL',
        consumedAt: null,
        expiresAt: futureDate,
        email: null,
        user: { email: 'person@example.test' },
      });
      // Concurrent update race condition: count is 0 because another tx consumed it
      mocks.updateManyTokens.mockResolvedValueOnce({ count: 0 });

      const result = await consumeAccountToken(validToken, 'VERIFY_EMAIL');

      expect(result).toBe(false);
      expect(mocks.updateUser).not.toHaveBeenCalled();
    });

    it('rejects when token consumption rate limit is exceeded', async () => {
      // First rate limit (token) allows, second (IP) blocks (DB returns empty rows [])
      mocks.queryRaw
        .mockResolvedValueOnce([{ count: 1 }])
        .mockResolvedValueOnce([]);

      const result = await consumeAccountToken(validToken, 'VERIFY_EMAIL');

      expect(result).toBe(false);
      expect(mocks.findToken).not.toHaveBeenCalled();
    });
  });

  describe('RESET_PASSWORD', () => {
    const validNewPassword = 'CorrectHorseBatteryStaple123!';

    it('successfully resets password, hashes with Argon2id, and revokes all active sessions', async () => {
      mocks.findToken.mockResolvedValue({
        id: 'tok-reset',
        userId: 'user-1',
        purpose: 'RESET_PASSWORD',
        consumedAt: null,
        expiresAt: futureDate,
        user: { email: 'person@example.test' },
      });

      const result = await consumeAccountToken(validToken, 'RESET_PASSWORD', validNewPassword);

      expect(result).toBe(true);
      expect(mocks.updateManyTokens).toHaveBeenCalledWith(expect.objectContaining({
        where: expect.objectContaining({ id: 'tok-reset', consumedAt: null }),
        data: expect.objectContaining({ consumedAt: expect.any(Date) }),
      }));
      expect(mocks.updateUser).toHaveBeenCalledWith(expect.objectContaining({
        where: { id: 'user-1' },
        data: expect.objectContaining({
          passwordHash: expect.stringMatching(/^\$argon2id\$/),
        }),
      }));
      // Revokes all sessions for this user on password reset
      expect(mocks.deleteSessions).toHaveBeenCalledWith({ where: { userId: 'user-1' } });
    });

    it('rejects password reset with an invalid or weak password without consuming token', async () => {
      mocks.findToken.mockResolvedValue({
        id: 'tok-reset',
        userId: 'user-1',
        purpose: 'RESET_PASSWORD',
        consumedAt: null,
        expiresAt: futureDate,
        user: { email: 'person@example.test' },
      });

      const result = await consumeAccountToken(validToken, 'RESET_PASSWORD', 'short');

      expect(result).toBe(false);
      expect(mocks.updateManyTokens).not.toHaveBeenCalled();
      expect(mocks.deleteSessions).not.toHaveBeenCalled();
    });

    it('rejects reset password replay if token has already been consumed', async () => {
      mocks.findToken.mockResolvedValue({
        id: 'tok-reset',
        userId: 'user-1',
        purpose: 'RESET_PASSWORD',
        consumedAt: pastDate,
        expiresAt: futureDate,
        user: { email: 'person@example.test' },
      });

      const result = await consumeAccountToken(validToken, 'RESET_PASSWORD', validNewPassword);

      expect(result).toBe(false);
      expect(mocks.updateUser).not.toHaveBeenCalled();
      expect(mocks.deleteSessions).not.toHaveBeenCalled();
    });

    it('rejects reset password with expired token', async () => {
      mocks.findToken.mockResolvedValue({
        id: 'tok-reset',
        userId: 'user-1',
        purpose: 'RESET_PASSWORD',
        consumedAt: null,
        expiresAt: pastDate,
        user: { email: 'person@example.test' },
      });

      const result = await consumeAccountToken(validToken, 'RESET_PASSWORD', validNewPassword);

      expect(result).toBe(false);
      expect(mocks.updateUser).not.toHaveBeenCalled();
      expect(mocks.deleteSessions).not.toHaveBeenCalled();
    });
  });
});
