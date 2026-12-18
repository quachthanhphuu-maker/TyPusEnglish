/**
 * Error & Secret Scrubber (Task 11-003)
 * Strips Bearer tokens, cookies, passwords, emails, connection strings,
 * AUTH/NEXTAUTH secrets, API keys, and phone numbers BEFORE persisting AppErrorLog.
 */

const MAX_LOG_MESSAGE_LENGTH = 1000;
const MAX_ERROR_CODE_LENGTH = 64;
const MAX_ROUTE_PATH_LENGTH = 240;

const SECRET_PATTERNS: Array<{ regex: RegExp; replacement: string }> = [
  // PostgreSQL / DB connection strings
  {
    regex: /\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis):\/\/[^\s"'`<>]+/gi,
    replacement: '[REDACTED_DB_URL]',
  },
  // Bearer tokens & Authorization headers
  {
    regex: /\bBearer\s+[A-Za-z0-9\-._~+/]+=*/gi,
    replacement: 'Bearer [REDACTED_TOKEN]',
  },
  // JWT tokens (header.payload.signature)
  {
    regex: /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g,
    replacement: '[REDACTED_JWT]',
  },
  // Cookie / Set-Cookie header values
  {
    regex:
      /\b(?:set-)?cookie\s*[:=]\s*[A-Za-z0-9._-]+=[^\s;|,\r\n]+(?:;\s*[A-Za-z0-9._-]+(?:=[^\s;|,\r\n]+)?)*(?=\s*(?:\||$|\r|\n))/gi,
    replacement: 'cookie=[REDACTED_COOKIE]',
  },
  // NextAuth session cookies
  {
    regex: /\b(?:__Secure-)?next-auth\.session-token=[^\s;,'"]+/gi,
    replacement: 'next-auth.session-token=[REDACTED_COOKIE]',
  },
  // Known API key prefixes (Gemini AIza..., OpenAI sk-..., AWS AKIA...)
  {
    regex: /\b(?:AIza[0-9A-Za-z_-]{20,}|sk-[0-9A-Za-z_-]{16,}|AKIA[0-9A-Z]{16})\b/g,
    replacement: '[REDACTED_API_KEY]',
  },
  // Named env / credential key-value assignments (DATABASE_URL, AUTH_SECRET, password, secret, token, apiKey)
  {
    regex:
      /\b(DATABASE_URL|DIRECT_URL|NEXTAUTH_SECRET|AUTH_SECRET|GEMINI_API_KEY|S3_SECRET_ACCESS_KEY|S3_ACCESS_KEY_ID|SMTP_PASS|GMAIL_REFRESH_TOKEN|password|passwd|pwd|secret|api[_-]?key|access[_-]?token|refresh[_-]?token)\s*[:=]\s*("[^"]*"|'[^']*'|[^\s,;}\]]+)/gi,
    replacement: '$1=[REDACTED]',
  },
  // Email addresses (PII)
  {
    regex: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
    replacement: '[REDACTED_EMAIL]',
  },
  // Phone numbers (VN & international formats)
  {
    regex: /(?:\+?84|0)(?:3|5|7|8|9)\d(?:[\s.-]?\d){7}\b/g,
    replacement: '[REDACTED_PHONE]',
  },
];

export function sanitizeErrorLogMessage(raw: string): string {
  if (typeof raw !== 'string' || !raw.trim()) {
    return 'Unknown application error';
  }

  let sanitized = raw
    .replace(/\r\n/g, '\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');

  for (const { regex, replacement } of SECRET_PATTERNS) {
    sanitized = sanitized.replace(regex, replacement);
  }

  sanitized = sanitized.trim();
  if (!sanitized) {
    return 'Unknown application error';
  }

  if (sanitized.length > MAX_LOG_MESSAGE_LENGTH) {
    return `${sanitized.slice(0, MAX_LOG_MESSAGE_LENGTH - 3)}...`;
  }

  return sanitized;
}

export function sanitizeErrorCode(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') {
    return 'UNHANDLED_ERROR';
  }
  const cleaned = raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_.-]/g, '_')
    .slice(0, MAX_ERROR_CODE_LENGTH);
  return cleaned || 'UNHANDLED_ERROR';
}

export function sanitizeRoutePath(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') {
    return null;
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }

  // Strip query string and hash fragments to avoid leaking tokens in query params
  const withoutQuery = trimmed.split(/[?#]/)[0] ?? '';
  const cleaned = withoutQuery
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .slice(0, MAX_ROUTE_PATH_LENGTH);

  return cleaned || null;
}
