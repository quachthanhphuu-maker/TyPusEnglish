import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createInMemoryClassesDb } from './helpers/in-memory-classes-db';
import type { AuthStatus } from '@/modules/accounts/contracts/auth-contract';

const memDb = vi.hoisted(() => ({ current: null as ReturnType<typeof createInMemoryClassesDb> | null }));
const authMock = vi.hoisted(() => ({ status: { status: 'unauthenticated' } as AuthStatus }));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/db/prisma', () => ({
  get prisma() {
    return memDb.current!.prismaMock;
  },
}));
vi.mock('@/modules/accounts/auth', () => ({
  getAuthStatus: async () => authMock.status,
}));

import { GET as getTutorClasses, POST as postTutorClasses } from '@/app/api/v1/tutor/classes/route';
import { GET as getStudentClassDetail } from '@/app/api/v1/student/classes/[classId]/route';

describe('Classes REST Route Handlers security headers, auth, and CSRF enforcement', () => {
  beforeEach(() => {
    process.env.AUTH_SECRET = 'test-secret-routes';
    memDb.current = createInMemoryClassesDb();
    memDb.current.seedUser({
      id: 'tutor_route',
      name: 'Tutor Route',
      roles: new Set(['TUTOR']),
    });
  });

  afterEach(() => {
    authMock.status = { status: 'unauthenticated' };
    delete process.env.AUTH_SECRET;
  });

  it('returns 401 UNAUTHENTICATED with private no-store cache headers when signed out', async () => {
    const req = new Request('http://localhost:3000/api/v1/tutor/classes', { method: 'GET' });
    const res = await getTutorClasses(req);
    expect(res.status).toBe(401);
    expect(res.headers.get('cache-control')).toContain('private, no-store');
    await expect(res.json()).resolves.toEqual({
      success: false,
      errorCode: 'UNAUTHENTICATED',
    });
  });

  it('rejects cross-origin POST with 403 FORBIDDEN even when authenticated as Tutor', async () => {
    authMock.status = {
      status: 'authenticated',
      session: {
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
        user: {
          id: 'tutor_route',
          email: 'tutor_route@example.test',
          username: 'tutor_route',
          name: 'Tutor Route',
          authMethods: ['password'],
          roles: ['tutor'],
          onboardingStatus: 'COMPLETE',
          activeWorkspace: 'tutor',
        },
      },
    };

    const crossOriginReq = new Request('http://localhost:3000/api/v1/tutor/classes', {
      method: 'POST',
      headers: {
        host: 'localhost:3000',
        origin: 'https://csrf.attacker.test',
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        name: 'Should Not Create',
        subjectCode: 'ENGLISH',
        gradeLevel: 'Grade 10',
        classType: 'ONE_TO_ONE',
      }),
    });

    const res = await postTutorClasses(crossOriginReq);
    expect(res.status).toBe(403);
    await expect(res.json()).resolves.toEqual({
      success: false,
      errorCode: 'FORBIDDEN',
    });
  });

  it('creates a class via same-origin POST (201) and blocks non-enrolled student from reading it (404)', async () => {
    authMock.status = {
      status: 'authenticated',
      session: {
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
        user: {
          id: 'tutor_route',
          email: 'tutor_route@example.test',
          username: 'tutor_route',
          name: 'Tutor Route',
          authMethods: ['password'],
          roles: ['tutor'],
          onboardingStatus: 'COMPLETE',
          activeWorkspace: 'tutor',
        },
      },
    };

    const validPost = new Request('http://localhost:3000/api/v1/tutor/classes', {
      method: 'POST',
      headers: {
        host: 'localhost:3000',
        origin: 'http://localhost:3000',
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        name: 'Lớp Hóa 11 Nâng Cao',
        subjectCode: 'CHEMISTRY',
        gradeLevel: 'Lớp 11',
        proficiencyLevel: 'ADVANCED',
        classType: 'SMALL_GROUP',
        maxStudents: 10,
      }),
    });

    const createdRes = await postTutorClasses(validPost);
    expect(createdRes.status).toBe(201);
    const createdPayload = await createdRes.json();
    expect(createdPayload.success).toBe(true);
    expect(createdPayload.data.subjectCode).toBe('CHEMISTRY');

    // Switch session to an unrelated Student and try reading the class detail
    authMock.status = {
      status: 'authenticated',
      session: {
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
        user: {
          id: 'unrelated_student',
          email: 'student@example.test',
          username: 'student',
          name: 'Unrelated Student',
          authMethods: ['password'],
          roles: ['student'],
          onboardingStatus: 'COMPLETE',
          activeWorkspace: 'student',
        },
      },
    };

    const studentGet = new Request(
      `http://localhost:3000/api/v1/student/classes/${createdPayload.data.id}`,
      { method: 'GET' },
    );
    const deniedRes = await getStudentClassDetail(studentGet, {
      params: { classId: createdPayload.data.id },
    });
    expect(deniedRes.status).toBe(404);
    await expect(deniedRes.json()).resolves.toEqual({
      success: false,
      errorCode: 'CLASS_NOT_FOUND',
    });
  });
});
