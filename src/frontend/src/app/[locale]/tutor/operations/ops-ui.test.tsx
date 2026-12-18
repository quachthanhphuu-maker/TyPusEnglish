import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import enMessages from '../../../../../messages/en.json';
import viMessages from '../../../../../messages/vi.json';
import type {
  OpsObservatoryBundleDTO,
  RoleOnboardingGuideSectionDTO,
  UserFeedbackReportDTO,
} from '@/modules/ops/contracts/ops-contract';

vi.mock('server-only', () => ({}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
  }),
  usePathname: () => '/vi/tutor/operations',
}));

vi.mock('@/modules/ops/actions', () => ({
  logClientErrorAction: vi.fn(),
  triggerBackupSnapshotAction: vi.fn(),
  verifyBackupSnapshotAction: vi.fn(),
  submitUserFeedbackAction: vi.fn(),
  resolveUserFeedbackAction: vi.fn(),
}));

import { TutorOperationsClient } from './tutor-operations-client';
import { HelpCenterClient } from '../../help/help-center-client';

function collectKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  const keys: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      keys.push(...collectKeys(v as Record<string, unknown>, full));
    } else {
      keys.push(full);
    }
  }
  return keys;
}

const SAMPLE_BUNDLE: OpsObservatoryBundleDTO = {
  health: {
    overallStatus: 'HEALTHY',
    checkedAt: '2026-12-07T07:00:00.000Z',
    environmentProfile: 'production',
    envConfigValid: true,
    missingOptionalCapabilities: [],
    database: {
      status: 'HEALTHY',
      latencyMs: 14,
      appliedMigrationsCount: 11,
    },
    storage: {
      status: 'HEALTHY',
      driverName: 'local-private',
      outsidePublicVerified: true,
    },
    outbox: {
      pendingCount: 2,
      failedCount: 0,
    },
  },
  performance: [
    {
      routeOrOperation: 'GET /api/v1/lessons',
      sampleCount: 120,
      avgDurationMs: 28,
      p95DurationMs: 62,
      maxDurationMs: 110,
      errorCount: 0,
      lastRecordedAt: '2026-12-07T07:00:00.000Z',
    },
  ],
  costAndStorage: {
    aiTelemetry: {
      totalGenerationsCount: 15,
      totalPromptTokens: 4500,
      totalCompletionTokens: 3200,
      totalEstimatedCostUsdCents: 125,
      totalPiiScrubbedEvents: 3,
      byTutor: [],
    },
    storageTelemetry: {
      driverName: 'local-private',
      totalVerifiedFilesCount: 42,
      totalStoredBytes: 5242880,
      perUserQuotaBytes: 104857600,
      dailyUploadQuotaBytes: 52428800,
      estimatedMonthlyStorageUsdCents: 10,
    },
  },
  recentErrors: [
    {
      id: 'err_01',
      source: 'FRONTEND',
      severity: 'ERROR',
      errorCode: 'CHUNK_LOAD_ERROR',
      sanitizedMessage: 'Failed to load chunk',
      routePath: '/vi/tutor/classes',
      actorRole: 'TUTOR',
      createdAt: '2026-12-07T06:00:00.000Z',
    },
  ],
  backups: [
    {
      id: 'bk_01',
      backupLabel: 'Pre-release Snapshot',
      backupKind: 'MANUAL_SNAPSHOT',
      schemaMigrationsCount: 11,
      tableRowCountsSnapshot: { User: 12 },
      checksumSha256: 'abc123def4567890abc123def4567890',
      restoreVerified: true,
      restoreVerifiedAt: '2026-12-07T06:30:00.000Z',
      restoreVerificationNotes: null,
      triggeredByUserId: 'usr_tutor',
      createdAt: '2026-12-07T06:00:00.000Z',
    },
  ],
  migrations: [
    {
      migrationName: '20261204110000_lessons_scheduling_and_attendance',
      hasDocumentedRollbackStrategy: true,
      checkedConstraintsCount: 4,
    },
  ],
  securityReport: {
    totalDependenciesCount: 25,
    totalDevDependenciesCount: 18,
    pinnedPrismaVersion: '6.1.0',
    pinnedNextVersion: '14.2.15',
    securityControlsVerified: {
      argon2PasswordHashing: true,
      csrfMutationOriginGuard: true,
      privateStorageOutsidePublic: true,
      nosniffDownloadHeaders: true,
      ciPipelineConfigured: true,
    },
  },
};

