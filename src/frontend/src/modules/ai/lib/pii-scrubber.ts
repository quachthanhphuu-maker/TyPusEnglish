const EMAIL_REGEX = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const PHONE_REGEX = /(?:\+?\d[\d\s\-().]{7,}\d)/g;

function escapeRegExp(literal: string): string {
  return literal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export interface ScrubPiiResult {
  scrubbedText: string;
  piiScrubbedCount: number;
}

/**
 * Mandatory server-side PII scrubber before ANY AI prompt leaves the server or is persisted.
 * Removes email addresses, phone numbers, and known student names (`10-040`).
 */
export function scrubPiiText(
  rawText: string,
  studentNamesToMask: string[] = [],
): ScrubPiiResult {
  if (!rawText) {
    return { scrubbedText: '', piiScrubbedCount: 0 };
  }

  let count = 0;
  let result = rawText.replace(EMAIL_REGEX, () => {
    count += 1;
    return '[REDACTED_EMAIL]';
  });

  result = result.replace(PHONE_REGEX, () => {
    count += 1;
    return '[REDACTED_PHONE]';
  });

  const sortedNames = Array.from(
    new Set(
      studentNamesToMask
        .map((n) => n.trim())
        .filter((n) => n.length >= 2),
    ),
  ).sort((a, b) => b.length - a.length);

  for (const name of sortedNames) {
    const pattern = new RegExp(escapeRegExp(name), 'gi');
    result = result.replace(pattern, () => {
      count += 1;
      return '[STUDENT]';
    });
  }

  return {
    scrubbedText: result,
    piiScrubbedCount: count,
  };
}
