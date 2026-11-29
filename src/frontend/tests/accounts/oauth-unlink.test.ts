import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getAuthStatus: vi.fn(),
  findUniqueUser: vi.fn(),
  deleteManyAccount: vi.fn(),
  deleteManySession: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('../../src/modules/accounts/auth', () => ({
  getAuthStatus: mocks.getAuthStatus,
  logoutCurrentSession: vi.fn(),
}));
vi.mock('@/lib/db/prisma', () => ({
  prisma: {
    $transaction: mocks.transaction,
  },
}));

import { unlinkOAuthAction } from '../../src/modules/accounts/actions';

describe('unlinkOAuthAction security boundaries', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.transaction.mockImplementation(async (callback: (tx: any) => Promise<unknown>) => {
      const tx = {
        user: { findUnique: mocks.findUniqueUser },
        account: { deleteMany: mocks.deleteManyAccount },
        session: { deleteMany: mocks.deleteManySession },
      };
      return callback(tx);
    });
  });

  it('rejects unauthenticated caller', async () => {
    mocks.getAuthStatus.mockResolvedValue({ status: 'unauthenticated' });

    const result = await unlinkOAuthAction('google');
    expect(result).toBe(false);
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it('rejects unsupported provider value', async () => {
    mocks.getAuthStatus.mockResolvedValue({
      status: 'authenticated',
      session: { user: { id: 'user-1' } },
    });

    const result = await unlinkOAuthAction('facebook');
    expect(result).toBe(false);
  });

  it('successfully unlinks Google when password exists and revokes sessions', async () => {
    mocks.getAuthStatus.mockResolvedValue({
      status: 'authenticated',
      session: { user: { id: 'user-1' } },
    });
    mocks.findUniqueUser.mockResolvedValue({
      passwordHash: 'argon-hash',
      accounts: [{ provider: 'google' }],
    });
    mocks.deleteManyAccount.mockResolvedValue({ count: 1 });
    mocks.deleteManySession.mockResolvedValue({ count: 3 });

    const result = await unlinkOAuthAction('google');

    expect(result).toBe(true);
    expect(mocks.deleteManyAccount).toHaveBeenCalledWith({
      where: { userId: 'user-1', provider: 'google' },
    });
    // All sessions revoked on auth method unlinking
    expect(mocks.deleteManySession).toHaveBeenCalledWith({
      where: { userId: 'user-1' },
    });
  });

  it('successfully unlinks Zalo when Google is also linked', async () => {
    mocks.getAuthStatus.mockResolvedValue({
      status: 'authenticated',
      session: { user: { id: 'user-2' } },
    });
    mocks.findUniqueUser.mockResolvedValue({
      passwordHash: null,
      accounts: [{ provider: 'google' }, { provider: 'zalo' }],
    });
    mocks.deleteManyAccount.mockResolvedValue({ count: 1 });
    mocks.deleteManySession.mockResolvedValue({ count: 1 });

    const result = await unlinkOAuthAction('zalo');

    expect(result).toBe(true);
    expect(mocks.deleteManyAccount).toHaveBeenCalledWith({
      where: { userId: 'user-2', provider: 'zalo' },
    });
    expect(mocks.deleteManySession).toHaveBeenCalledWith({
      where: { userId: 'user-2' },
    });
  });

  it('forbids removing the sole remaining authentication method', async () => {
    mocks.getAuthStatus.mockResolvedValue({
      status: 'authenticated',
      session: { user: { id: 'user-3' } },
    });
    mocks.findUniqueUser.mockResolvedValue({
      passwordHash: null,
      accounts: [{ provider: 'google' }], // only method!
    });

    const result = await unlinkOAuthAction('google');

    expect(result).toBe(false);
    expect(mocks.deleteManyAccount).not.toHaveBeenCalled();
    expect(mocks.deleteManySession).not.toHaveBeenCalled();
  });

  it('fails closed when transaction encounters concurrency conflict', async () => {
    mocks.getAuthStatus.mockResolvedValue({
      status: 'authenticated',
      session: { user: { id: 'user-1' } },
    });
    mocks.transaction.mockRejectedValue(new Error('Serialization failure'));

    const result = await unlinkOAuthAction('google');
    expect(result).toBe(false);
  });
});
