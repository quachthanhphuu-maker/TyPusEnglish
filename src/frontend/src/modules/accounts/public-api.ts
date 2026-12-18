import 'server-only';

/**
 * Public cross-module API for the Accounts domain.
 * Sibling modules (Classes, Parents, etc.) MUST import account operations from here
 * rather than importing internal `accounts/services/*` paths directly.
 */
export {
  ensureDefaultWorkspacePreference,
  grantVerifiedInvitationRole,
  verifyInvitationRecipientEmail,
  type VerifiedRecipientCheckResult,
} from './services/account-service';
