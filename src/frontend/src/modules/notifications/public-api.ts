import 'server-only';

import { countUnreadNotificationsForUser } from './repositories/notification-repository';

/**
 * Server-only read-only bridge for Dashboards & Global Header unread badge.
 */
export async function getUnreadNotificationsCountForUserBridge(
  userId: string,
): Promise<number> {
  const normalized = typeof userId === 'string' ? userId.trim() : '';
  if (!normalized) return 0;
  return countUnreadNotificationsForUser(normalized);
}
