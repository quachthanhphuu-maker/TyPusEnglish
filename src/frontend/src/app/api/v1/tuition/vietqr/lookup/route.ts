import { TuitionDomainError } from '@/modules/tuition/lib/errors';
import {
  assertSameOriginMutation,
  parseJsonBodyOrEmpty,
  runTuitionApiRoute,
} from '@/modules/tuition/lib/http-response';
import { requireTutorActor } from '@/modules/tuition/services/actor-context';

const BANK_BIN_RE = /^[A-Za-z0-9]{2,20}$/;
const ACCOUNT_NUMBER_RE = /^[A-Za-z0-9]{4,34}$/;

interface VietQrLookupUpstreamResponse {
  code?: unknown;
  desc?: unknown;
  data?: {
    accountName?: unknown;
  } | null;
}

export async function POST(request: Request) {
  return runTuitionApiRoute(request, { mutation: true }, async () => {
    assertSameOriginMutation(request);
    await requireTutorActor();

    const body = await parseJsonBodyOrEmpty(request);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw new TuitionDomainError('VALIDATION_ERROR', {
        _root: 'INVALID_PAYLOAD',
      });
    }

    const record = body as Record<string, unknown>;
    const bankBin =
      typeof record.bankBin === 'string' ? record.bankBin.trim() : '';
    const accountNumber =
      typeof record.accountNumber === 'string'
        ? record.accountNumber.trim()
        : '';

    const fieldErrors: Partial<Record<string, string>> = {};
    if (!BANK_BIN_RE.test(bankBin)) {
      fieldErrors.bankBin = 'INVALID_BANK_BIN';
    }
    if (!ACCOUNT_NUMBER_RE.test(accountNumber)) {
      fieldErrors.accountNumber = 'INVALID_ACCOUNT_NUMBER';
    }
    if (Object.keys(fieldErrors).length > 0) {
      throw new TuitionDomainError('VALIDATION_ERROR', fieldErrors);
    }

    const clientId = process.env.VIETQR_CLIENT_ID?.trim();
    const apiKey = process.env.VIETQR_API_KEY?.trim();

    if (!clientId || !apiKey) {
      return {
        configured: false,
        accountName: null,
      };
    }

    try {
      const upstream = await fetch('https://api.vietqr.io/v2/lookup', {
        method: 'POST',
        headers: {
          'x-client-id': clientId,
          'x-api-key': apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          bin: bankBin,
          accountNumber,
        }),
        signal: AbortSignal.timeout(6000),
        cache: 'no-store',
      });

      if (!upstream.ok) {
        const errText = await upstream.text().catch(() => '');
        console.warn(
          `[VietQR Lookup] HTTP ${upstream.status} for bin=${bankBin}: ${errText.slice(0, 200)}`,
        );
        return {
          configured: true,
          accountName: null,
          reason: `UPSTREAM_HTTP_${upstream.status}`,
        };
      }

      const payload = (await upstream.json()) as VietQrLookupUpstreamResponse;
      const rawAccountName = payload?.data?.accountName;
      if (
        payload?.code === '00' &&
        (typeof rawAccountName === 'string' ||
          typeof rawAccountName === 'number')
      ) {
        const trimmedName = String(rawAccountName).trim();
        return {
          configured: true,
          accountName: trimmedName.length > 0 ? trimmedName : null,
        };
      }

      const upstreamDesc =
        typeof payload?.desc === 'string' ? payload.desc.slice(0, 160) : '';
      console.warn(
        `[VietQR Lookup] Non-00 response for bin=${bankBin}: code=${String(payload?.code ?? '')} desc=${upstreamDesc}`,
      );
      return {
        configured: true,
        accountName: null,
        reason: upstreamDesc || `CODE_${String(payload?.code ?? 'UNKNOWN')}`,
      };
    } catch (err) {
      console.warn(
        `[VietQR Lookup] Fetch error for bin=${bankBin}:`,
        err instanceof Error ? err.message : 'UNKNOWN_ERROR',
      );
      return {
        configured: true,
        accountName: null,
        reason: 'NETWORK_OR_TIMEOUT',
      };
    }
  });
}
