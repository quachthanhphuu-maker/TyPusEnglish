import { NextResponse } from 'next/server';
import { PRIVATE_NO_STORE_HEADERS } from '@/modules/ops/lib/http-response';
import { getSystemHealthProbe } from '@/modules/ops/services/ops-service';

export async function GET() {
  try {
    const data = await getSystemHealthProbe();
    return NextResponse.json(
      { success: true, data },
      {
        status: data.overallStatus === 'DOWN' ? 503 : 200,
        headers: PRIVATE_NO_STORE_HEADERS,
      },
    );
  } catch {
    return NextResponse.json(
      { success: false, errorCode: 'INTERNAL_ERROR' },
      { status: 503, headers: PRIVATE_NO_STORE_HEADERS },
    );
  }
}
