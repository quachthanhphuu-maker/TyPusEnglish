'use client';

import * as React from 'react';
import katex from 'katex';

export interface MathTextProps {
  text: string;
  className?: string;
}

export interface MathBlockProps {
  expression: string;
  className?: string;
}

type Segment =
  | { kind: 'text'; value: string }
  | { kind: 'math'; expr: string; displayMode: boolean };

/**
 * Strips redundant outer LaTeX delimiters (`$$...$$`, `$...$`, `\[...\]`, `\(...\)`)
 * so standalone `latexExpression` fields NEVER suffer from `$$$...$$$` double-wrapping.
 */
export function normalizeBlockLatex(raw: string): string {
  let expr = (raw ?? '').trim();
  if (!expr) return '';

  // Repeatedly peel matching outer delimiters in case of nested `$` / `$$`
  let changed = true;
  while (changed && expr.length >= 2) {
    changed = false;
    if (expr.startsWith('$$') && expr.endsWith('$$') && expr.length > 4) {
      expr = expr.slice(2, -2).trim();
      changed = true;
    } else if (expr.startsWith('$') && expr.endsWith('$') && expr.length > 2) {
      expr = expr.slice(1, -1).trim();
      changed = true;
    } else if (expr.startsWith('\\[') && expr.endsWith('\\]') && expr.length > 4) {
      expr = expr.slice(2, -2).trim();
      changed = true;
    } else if (expr.startsWith('\\(') && expr.endsWith('\\)') && expr.length > 4) {
      expr = expr.slice(2, -2).trim();
      changed = true;
    }
  }

  return expr;
}

function tokenizeMathSegments(input: string): Segment[] {
  const segments: Segment[] = [];
  // Match $$...$$, \[...\], \(...\), or $...$ (inline math, non-empty, non-escaped)
  const pattern =
    /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|\$(?:\\.|[^$\n])+?\$)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(input)) !== null) {
    if (match.index > lastIndex) {
      segments.push({
        kind: 'text',
        value: input.slice(lastIndex, match.index),
      });
    }
    const token = match[0];
    if (token.startsWith('$$') && token.endsWith('$$')) {
      segments.push({
        kind: 'math',
        expr: normalizeBlockLatex(token),
        displayMode: true,
      });
    } else if (token.startsWith('\\[') && token.endsWith('\\]')) {
      segments.push({
        kind: 'math',
        expr: normalizeBlockLatex(token),
        displayMode: true,
      });
    } else if (token.startsWith('\\(') && token.endsWith('\\)')) {
      segments.push({
        kind: 'math',
        expr: normalizeBlockLatex(token),
        displayMode: false,
      });
    } else {
      segments.push({
        kind: 'math',
        expr: normalizeBlockLatex(token),
        displayMode: false,
      });
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < input.length) {
    segments.push({
      kind: 'text',
      value: input.slice(lastIndex),
    });
  }

  return segments;
}

function renderKatexSafe(expr: string, displayMode: boolean): string | null {
  const cleaned = expr.trim();
  if (!cleaned) return null;
  try {
    return katex.renderToString(cleaned, {
      displayMode,
      throwOnError: false,
      strict: false,
    });
  } catch {
    return null;
  }
}

export function MathText({ text, className }: MathTextProps) {
  const segments = React.useMemo(() => tokenizeMathSegments(text ?? ''), [text]);

  return (
    <span className={className}>
      {segments.map((seg, idx) => {
        if (seg.kind === 'text') {
          return <React.Fragment key={idx}>{seg.value}</React.Fragment>;
        }
        const html = renderKatexSafe(seg.expr, seg.displayMode);
        if (html === null) {
          return (
            <code key={idx} className="rounded bg-slate-100 px-1 text-xs">
              {seg.expr}
            </code>
          );
        }
        return seg.displayMode ? (
          <span
            key={idx}
            className="my-1.5 block overflow-x-auto"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        ) : (
          <span
            key={idx}
            className="inline-block align-baseline"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        );
      })}
    </span>
  );
}

/**
 * Dedicated display-mode math renderer for standalone `latexExpression` fields.
 * Safely strips any outer `$` / `$$` / `\[` / `\(` delimiters before invoking KaTeX.
 */
export function MathBlock({ expression, className }: MathBlockProps) {
  const html = React.useMemo(() => {
    const cleaned = normalizeBlockLatex(expression ?? '');
    return renderKatexSafe(cleaned, true);
  }, [expression]);

  if (!html) {
    const fallback = normalizeBlockLatex(expression ?? '');
    if (!fallback) return null;
    return (
      <code className="block rounded bg-slate-100 px-2 py-1 text-center text-xs text-slate-800">
        {fallback}
      </code>
    );
  }

  return (
    <div
      className={className ?? 'my-1.5 overflow-x-auto text-center'}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
