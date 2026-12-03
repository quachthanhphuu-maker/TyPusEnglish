const CONTROL_CHARS_RE = /[\u0000-\u001f\u007f]/g;

function detectBrowser(ua: string): string | null {
  if (/Edg\/|EdgiOS\/|EdgA\//i.test(ua)) return 'Edge';
  if (/OPR\/|Opera\//i.test(ua)) return 'Opera';
  if (/CocCoc|coc_coc_browser/i.test(ua)) return 'Coc Coc';
  if (/Firefox\/|FxiOS\//i.test(ua)) return 'Firefox';
  if (/CriOS\/|Chrome\//i.test(ua) && !/Chromium\//i.test(ua)) return 'Chrome';
  if (/Chromium\//i.test(ua)) return 'Chromium';
  if (/Safari\//i.test(ua) && /Version\//i.test(ua)) return 'Safari';
  return null;
}

function detectOs(ua: string): string | null {
  if (/iPhone|iPad|iPod/i.test(ua)) return 'iOS';
  if (/Android/i.test(ua)) return 'Android';
  if (/Windows NT|Windows/i.test(ua)) return 'Windows';
  if (/CrOS/i.test(ua)) return 'ChromeOS';
  if (/Mac OS X|Macintosh/i.test(ua)) return 'macOS';
  if (/Linux/i.test(ua)) return 'Linux';
  return null;
}

/**
 * Produces a short, sanitized browser/OS label (<= 40 chars) from a User-Agent header.
 * Never returns the raw User-Agent string, IP addresses, or token-like values.
 */
export function sanitizeUserAgentLabel(
  rawUserAgent: string | null | undefined,
): string | null {
  if (typeof rawUserAgent !== 'string') return null;
  const cleaned = rawUserAgent.replace(CONTROL_CHARS_RE, '').trim().slice(0, 512);
  if (!cleaned) return null;

  // If someone already passed one of our short known labels internally, preserve only if safe.
  if (/^(Edge|Opera|Coc Coc|Firefox|Chrome|Chromium|Safari|Web Browser)( on (iOS|Android|Windows|ChromeOS|macOS|Linux))?$/.test(cleaned)) {
    return cleaned;
  }

  const browser = detectBrowser(cleaned);
  const os = detectOs(cleaned);

  if (browser && os) return `${browser} on ${os}`;
  if (browser) return browser;
  if (os) return `Web Browser on ${os}`;
  return 'Web Browser';
}
