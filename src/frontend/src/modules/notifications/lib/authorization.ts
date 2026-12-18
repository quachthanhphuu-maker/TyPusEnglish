import type { UserDTO } from '@/modules/accounts/contracts/auth-contract';
import { NotificationDomainError } from './errors';

export type NotificationPolicyAction =
  | 'THREAD_ACCESS'
  | 'MESSAGE_EDIT_OR_REVOKE'
  | 'MESSAGE_PIN'
  | 'ANNOUNCEMENT_CREATE'
  | 'ANNOUNCEMENT_PIN'
  | 'ANNOUNCEMENT_READ'
  | 'INBOX_ACCESS'
  | 'ATTACHMENT_UPLOAD';

export interface NotificationPolicyResource {
  ownerTutorId?: string | null;
  senderUserId?: string | null;
  isParticipant?: boolean;
  hasLiveRelationship?: boolean;
  isRecipient?: boolean;
}

const ALLOWED_CALL_HOSTS = [
  'meet.google.com',
  'zoom.us',
  'teams.microsoft.com',
  'teams.live.com',
  'meet.jit.si',
  'whereby.com',
  'webex.com',
  'skype.com',
];

export function assertSafeHttpsCallUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new NotificationDomainError('UNSAFE_CALL_URL', {
      callRoomUrl: 'INVALID_CALL_URL',
    });
  }

  if (parsed.protocol !== 'https:' || parsed.username || parsed.password) {
    throw new NotificationDomainError('UNSAFE_CALL_URL', {
      callRoomUrl: 'HTTPS_CALL_URL_REQUIRED',
    });
  }

  const host = parsed.hostname.toLowerCase();
  const isAllowed = ALLOWED_CALL_HOSTS.some(
    (allowed) => host === allowed || host.endsWith(`.${allowed}`),
  );

  if (!isAllowed) {
    throw new NotificationDomainError('UNSAFE_CALL_URL', {
      callRoomUrl: 'UNSUPPORTED_CALL_PROVIDER',
    });
  }

  return parsed.toString();
}

/**
 * Deny-by-default authorization policy for Module 09 (Messaging, Announcements & Notifications).
 * Enforces live relationship checks (`hasLiveRelationship === true`) on every chat access.
 */
export function canNotification(
  actor: UserDTO | null | undefined,
  action: NotificationPolicyAction,
  resource: NotificationPolicyResource = {},
): boolean {
  if (!actor || !actor.id || !Array.isArray(actor.roles)) {
    return false;
  }

  const isTutor = actor.roles.includes('tutor');
  const isStudent = actor.roles.includes('student');
  const isParent = actor.roles.includes('parent');
  const ownsClassOrThread = Boolean(
    resource.ownerTutorId && resource.ownerTutorId === actor.id,
  );

  switch (action) {
    case 'THREAD_ACCESS':
      if (isTutor && ownsClassOrThread) return true;
      return Boolean(resource.isParticipant && resource.hasLiveRelationship);

    case 'MESSAGE_EDIT_OR_REVOKE':
      if (!resource.hasLiveRelationship) return false;
      if (resource.senderUserId === actor.id) return true;
      return false;

    case 'MESSAGE_PIN':
      if (!resource.hasLiveRelationship) return false;
      if (isTutor && ownsClassOrThread) return true;
      return Boolean(resource.isParticipant);

    case 'ANNOUNCEMENT_CREATE':
    case 'ANNOUNCEMENT_PIN':
      return isTutor && ownsClassOrThread;

    case 'ANNOUNCEMENT_READ':
      if (isTutor && ownsClassOrThread) return true;
      return (isStudent || isParent) && Boolean(resource.isRecipient);

    case 'INBOX_ACCESS':
      return true;

    case 'ATTACHMENT_UPLOAD':
      return isTutor || isStudent || isParent;

    default:
      return false;
  }
}
