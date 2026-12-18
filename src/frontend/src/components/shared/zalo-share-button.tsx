'use client';

import * as React from 'react';
import { Check, MessageCircle } from 'lucide-react';

export interface ZaloShareButtonProps {
  message: string;
  zaloUrl?: string | null;
  label: string;
  copiedLabel?: string;
  compact?: boolean;
  className?: string;
}

export function resolveSafeZaloUrl(rawUrl?: string | null): string {
  const trimmed = rawUrl?.trim();
  if (
    trimmed &&
    (trimmed.startsWith('https://zalo.me/') ||
      trimmed.startsWith('https://chat.zalo.me/'))
  ) {
    return trimmed;
  }
  return 'https://zalo.me';
}

async function copyTextSafely(text: string): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch {
      // Fall back to execCommand below
    }
  }
  if (typeof document === 'undefined') return;
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.left = '-9999px';
  document.body.appendChild(textarea);
  textarea.select();
  try {
    document.execCommand('copy');
  } finally {
    document.body.removeChild(textarea);
  }
}

export function ZaloShareButton({
  message,
  zaloUrl,
  label,
  copiedLabel,
  compact = false,
  className = '',
}: ZaloShareButtonProps) {
  const [copied, setCopied] = React.useState(false);
  const timerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  const handleClick = async () => {
    await copyTextSafely(message);
    setCopied(true);
    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }
    timerRef.current = setTimeout(() => {
      setCopied(false);
    }, 2500);

    const targetUrl = resolveSafeZaloUrl(zaloUrl);
    if (typeof window !== 'undefined') {
      window.open(targetUrl, '_blank', 'noopener,noreferrer');
    }
  };

  const sizeClasses = compact
    ? 'h-7 px-2.5 text-[11px] gap-1 rounded-lg'
    : 'h-10 px-3.5 text-xs gap-1.5 rounded-xl';

  return (
    <button
      type="button"
      onClick={handleClick}
      className={`inline-flex items-center justify-center border border-[#0068FF]/40 bg-[#0068FF]/15 font-semibold text-sky-300 transition-colors hover:bg-[#0068FF]/25 hover:text-white ${sizeClasses} ${className}`}
    >
      {copied ? (
        <Check className={compact ? 'h-3 w-3 text-emerald-300' : 'h-3.5 w-3.5 text-emerald-300'} aria-hidden="true" />
      ) : (
        <MessageCircle className={compact ? 'h-3 w-3' : 'h-3.5 w-3.5'} aria-hidden="true" />
      )}
      <span>{copied && copiedLabel ? copiedLabel : label}</span>
    </button>
  );
}
