import type { AuthErrorCode } from '../contracts/auth-contract';

export function mapAuthJsError(value: string | null | undefined): AuthErrorCode {
  if (value === 'Verification') return 'LINK_INVALID';
  if (value === 'AccessDenied') return 'FORBIDDEN';
  if (value === 'SessionRequired') return 'UNAUTHENTICATED';
  if (value === 'OAuthAccountNotLinked') return 'AUTH_METHOD_CONFLICT';
  return 'INTERNAL_ERROR';
}
