import crypto from 'node:crypto';

const LINK_CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

export function hashParentInviteToken(rawTokenOrCode: string): string {
  return crypto
    .createHash('sha256')
    .update(rawTokenOrCode.trim())
    .digest('hex');
}

export function generateRawParentInviteToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

export function generateParentLinkCode(): string {
  const bytes = crypto.randomBytes(8);
  let out = '';
  for (let i = 0; i < 8; i += 1) {
    out += LINK_CODE_ALPHABET[bytes[i]! % LINK_CODE_ALPHABET.length];
  }
  return `PAR-${out.slice(0, 4)}-${out.slice(4, 8)}`;
}

export function normalizeParentTokenOrCode(raw: string): string {
  return raw.trim();
}

export function normalizeParentLinkCode(raw: string): string {
  return raw.trim().toUpperCase();
}

export function maskParentEmailHint(email?: string | null): string | null {
  if (!email) return null;
  const trimmed = email.trim().toLowerCase();
  const atIndex = trimmed.indexOf('@');
  if (atIndex <= 0) return null;
  const local = trimmed.slice(0, atIndex);
  const domain = trimmed.slice(atIndex + 1);
  if (!domain) return null;
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}

export function buildParentInviteUrl(rawTokenOrCode: string): string {
  const baseUrl =
    process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, '') || 'http://localhost:3000';
  return `${baseUrl}/vi/parent/invite?token=${encodeURIComponent(rawTokenOrCode)}`;
}
