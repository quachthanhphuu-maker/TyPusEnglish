import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { UserDTO } from '@/modules/accounts/contracts/auth-contract';
import type { AiSystemCostTelemetryBridgeDTO } from '@/modules/ai/contracts/ai-contract';

vi.mock('server-only', () => ({}));

const {
  mockQueryRaw,
  mockPrisma,
  mockAiCostBridge,
  mockGetAuthStatus,
} = vi.hoisted(() => {
  const mockQueryRaw = vi.fn();
  const mockAiCostBridge = vi.fn<() => Promise<AiSystemCostTelemetryBridgeDTO>>();
  const mockGetAuthStatus = vi.fn();

  const mockPrisma = {
    $queryRaw: mockQueryRaw,
    outboxEvent: {
      count: vi.fn(),
    },
    apiPerformanceSample: {
      create: vi.fn(),
      findMany: vi.fn(),
    },
    appErrorLog: {
      create: vi.fn(),
      findMany: vi.fn(),
    },
    databaseBackupRecord: {
      create: vi.fn(),
      findMany: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    userFeedbackReport: {
      create: vi.fn(),
      findMany: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
      count: vi.fn(),
    },
    attachment: {
      aggregate: vi.fn(),
      count: vi.fn(),
    },
    user: { count: vi.fn() },
    class: { count: vi.fn() },
    enrollment: { count: vi.fn() },
    lesson: { count: vi.fn() },
    assignment: { count: vi.fn() },
    submission: { count: vi.fn() },
    tuitionCharge: { count: vi.fn() },
    aiDraftRecord: { count: vi.fn() },
  };

  return { mockQueryRaw, mockPrisma, mockAiCostBridge, mockGetAuthStatus };
});

vi.mock('@/lib/db/prisma', () => ({
  prisma: mockPrisma,
}));

vi.mock('@/modules/ai/public-api', () => ({
  getAiSystemCostTelemetryBridge: mockAiCostBridge,
}));

vi.mock('@/modules/accounts/auth', () => ({
  getAuthStatus: mockGetAuthStatus,
}));

import {
  sanitizeErrorCode,
  sanitizeErrorLogMessage,
  sanitizeRoutePath,
} from '../lib/log-sanitizer';
import { validateEnvironmentProfile } from '../lib/env-validator';
import { assertSameOriginMutation } from '../lib/http-response';
import {
  buildDependencySecurityReport,
  computeApiPerformanceSummaries,
  computeBackupSnapshotChecksum,
  getOpsObservatoryBundle,
  getSystemHealthProbe,
  inspectMigrationRollbackStatus,
  listRoleOnboardingGuides,
  listUserFeedbackReports,
  recordAppErrorLog,
  recordDatabaseBackupSnapshot,
  resolveUserFeedbackReport,
  submitUserFeedbackReport,
  verifyDatabaseBackupIntegrity,
} from '../services/ops-service';

const TUTOR_ACTOR: UserDTO = {
  id: 'usr_tutor_01',
  email: 'tutor.synthetic@example.test',
  username: 'tutor_synthetic',
  name: 'Cô Lan Anh',
  authMethods: ['password'],
  roles: ['tutor'],
  onboardingStatus: 'COMPLETE',
  activeWorkspace: 'tutor',
};

const STUDENT_ACTOR: UserDTO = {
  id: 'usr_student_01',
  email: 'student.synthetic@example.test',
  username: 'student_synthetic',
  name: 'Bé Minh Anh',
  authMethods: ['password'],
  roles: ['student'],
  onboardingStatus: 'COMPLETE',
  activeWorkspace: 'student',
};

describe('Task 11 Production Readiness, Operations & Quality (11-001 .. 11-013)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockQueryRaw.mockResolvedValue([{ count: 14 }]);
    mockPrisma.outboxEvent.count.mockResolvedValue(0);
    mockPrisma.apiPerformanceSample.create.mockResolvedValue({ id: 'perf_1' });
    mockPrisma.apiPerformanceSample.findMany.mockResolvedValue([]);
    mockPrisma.appErrorLog.findMany.mockResolvedValue([]);
    mockPrisma.databaseBackupRecord.findMany.mockResolvedValue([]);
    mockPrisma.attachment.aggregate.mockResolvedValue({
      _count: { _all: 12 },
      _sum: { sizeBytes: 10 * 1024 * 1024 },
    });
    mockAiCostBridge.mockResolvedValue({
      totalGenerationsCount: 18,
      totalPromptTokens: 6400,
      totalCompletionTokens: 4100,
      totalEstimatedCostUsdCents: 145,
      totalPiiScrubbedEvents: 4,
      byTutor: [
        {
          tutorId: TUTOR_ACTOR.id,
          tutorName: TUTOR_ACTOR.name ?? 'Tutor',
          planTier: 'PRO',
          generationsCount: 18,
          usedTokensThisMonth: 10500,
          usedCostUsdCentsThisMonth: 145,
          monthlyBudgetUsdCents: 5000,
        },
      ],
    });
  });

  it('11-003: strips Bearer tokens, JWTs, cookies, emails, phones, DB URLs, and secrets from error logs', async () => {
    const rawError = [
      'Failed connecting to postgresql://admin:SuperSecretPass@db.internal:5432/typus_prod',
      'Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c',
      'Cookie: __Secure-next-auth.session-token=tok_secret_123456; theme=dark',
      'AUTH_SECRET=my_ultra_secret_key GEMINI_API_KEY=AIzaSyA1234567890abcdefghijk123456',
      'Contact parent.real@gmail.com or 0912345678 password=hunter2',
    ].join(' | ');

    const sanitized = sanitizeErrorLogMessage(rawError);
    expect(sanitized).not.toContain('SuperSecretPass');
    expect(sanitized).not.toContain('eyJhbGciOiJIUzI1NiIs');
    expect(sanitized).not.toContain('tok_secret_123456');
    expect(sanitized).not.toContain('my_ultra_secret_key');
    expect(sanitized).not.toContain('AIzaSyA1234567890');
    expect(sanitized).not.toContain('parent.real@gmail.com');
    expect(sanitized).not.toContain('0912345678');
    expect(sanitized).not.toContain('hunter2');
    expect(sanitized).toContain('[REDACTED_DB_URL]');
    expect(sanitized).toContain('[REDACTED_EMAIL]');
    expect(sanitized).toContain('[REDACTED_PHONE]');

    expect(sanitizeRoutePath('/vi/tutor/classes?token=secret123#frag')).toBe(
      '/vi/tutor/classes',
    );
    expect(sanitizeErrorCode('chunk load error!')).toBe('CHUNK_LOAD_ERROR_');

    mockPrisma.appErrorLog.create.mockImplementationOnce(async ({ data }) => ({
      id: 'err_log_1',
      ...data,
      createdAt: new Date('2026-12-07T08:00:00.000Z'),
    }));

    const saved = await recordAppErrorLog(
      {
        severity: 'ERROR',
        errorCode: 'API_FAIL',
        message: 'Failed with Bearer abcdef123456 for user@example.test',
        routePath: '/vi/tutor/operations?secret=1',
      },
      TUTOR_ACTOR,
    );

    expect(saved.sanitizedMessage).not.toContain('abcdef123456');
    expect(saved.sanitizedMessage).not.toContain('user@example.test');
    expect(saved.routePath).toBe('/vi/tutor/operations');
    expect(saved.actorRole).toBe('TUTOR');
  });

  it('11-009: validates multi-environment profiles without ever leaking secret values', () => {
    const prodValid = validateEnvironmentProfile({
      APP_ENV: 'production',
      DATABASE_URL: 'postgresql://secret-user:secret-pass@prod/db',
      NEXTAUTH_SECRET: 'super-secret-value-xyz',
      NEXTAUTH_URL: 'https://typus.example.com',
      S3_BUCKET: 'typus-private',
      S3_ACCESS_KEY_ID: 'key-id',
      S3_SECRET_ACCESS_KEY: 'key-secret',
      S3_REGION: 'ap-southeast-1',
      GEMINI_API_KEY: 'AIzaSyFakeKey12345678901234567890',
    });

    expect(prodValid.environmentProfile).toBe('production');
    expect(prodValid.envConfigValid).toBe(true);
    expect(prodValid.missingRequiredVars).toEqual([]);
    const serialized = JSON.stringify(prodValid);
    expect(serialized).not.toContain('secret-pass');
    expect(serialized).not.toContain('super-secret-value-xyz');
    expect(serialized).not.toContain('AIzaSyFakeKey');

    const stagingInvalid = validateEnvironmentProfile({
      APP_ENV: 'staging',
      DATABASE_URL: 'postgresql://staging/db',
    });
    expect(stagingInvalid.environmentProfile).toBe('staging');
    expect(stagingInvalid.envConfigValid).toBe(false);
    expect(stagingInvalid.missingRequiredVars).toContain('NEXTAUTH_SECRET');
    expect(stagingInvalid.missingRequiredVars).toContain('NEXTAUTH_URL');
    expect(stagingInvalid.missingOptionalCapabilities).toContain(
      'S3_PRIVATE_STORAGE',
    );
  });

  it('11-004 & 11-005: probes DB/storage/outbox health, records perf sample, and computes p95 metrics', async () => {
    mockQueryRaw
      .mockResolvedValueOnce([{ '?column?': 1 }])
      .mockResolvedValueOnce([{ count: 14 }]);
    mockPrisma.outboxEvent.count
      .mockResolvedValueOnce(3) // PENDING
      .mockResolvedValueOnce(0); // FAILED

    const probe = await getSystemHealthProbe();
    expect(probe.database.status).toBe('HEALTHY');
    expect(probe.database.appliedMigrationsCount).toBe(14);
    expect(probe.storage.outsidePublicVerified).toBe(true);
    expect(probe.outbox).toEqual({ pendingCount: 3, failedCount: 0 });
    expect(mockPrisma.apiPerformanceSample.create).toHaveBeenCalledTimes(1);

    const baseDate = new Date('2026-12-07T08:00:00.000Z');
    const samples = Array.from({ length: 20 }, (_, i) => ({
      routeOrOperation: 'GET /api/v1/lessons',
      durationMs: (i + 1) * 10, // 10..200ms -> p95 (19th) = 190ms, max = 200ms, avg = 105ms
      isError: i === 19,
      createdAt: new Date(baseDate.getTime() + i * 1000),
    }));

    const summaries = computeApiPerformanceSummaries(samples);
    expect(summaries).toHaveLength(1);
    expect(summaries[0]).toMatchObject({
      routeOrOperation: 'GET /api/v1/lessons',
      sampleCount: 20,
      avgDurationMs: 105,
      p95DurationMs: 190,
      maxDurationMs: 200,
      errorCount: 1,
    });
  });

  it('11-001 & 11-002: creates SHA-256 backup snapshots (tutor-only) and verifies integrity', async () => {
    await expect(
      recordDatabaseBackupSnapshot(STUDENT_ACTOR, 'Unauthorized'),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });

    mockQueryRaw.mockResolvedValueOnce([{ count: 14 }]);
    mockPrisma.user.count.mockResolvedValue(5);
    mockPrisma.class.count.mockResolvedValue(3);
    mockPrisma.enrollment.count.mockResolvedValue(10);
    mockPrisma.lesson.count.mockResolvedValue(20);
    mockPrisma.assignment.count.mockResolvedValue(8);
    mockPrisma.submission.count.mockResolvedValue(15);
    mockPrisma.attachment.count.mockResolvedValue(12);
    mockPrisma.tuitionCharge.count.mockResolvedValue(6);
    mockPrisma.aiDraftRecord.count.mockResolvedValue(4);
    mockPrisma.userFeedbackReport.count.mockResolvedValue(2);

    let storedRecord: Record<string, unknown> | null = null;
    mockPrisma.databaseBackupRecord.create.mockImplementationOnce(
      async ({ data }) => {
        storedRecord = {
          id: 'bk_001',
          ...data,
          restoreVerifiedAt: null,
          restoreVerificationNotes: null,
          createdAt: new Date('2026-12-07T09:00:00.000Z'),
        };
        return storedRecord;
      },
    );

    const snapshot = await recordDatabaseBackupSnapshot(
      TUTOR_ACTOR,
      'Pre-release Snapshot',
    );
    expect(snapshot.id).toBe('bk_001');
    expect(snapshot.checksumSha256).toHaveLength(64);
    expect(snapshot.tableRowCountsSnapshot.users).toBe(5);
    expect(snapshot.restoreVerified).toBe(false);

    const expectedHash = computeBackupSnapshotChecksum({
      backupLabel: snapshot.backupLabel,
      schemaMigrationsCount: snapshot.schemaMigrationsCount,
      tableRowCountsSnapshot: snapshot.tableRowCountsSnapshot,
    });
    expect(snapshot.checksumSha256).toBe(expectedHash);

    mockPrisma.databaseBackupRecord.findUnique.mockResolvedValueOnce(
      storedRecord,
    );
    mockQueryRaw.mockResolvedValueOnce([{ '?column?': 1 }]);
    mockPrisma.user.count.mockResolvedValueOnce(5);
    mockPrisma.databaseBackupRecord.update.mockImplementationOnce(
      async ({ data }) => ({
        ...storedRecord,
        ...data,
      }),
    );

    const verified = await verifyDatabaseBackupIntegrity(TUTOR_ACTOR, 'bk_001');
    expect(verified.restoreVerified).toBe(true);
    expect(verified.restoreVerifiedAt).not.toBeNull();
    expect(verified.restoreVerificationNotes).toContain('SHA-256 checksum verified');
  });

  it('11-006, 11-008, 11-010, 11-011: aggregates AI+Storage costs, migration rollback status, and dependency security', async () => {
    mockQueryRaw
      .mockResolvedValueOnce([{ '?column?': 1 }])
      .mockResolvedValueOnce([{ count: 14 }]);

    const bundle = await getOpsObservatoryBundle(TUTOR_ACTOR);
    expect(mockAiCostBridge).toHaveBeenCalledTimes(1);
    expect(bundle.costAndStorage.aiTelemetry.totalEstimatedCostUsdCents).toBe(145);
    expect(bundle.costAndStorage.storageTelemetry.totalVerifiedFilesCount).toBe(12);
    expect(bundle.costAndStorage.storageTelemetry.totalStoredBytes).toBe(
      10 * 1024 * 1024,
    );

    const migrations = await inspectMigrationRollbackStatus();
    const opsMigration = migrations.find(
      (m) =>
        m.migrationName ===
        '20261207153000_ops_observability_backups_and_feedback',
    );
    expect(opsMigration).toBeDefined();
    expect(opsMigration?.hasDocumentedRollbackStrategy).toBe(true);
    expect((opsMigration?.checkedConstraintsCount ?? 0) >= 6).toBe(true);

    const secReport = await buildDependencySecurityReport();
    expect(secReport.totalDependenciesCount).toBeGreaterThan(5);
    expect(secReport.securityControlsVerified.argon2PasswordHashing).toBe(true);
    expect(secReport.securityControlsVerified.ciPipelineConfigured).toBe(true);
  });

  it('11-012 & 11-013: serves 4 role guides and enforces feedback submission & tutor-only resolution', async () => {
    const guides = listRoleOnboardingGuides();
    expect(guides.map((g) => g.role)).toEqual([
      'tutor',
      'student',
      'parent',
      'independent_learner',
    ]);
    for (const guide of guides) {
      expect(guide.titleVi.length).toBeGreaterThan(3);
      expect(guide.titleEn.length).toBeGreaterThan(3);
      expect(guide.steps.length).toBeGreaterThanOrEqual(3);
    }

    mockPrisma.userFeedbackReport.create.mockImplementationOnce(
      async ({ data }) => ({
        id: 'fb_01',
        ...data,
        resolutionNote: null,
        resolvedByUserId: null,
        resolvedAt: null,
        createdAt: new Date('2026-12-07T09:10:00.000Z'),
        updatedAt: new Date('2026-12-07T09:10:00.000Z'),
      }),
    );

    const created = await submitUserFeedbackReport(STUDENT_ACTOR, {
      category: 'BUG_REPORT',
      title: 'Audio button overlaps on small screens',
      description: 'The audio play button wraps slightly on 360px viewport.',
      pagePath: '/vi/student/materials?debug=1',
    });

    expect(created.status).toBe('OPEN');
    expect(created.pagePath).toBe('/vi/student/materials');
    expect(created.reporterUserId).toBe(STUDENT_ACTOR.id);

    mockPrisma.userFeedbackReport.findMany.mockResolvedValueOnce([]);
    await listUserFeedbackReports(STUDENT_ACTOR, 'ALL');
    expect(mockPrisma.userFeedbackReport.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { reporterUserId: STUDENT_ACTOR.id },
      }),
    );

    await expect(
      resolveUserFeedbackReport(STUDENT_ACTOR, 'fb_01', {
        status: 'RESOLVED',
        resolutionNote: 'Student cannot resolve',
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });

    mockPrisma.userFeedbackReport.findUnique.mockResolvedValueOnce({
      id: 'fb_01',
      reporterUserId: STUDENT_ACTOR.id,
      reporterName: STUDENT_ACTOR.name ?? 'Student',
      reporterRole: 'STUDENT',
      category: 'BUG_REPORT',
      title: created.title,
      description: created.description,
      pagePath: created.pagePath,
      status: 'OPEN',
      resolutionNote: null,
      resolvedByUserId: null,
      resolvedAt: null,
      createdAt: new Date('2026-12-07T09:10:00.000Z'),
      updatedAt: new Date('2026-12-07T09:10:00.000Z'),
    });
    mockPrisma.userFeedbackReport.update.mockImplementationOnce(
      async ({ data }) => ({
        id: 'fb_01',
        reporterUserId: STUDENT_ACTOR.id,
        reporterName: STUDENT_ACTOR.name ?? 'Student',
        reporterRole: 'STUDENT',
        category: 'BUG_REPORT',
        title: created.title,
        description: created.description,
        pagePath: created.pagePath,
        ...data,
        createdAt: new Date('2026-12-07T09:10:00.000Z'),
        updatedAt: new Date('2026-12-07T09:15:00.000Z'),
      }),
    );

    const resolved = await resolveUserFeedbackReport(TUTOR_ACTOR, 'fb_01', {
      status: 'RESOLVED',
      resolutionNote: 'Fixed responsive flex wrap in release 1.0.',
    });
    expect(resolved.status).toBe('RESOLVED');
    expect(resolved.resolvedAt).not.toBeNull();
    expect(resolved.resolutionNote).toContain('Fixed responsive flex wrap');
  });

  it('enforces same-origin CSRF protection on mutating ops API requests', () => {
    const missingOriginReq = new Request('http://localhost:3000/api/v1/ops/errors', {
      method: 'POST',
      headers: { host: 'localhost:3000' },
    });
    expect(() => assertSameOriginMutation(missingOriginReq)).toThrow();

    const crossOriginReq = new Request('http://localhost:3000/api/v1/ops/errors', {
      method: 'POST',
      headers: {
        host: 'localhost:3000',
        origin: 'https://evil.example.com',
      },
    });
    expect(() => assertSameOriginMutation(crossOriginReq)).toThrow();

    const sameOriginReq = new Request('http://localhost:3000/api/v1/ops/errors', {
      method: 'POST',
      headers: {
        host: 'localhost:3000',
        origin: 'http://localhost:3000',
      },
    });
    expect(() => assertSameOriginMutation(sameOriginReq)).not.toThrow();
  });
});
