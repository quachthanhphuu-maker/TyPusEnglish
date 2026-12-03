import 'server-only';

import { getAuthStatus } from './auth';
import type {
  AccountSettingsDTO,
  ActiveSessionDTO,
} from './contracts/auth-contract';
import {
  getAccountSettingsForActor,
  listUserActiveSessions,
} from './services/settings-and-security-service';

export async function listActiveSessionsQuery(): Promise<ActiveSessionDTO[]> {
  const status = await getAuthStatus();
  if (status.status !== 'authenticated') {
    return [];
  }
  return listUserActiveSessions(status.session.user);
}

export async function getAccountSettingsQuery(): Promise<AccountSettingsDTO | null> {
  const status = await getAuthStatus();
  if (status.status !== 'authenticated') {
    return null;
  }
  return getAccountSettingsForActor(status.session.user);
}
