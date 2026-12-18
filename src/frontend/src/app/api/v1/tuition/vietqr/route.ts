import { NextResponse } from 'next/server';
import { requireTutorActor } from '@/modules/tuition/services/actor-context';

const SAFE_BANK_BIN_REGEX = /^[A-Za-z0-9]{2,20}$/;
const SAFE_ACCOUNT_NUMBER_REGEX = /^[A-Za-z0-9]{3,34}$/;

export async function GET(request: Request) {
  try {
    await requireTutorActor();
  } catch {
    return NextResponse.json(
      { success: false, errorCode: 'FORBIDDEN' },
      { status: 403 },
    );
  }

  const { searchParams } = new URL(request.url);
  const bankBin = (searchParams.get('bankBin') ?? '').trim();
  const accountNumber = (searchParams.get('accountNumber') ?? '').trim();
  const rawAmount = Number(searchParams.get('amount') ?? '0');
  const addInfo = (searchParams.get('addInfo') ?? '').trim().slice(0, 120);
  const accountName = (searchParams.get('accountName') ?? '').trim().slice(0, 100);

  if (
    !SAFE_BANK_BIN_REGEX.test(bankBin) ||
    !SAFE_ACCOUNT_NUMBER_REGEX.test(accountNumber)
  ) {
    return NextResponse.json(
      { success: false, errorCode: 'VALIDATION_ERROR' },
      { status: 400 },
    );
  }

  const cleanAmount =
    Number.isFinite(rawAmount) && rawAmount > 0 ? Math.round(rawAmount) : 0;

  const upstreamUrl = new URL(
    `https://img.vietqr.io/image/${encodeURIComponent(bankBin)}-${encodeURIComponent(accountNumber)}-compact2.png`,
  );
  upstreamUrl.searchParams.set('amount', String(cleanAmount));
  if (addInfo) upstreamUrl.searchParams.set('addInfo', addInfo);
  if (accountName) upstreamUrl.searchParams.set('accountName', accountName);

  try {
    const upstream = await fetch(upstreamUrl.toString(), {
      cache: 'no-store',
    });

    if (!upstream.ok) {
      return NextResponse.json(
        { success: false, errorCode: 'UPSTREAM_UNAVAILABLE' },
        { status: 502 },
      );
    }

    const arrayBuffer = await upstream.arrayBuffer();
    const contentType = upstream.headers.get('content-type') || 'image/png';

    return new NextResponse(arrayBuffer, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'private, max-age=60',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return NextResponse.json(
      { success: false, errorCode: 'UPSTREAM_UNAVAILABLE' },
      { status: 502 },
    );
  }
}
