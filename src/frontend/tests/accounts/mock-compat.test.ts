import { afterEach, describe, expect, it, vi } from 'vitest';
import { isMockMode } from '../../src/services/api-client';

const originalUseMock = process.env.NEXT_PUBLIC_USE_MOCK;

afterEach(() => {
  vi.unstubAllEnvs();
  if (originalUseMock === undefined) {
    delete process.env.NEXT_PUBLIC_USE_MOCK;
  } else {
    process.env.NEXT_PUBLIC_USE_MOCK = originalUseMock;
  }
});

describe('business mock compatibility', () => {
  it('defaults to real database mode (false) when NEXT_PUBLIC_USE_MOCK is unset', () => {
    vi.stubEnv('NODE_ENV', 'development');
    delete process.env.NEXT_PUBLIC_USE_MOCK;
    expect(isMockMode()).toBe(false);
  });

  it('enables mock services in development only when NEXT_PUBLIC_USE_MOCK is explicitly true', () => {
    vi.stubEnv('NODE_ENV', 'development');
    process.env.NEXT_PUBLIC_USE_MOCK = 'true';
    expect(isMockMode()).toBe(true);
  });

  it('never enables mock services in production, even when the public flag is true', () => {
    vi.stubEnv('NODE_ENV', 'production');
    process.env.NEXT_PUBLIC_USE_MOCK = 'true';
    expect(isMockMode()).toBe(false);
  });

  it('allows mock services to be disabled during development', () => {
    vi.stubEnv('NODE_ENV', 'development');
    process.env.NEXT_PUBLIC_USE_MOCK = 'false';
    expect(isMockMode()).toBe(false);
  });
});
