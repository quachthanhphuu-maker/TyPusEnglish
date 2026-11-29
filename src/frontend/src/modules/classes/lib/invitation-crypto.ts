import { createHash, randomBytes } from 'node:crypto';

const CLASS_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // Exactly 32 unambiguous chars
export const CLASS_CODE_LENGTH = 8;

export function hashInvitationSecret(secretValue: string): string {
  return createHash('sha256').update(secretValue).digest('hex');
}

export function generateDirectInviteToken(): string {
  return randomBytes(32).toString('base64url');
}

export function generateClassJoinCode(): string {
  const bytes = randomBytes(CLASS_CODE_LENGTH);
  let code = '';
  for (let i = 0; i < CLASS_CODE_LENGTH; i += 1) {
    // 32 characters => bitmask & 31 produces a uniform distribution without modulo bias.
    code += CLASS_CODE_ALPHABET[bytes[i] & 31];
  }
  return code;
}

export function normalizeClassJoinCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.replace(/[\s-]+/g, '').toUpperCase();
  if (cleaned.length !== CLASS_CODE_LENGTH) return null;
  for (let i = 0; i < cleaned.length; i += 1) {
    if (!CLASS_CODE_ALPHABET.includes(cleaned[i])) {
      return null;
    }
  }
  return cleaned;
}

export function buildClassCodeHint(normalizedCode: string): string {
  return `${normalizedCode.slice(0, 4)}••••`;
}
