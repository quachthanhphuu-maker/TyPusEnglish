/**
 * Multi-Environment Configuration Validator (Task 11-009)
 * Checks presence (boolean only — NEVER returns or logs secret values!)
 * for development | staging | production | test profiles.
 */

export type EnvironmentProfile = 'development' | 'staging' | 'production' | 'test';

export interface EnvironmentValidationResult {
  environmentProfile: EnvironmentProfile;
  envConfigValid: boolean;
  missingRequiredVars: string[];
  missingOptionalCapabilities: string[];
}

function hasNonEmptyEnv(
  env: Record<string, string | undefined>,
  key: string,
): boolean {
  const val = env[key];
  return typeof val === 'string' && val.trim().length > 0;
}

export function resolveEnvironmentProfile(
  env: Record<string, string | undefined> = process.env,
): EnvironmentProfile {
  const explicit = (
    env.APP_ENV ||
    env.NEXT_PUBLIC_APP_ENV ||
    env.VERCEL_ENV ||
    ''
  )
    .trim()
    .toLowerCase();

  if (explicit === 'staging' || explicit === 'preview') {
    return 'staging';
  }
  if (explicit === 'production') {
    return 'production';
  }
  if (explicit === 'test') {
    return 'test';
  }
  if (explicit === 'development') {
    return 'development';
  }

  const nodeEnv = (env.NODE_ENV || '').trim().toLowerCase();
  if (nodeEnv === 'production') return 'production';
  if (nodeEnv === 'test') return 'test';
  return 'development';
}

export function validateEnvironmentProfile(
  env: Record<string, string | undefined> = process.env,
): EnvironmentValidationResult {
  const environmentProfile = resolveEnvironmentProfile(env);
  const missingRequiredVars: string[] = [];

  if (!hasNonEmptyEnv(env, 'DATABASE_URL')) {
    missingRequiredVars.push('DATABASE_URL');
  }

  const hasAuthSecret =
    hasNonEmptyEnv(env, 'NEXTAUTH_SECRET') || hasNonEmptyEnv(env, 'AUTH_SECRET');
  if (!hasAuthSecret) {
    missingRequiredVars.push('NEXTAUTH_SECRET');
  }

  if (environmentProfile === 'staging' || environmentProfile === 'production') {
    if (!hasNonEmptyEnv(env, 'NEXTAUTH_URL')) {
      missingRequiredVars.push('NEXTAUTH_URL');
    }
  }

  const missingOptionalCapabilities: string[] = [];

  const hasS3 =
    hasNonEmptyEnv(env, 'S3_BUCKET') &&
    hasNonEmptyEnv(env, 'S3_ACCESS_KEY_ID') &&
    hasNonEmptyEnv(env, 'S3_SECRET_ACCESS_KEY') &&
    (hasNonEmptyEnv(env, 'S3_REGION') || hasNonEmptyEnv(env, 'S3_ENDPOINT'));
  if (!hasS3) {
    missingOptionalCapabilities.push('S3_PRIVATE_STORAGE');
  }

  if (!hasNonEmptyEnv(env, 'GEMINI_API_KEY')) {
    missingOptionalCapabilities.push('GEMINI_AI_PROVIDER');
  }

  const hasGmailOrSmtp =
    (hasNonEmptyEnv(env, 'GMAIL_CLIENT_ID') &&
      hasNonEmptyEnv(env, 'GMAIL_CLIENT_SECRET') &&
      hasNonEmptyEnv(env, 'GMAIL_REFRESH_TOKEN')) ||
    (hasNonEmptyEnv(env, 'SMTP_HOST') && hasNonEmptyEnv(env, 'SMTP_USER'));
  if (!hasGmailOrSmtp) {
    missingOptionalCapabilities.push('EMAIL_DELIVERY_PROVIDER');
  }

  const hasGoogleOAuth =
    hasNonEmptyEnv(env, 'GOOGLE_CLIENT_ID') &&
    hasNonEmptyEnv(env, 'GOOGLE_CLIENT_SECRET');
  if (!hasGoogleOAuth) {
    missingOptionalCapabilities.push('GOOGLE_OAUTH');
  }

  const hasGithubOAuth =
    hasNonEmptyEnv(env, 'GITHUB_CLIENT_ID') &&
    hasNonEmptyEnv(env, 'GITHUB_CLIENT_SECRET');
  if (!hasGithubOAuth) {
    missingOptionalCapabilities.push('GITHUB_OAUTH');
  }

  return {
    environmentProfile,
    envConfigValid: missingRequiredVars.length === 0,
    missingRequiredVars,
    missingOptionalCapabilities,
  };
}