const SAMPLE_FEEDBACK: UserFeedbackReportDTO[] = [
  {
    id: 'fb_01',
    reporterUserId: 'usr_stu',
    reporterName: 'Bé Minh Anh',
    reporterRole: 'STUDENT',
    category: 'BUG_REPORT',
    title: 'Audio player button alignment on mobile',
    description: 'Button wraps slightly on 360px screen',
    pagePath: '/vi/student/materials',
    status: 'OPEN',
    resolutionNote: null,
    resolvedAt: null,
    createdAt: '2026-12-07T05:00:00.000Z',
  },
];

const SAMPLE_GUIDES: RoleOnboardingGuideSectionDTO[] = [
  {
    role: 'tutor',
    titleVi: 'Hướng dẫn Gia sư',
    titleEn: 'Tutor Quickstart Guide',
    steps: [
      {
        stepNumber: 1,
        headingVi: 'Tạo lớp học đầu tiên',
        headingEn: 'Create your first class',
        descriptionVi: 'Thiết lập lớp học và mời học sinh.',
        descriptionEn: 'Set up your class and invite students.',
        targetHref: '/{locale}/tutor/classes',
      },
    ],
  },
];

describe('Task 11 Production Readiness, Help Guides & Bug Reports UI', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('keeps 100% i18n parity for ops and help namespaces between vi.json and en.json', () => {
    expect(collectKeys(enMessages.ops as Record<string, unknown>).sort()).toEqual(
      collectKeys(viMessages.ops as Record<string, unknown>).sort(),
    );
    expect(collectKeys(enMessages.help as Record<string, unknown>).sort()).toEqual(
      collectKeys(viMessages.help as Record<string, unknown>).sort(),
    );
  });

  it('renders TutorOperationsClient in EN & VI with health status, DB latency, p95 table, and AI/Storage costs', () => {
    const enHtml = renderToStaticMarkup(
      <NextIntlClientProvider
        locale="en"
        timeZone="Asia/Ho_Chi_Minh"
        messages={enMessages}
      >
        <TutorOperationsClient
          locale="en"
          initialBundle={SAMPLE_BUNDLE}
          initialFeedback={SAMPLE_FEEDBACK}
        />
      </NextIntlClientProvider>,
    );

    expect(enHtml).toContain('Operations &amp; Production Readiness');
    expect(enHtml).toContain('Healthy');
    expect(enHtml).toContain('14 ms');
    expect(enHtml).toContain('11 migrations applied');
    expect(enHtml).toContain('GET /api/v1/lessons');
    expect(enHtml).toContain('$1.25 USD');

    const viHtml = renderToStaticMarkup(
      <NextIntlClientProvider
        locale="vi"
        timeZone="Asia/Ho_Chi_Minh"
        messages={viMessages}
      >
        <TutorOperationsClient
          locale="vi"
          initialBundle={SAMPLE_BUNDLE}
          initialFeedback={SAMPLE_FEEDBACK}
        />
      </NextIntlClientProvider>,
    );

    expect(viHtml).toContain('Vận hành hệ thống &amp; Sẵn sàng Production');
    expect(viHtml).toContain('Hoạt động tốt');
  });

  it('renders HelpCenterClient with all 4 role tabs, onboarding steps, and bug report form', () => {
    const html = renderToStaticMarkup(
      <NextIntlClientProvider
        locale="en"
        timeZone="Asia/Ho_Chi_Minh"
        messages={enMessages}
      >
        <HelpCenterClient
          locale="en"
          guides={SAMPLE_GUIDES}
          initialMyReports={SAMPLE_FEEDBACK}
        />
      </NextIntlClientProvider>,
    );

    expect(html).toContain('Help Center, Onboarding Guides &amp; Bug Reports');
    expect(html).toContain('Tutor');
    expect(html).toContain('Student');
    expect(html).toContain('Parent');
    expect(html).toContain('Independent Learner');
    expect(html).toContain('Create your first class');
    expect(html).toContain('Audio player button alignment on mobile');
  });
});
