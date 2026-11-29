import { ClassDomainError } from './errors';

export function assertSameOriginMutation(request: Request): void {
  const method = request.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return;
  }

  const origin = request.headers.get('origin');
  if (!origin) {
    throw new ClassDomainError('FORBIDDEN');
  }

  let originUrl: URL;
  try {
    originUrl = new URL(origin);
  } catch {
    throw new ClassDomainError('FORBIDDEN');
  }

  const forwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  const hostHeader = forwardedHost || request.headers.get('host')?.trim();
  if (hostHeader) {
    if (originUrl.host.toLowerCase() !== hostHeader.toLowerCase()) {
      throw new ClassDomainError('FORBIDDEN');
    }
    return;
  }

  try {
    const requestUrl = new URL(request.url);
    if (originUrl.origin !== requestUrl.origin) {
      throw new ClassDomainError('FORBIDDEN');
    }
  } catch {
    throw new ClassDomainError('FORBIDDEN');
  }
}
