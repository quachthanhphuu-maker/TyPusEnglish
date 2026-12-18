import type * as React from 'react';
import { notFound } from 'next/navigation';

/**
 * Production guard: `/preview/*` routes are strictly dev-only mock previews
 * and must never be accessible in production builds.
 */
export default function PreviewLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  if (process.env.NODE_ENV === 'production') {
    notFound();
  }

  return <>{children}</>;
}
