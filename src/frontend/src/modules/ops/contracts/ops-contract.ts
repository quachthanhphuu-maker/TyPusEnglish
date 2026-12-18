import type { AiSystemCostTelemetryBridgeDTO } from '@/modules/ai/contracts/ai-contract';

// ============================================================================
// ENUMS & CONSTANTS (Task 11: 11-001 .. 11-013 — Operations & Quality)
// ============================================================================

export const HEALTH_COMPONENT_STATUSES = ['HEALTHY', 'DEGRADED', 'DOWN'] as const;
export type HealthComponentStatus = (typeof HEALTH_COMPONENT_STATUSES)[number];

export const ERROR_LOG_SOURCES = ['FRONTEND', 'BACKEND', 'API_ROUTE', 'CRON'] as const;
export type ErrorLogSource = (typeof ERROR_LOG_SOURCES)[number];

export const ERROR_SEVERITIES = ['INFO', 'WARN', 'ERROR', 'CRITICAL'] as const;
export type ErrorSeverity = (typeof ERROR_SEVERITIES)[number];

export const FEEDBACK_CATEGORIES = [
  'BUG_REPORT',
  'FEATURE_REQUEST',
  'UX_FEEDBACK',
  'CONTENT_ISSUE',
] as const;
export type FeedbackCategory = (typeof FEEDBACK_CATEGORIES)[number];

export const FEEDBACK_STATUSES = ['OPEN', 'IN_REVIEW', 'RESOLVED'] as const;
export type FeedbackStatus = (typeof FEEDBACK_STATUSES)[number];

export const GUIDE_AUDIENCE_ROLES = [
  'tutor',
  'student',
  'parent',
  'independent_learner',
] as const;
export type GuideAudienceRole = (typeof GUIDE_AUDIENCE_ROLES)[number];

export type OpsErrorCode =
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'VALIDATION_ERROR'
  | 'BACKUP_NOT_FOUND'
  | 'FEEDBACK_NOT_FOUND'
  | 'RATE_LIMITED'
  | 'INTERNAL_ERROR';

export type OpsActionResult<T> =
  | { success: true; data: T }
  | {
      success: false;
      errorCode: OpsErrorCode;
      fieldErrors?: Partial<Record<string, string>>;
    };

// ============================================================================
// HEALTH, ENVIRONMENT, MIGRATION & PERFORMANCE MONITORING (11-004, 11-005, 11-009, 11-010, 11-011)
// ============================================================================

export interface SystemHealthProbeDTO {
  overallStatus: HealthComponentStatus;
  checkedAt: string;
  environmentProfile: 'development' | 'staging' | 'production' | 'test'; // 11-009
  envConfigValid: boolean;
  missingOptionalCapabilities: string[];
  database: {
    status: HealthComponentStatus;
    latencyMs: number;
    appliedMigrationsCount: number; // 11-010
  };
  storage: {
    status: HealthComponentStatus;
    driverName: 'local-private' | 's3-private';
    outsidePublicVerified: boolean;
  };
  outbox: {
    pendingCount: number;
    failedCount: number;
  };
}

export interface ApiPerformanceSummaryDTO {
  routeOrOperation: string;
  sampleCount: number;
  avgDurationMs: number;
  p95DurationMs: number;
  maxDurationMs: number;
  errorCount: number;
  lastRecordedAt: string;
}

export interface MigrationRollbackStatusItemDTO {
  migrationName: string;
  hasDocumentedRollbackStrategy: boolean; // 11-010
  checkedConstraintsCount: number;
}

export interface DependencySecurityReportDTO {
  totalDependenciesCount: number;
  totalDevDependenciesCount: number;
  pinnedPrismaVersion: string;
  pinnedNextVersion: string;
  securityControlsVerified: {
    argon2PasswordHashing: boolean;
    csrfMutationOriginGuard: boolean;
    privateStorageOutsidePublic: boolean;
    nosniffDownloadHeaders: boolean;
    ciPipelineConfigured: boolean; // 11-008
  };
}

// ============================================================================
// BACKUP & RESTORE VERIFICATION LEDGER (11-001, 11-002)
// ============================================================================

export interface DatabaseBackupRecordDTO {
  id: string;
  backupLabel: string;
  backupKind: 'SCHEDULED' | 'MANUAL_SNAPSHOT';
  schemaMigrationsCount: number;
  tableRowCountsSnapshot: Record<string, number>;
  checksumSha256: string;
  restoreVerified: boolean; // 11-002
  restoreVerifiedAt: string | null;
  restoreVerificationNotes: string | null;
  triggeredByUserId: string | null;
  createdAt: string;
}

// ============================================================================
// ERROR LOGGING & AI / STORAGE COST OBSERVATORY (11-003, 11-006)
// ============================================================================

export interface AppErrorLogDTO {
  id: string;
  source: ErrorLogSource;
  severity: ErrorSeverity;
  errorCode: string;
  sanitizedMessage: string; // 11-003 PII & secrets stripped!
  routePath: string | null;
  actorRole: string | null;
  createdAt: string;
}

export interface LogClientErrorInput {
  severity?: ErrorSeverity;
  errorCode?: string;
  message: string;
  routePath?: string | null;
}

export interface StorageAndAiCostObservatoryDTO {
  aiTelemetry: AiSystemCostTelemetryBridgeDTO; // 11-006 AI token & USD cents cost
  storageTelemetry: {
    driverName: 'local-private' | 's3-private';
    totalVerifiedFilesCount: number;
    totalStoredBytes: number;
    perUserQuotaBytes: number;
    dailyUploadQuotaBytes: number;
    estimatedMonthlyStorageUsdCents: number;
  };
}

export interface OpsObservatoryBundleDTO {
  health: SystemHealthProbeDTO; // 11-004, 11-009
  performance: ApiPerformanceSummaryDTO[]; // 11-005
  costAndStorage: StorageAndAiCostObservatoryDTO; // 11-006
  recentErrors: AppErrorLogDTO[]; // 11-003
  backups: DatabaseBackupRecordDTO[]; // 11-001, 11-002
  migrations: MigrationRollbackStatusItemDTO[]; // 11-010
  securityReport: DependencySecurityReportDTO; // 11-008, 11-011
}

// ============================================================================
// ROLE GUIDES & USER FEEDBACK / BUG REPORTS (11-012, 11-013)
// ============================================================================

export interface RoleOnboardingGuideSectionDTO {
  role: GuideAudienceRole;
  titleVi: string;
  titleEn: string;
  steps: Array<{
    stepNumber: number;
    headingVi: string;
    headingEn: string;
    descriptionVi: string;
    descriptionEn: string;
    targetHref: string;
  }>;
}

export interface UserFeedbackReportDTO {
  id: string;
  reporterUserId: string;
  reporterName: string;
  reporterRole: string;
  category: FeedbackCategory;
  title: string;
  description: string;
  pagePath: string | null;
  status: FeedbackStatus;
  resolutionNote: string | null;
  resolvedAt: string | null;
  createdAt: string;
}

export interface SubmitUserFeedbackInput {
  category: FeedbackCategory;
  title: string;
  description: string;
  pagePath?: string | null;
}

export interface ResolveUserFeedbackInput {
  status: 'IN_REVIEW' | 'RESOLVED';
  resolutionNote?: string | null;
}
