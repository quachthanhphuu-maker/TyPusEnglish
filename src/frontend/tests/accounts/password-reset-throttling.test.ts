import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  queryRaw: vi.fn(),
  findUser: vi.fn(),
  deleteTokens: vi.fn(),
  createToken: vi.fn(),
  transaction: vi.fn(),
  sendMessage: vi.fn(),
  clientIp: '198.51.100.24',
}));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/db/prisma', () => ({
  prisma: {
    $queryRaw: mocks.queryRaw,
    $transaction: mocks.transaction,
    user: { findUnique: mocks.findUser },
    accountToken: { deleteMany: mocks.deleteTokens, create: mocks.createToken },
  },
}));
vi.mock('../../src/modules/accounts/lib/gmail-api', () => ({
  sendGmailApiMessage: mocks.sendMessage,
}));
vi.mock('../../src/modules/accounts/lib/request-context', () => ({
  getAuthRequestContext: () => ({
    clientIp: mocks.clientIp,
    userAgent: 'test-agent',
    requestId: 'req-1',
  }),
}));

import { requestPasswordReset } from '../../src/modules/accounts/services/credential-service';

describe('requestPasswordReset throttling and lifecycle', () => {
  beforeEach(() => {
    process.env.AUTH_SECRET = 'test-auth-secret';
    process.env.NEXTAUTH_URL = 'http://localhost:3000';
    process.env.GMAIL_CLIENT_ID = 'client-id';
    process.env.GMAIL_CLIENT_SECRET = 'client-secret';
    process.env.GMAIL_REFRESH_TOKEN = 'refresh-token';
    process.env.GMAIL_SENDER_EMAIL = 'sender@gmail.com';
    mocks.queryRaw.mockResolvedValue([{ count: 1 }]);
    mocks.findUser.mockResolvedValue({
      id: 'user-1',
      email: 'person@example.test',
      emailVerified: new Date(),
      passwordHash: 'hashed-password',
    });
    mocks.deleteTokens.mockResolvedValue({ count: 0 });
    mocks.createToken.mockResolvedValue({ id: 'token-1' });
    mocks.transaction.mockImplementation((operations: Promise<unknown>[]) => Promise.all(operations));
    mocks.sendMessage.mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.clearAllMocks();
    delete process.env.AUTH_SECRET;
    delete process.env.NEXTAUTH_URL;
    delete process.env.GMAIL_CLIENT_ID;
    delete process.env.GMAIL_CLIENT_SECRET;
    delete process.env.GMAIL_REFRESH_TOKEN;
    delete process.env.GMAIL_SENDER_EMAIL;
  });

  it('enforces both email and IP rate limits when issuing a reset token', async () => {
    await expect(requestPasswordReset('person@example.test', 'en')).resolves.toBeUndefined();

    // Must throttle by both email and client IP
    expect(mocks.queryRaw).toHaveBeenCalledTimes(2);
    expect(mocks.deleteTokens).toHaveBeenCalledWith({ where: { userId: 'user-1', purpose: 'RESET_PASSWORD' } });
    expect(mocks.createToken).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ userId: 'user-1', purpose: 'RESET_PASSWORD' }),
    }));
    expect(mocks.sendMessage).toHaveBeenCalledWith(expect.objectContaining({
      to: 'person@example.test',
      subject: 'Reset your TyPusEnglish password',
    }));
  });

  it('suppresses reset and does not reveal account when IP rate limit is exceeded', async () => {
    // When DB limit is exceeded, INSERT ... ON CONFLICT RETURNING "count" returns empty rows []
    mocks.queryRaw
      .mockResolvedValueOnce([{ count: 1 }])
      .mockResolvedValueOnce([]);

    await expect(requestPasswordReset('person@example.test', 'vi')).resolves.toBeUndefined();

    expect(mocks.findUser).not.toHaveBeenCalled();
    expect(mocks.createToken).not.toHaveBeenCalled();
    expect(mocks.sendMessage).not.toHaveBeenCalled();
  });

  it('suppresses reset and does not reveal account when email rate limit is exceeded', async () => {
    // When email limit is exceeded, DB returns empty rows []
    mocks.queryRaw
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ count: 1 }]);

    await expect(requestPasswordReset('person@example.test', 'vi')).resolves.toBeUndefined();

    expect(mocks.findUser).not.toHaveBeenCalled();
    expect(mocks.createToken).not.toHaveBeenCalled();
    expect(mocks.sendMessage).not.toHaveBeenCalled();
  });

  it('asserts that reset email and IP rate limits use separate buckets without exposing raw identifiers or secrets', async () => {
    await expect(requestPasswordReset('person@example.test', 'en')).resolves.toBeUndefined();

    expect(mocks.queryRaw).toHaveBeenCalledTimes(2);
    const firstCallValues = mocks.queryRaw.mock.calls[0].slice(1);
    const secondCallValues = mocks.queryRaw.mock.calls[1].slice(1);

    // Identifier hashes passed as SQL parameters
    const firstHash = firstCallValues[1];
    const secondHash = secondCallValues[1];

    expect(typeof firstHash).toBe('string');
    expect(typeof secondHash).toBe('string');
    expect(firstHash).not.toEqual(secondHash);

    // Raw email, IP, and secret must never appear in SQL parameters
    const firstCallJson = JSON.stringify(firstCallValues);
    const secondCallJson = JSON.stringify(secondCallValues);
    expect(firstCallJson).not.toContain('person@example.test');
    expect(firstCallJson).not.toContain('test-auth-secret');
    expect(secondCallJson).not.toContain('198.51.100.24');
    expect(secondCallJson).not.toContain('test-auth-secret');
  });

  it('keeps a generic response when Gmail delivery fails so the user can retry later', async () => {
    mocks.sendMessage.mockRejectedValue(new Error('GMAIL_AUTH_FAILED'));

    await expect(requestPasswordReset('person@example.test', 'vi')).resolves.toBeUndefined();
  });

  it('does not send reset email for non-existent or passwordless accounts', async () => {
    mocks.findUser.mockResolvedValueOnce(null);
    await expect(requestPasswordReset('unknown@example.test', 'en')).resolves.toBeUndefined();

    mocks.findUser.mockResolvedValueOnce({ id: 'user-2', passwordHash: null });
    await expect(requestPasswordReset('oauth-only@example.test', 'en')).resolves.toBeUndefined();

    expect(mocks.sendMessage).not.toHaveBeenCalled();
    expect(mocks.createToken).not.toHaveBeenCalled();
  });
});
