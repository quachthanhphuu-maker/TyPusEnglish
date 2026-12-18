/**
 * MVP feature flags (read-only env checks).
 * Non-MVP / post-MVP surfaces default to OFF unless explicitly enabled.
 */
export function isSelfStudyEnabled(): boolean {
  return process.env.NEXT_PUBLIC_ENABLE_SELF_STUDY === 'true';
}
