import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  queryRaw: vi.fn(),
  findUser: vi.fn(),
  createUser: vi.fn(),
  deleteTokens: vi.fn(),
  createToken: vi.fn(),
  transaction: vi.fn(),
  sendMessage: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/db/prisma', () => ({
  prisma: {
    $queryRaw: mocks.queryRaw,
    $transaction: mocks.transaction,
    user: { findFirst: mocks.findUser, create: mocks.createUser },
    accountToken: { deleteMany: mocks.deleteTokens, create: mocks.createToken },
  },
}));
vi.mock('../../src/modules/accounts/lib/gmail-api', () => ({
  sendGmailApiMessage: mocks.sendMessage,
}));

import { registerCredentials } from '../../src/modules/accounts/services/credential-service';

describe('registerCredentials', () => {
  beforeEach(() => {
    process.env.AUTH_SECRET = 'test-auth-secret';
    process.env.NEXTAUTH_URL = 'http://localhost:3000';
    process.env.GMAIL_CLIENT_ID = 'client-id';
    process.env.GMAIL_CLIENT_SECRET = 'client-secret';
    process.env.GMAIL_REFRESH_TOKEN = 'refresh-token';
    process.env.GMAIL_SENDER_EMAIL = 'sender@gmail.com';
    mocks.queryRaw.mockResolvedValue([{ count: 1 }]);
    mocks.findUser.mockResolvedValue(null);
    mocks.createUser.mockResolvedValue({ id: 'user-new', email: 'test@example.com', username: 'testuser' });
    mocks.deleteTokens.mockResolvedValue({ count: 0 });
    mocks.createToken.mockResolvedValue({ id: 'token-new' });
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

  it('successfully registers valid credentials and issues verification token', async () => {
    const res = await registerCredentials({
      email: 'test@example.com',
      username: 'testuser',
      password: 'Password123!',
      locale: 'vi',
    });

    expect(res).toBe('accepted');
    expect(mocks.createUser).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ email: 'test@example.com', username: 'testuser' }),
    }));
    expect(mocks.createToken).toHaveBeenCalled();
    expect(mocks.sendMessage).toHaveBeenCalledWith(expect.objectContaining({
      to: 'test@example.com',
      subject: 'Xác minh email TyPusEnglish',
    }));
  });

  it('catches Gmail delivery failures and still returns accepted without throwing 500', async () => {
    mocks.sendMessage.mockRejectedValue(new Error('GMAIL_NOT_CONFIGURED'));

    const res = await registerCredentials({
      email: 'test2@example.com',
      username: 'testuser2',
      password: 'Password123!',
      locale: 'en',
    });

    expect(res).toBe('accepted');
  });

  it('rejects invalid password format', async () => {
    const res = await registerCredentials({
      email: 'test@example.com',
      username: 'testuser',
      password: '123',
      locale: 'vi',
    });

    expect(res).toBe('invalid');
    expect(mocks.createUser).not.toHaveBeenCalled();
  });
});
