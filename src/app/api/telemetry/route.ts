import { NextResponse } from 'next/server';
import { getSystemTelemetry } from '@/lib/tools/telemetry';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const data = await getSystemTelemetry();
    return NextResponse.json(data);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to read telemetry' },
      { status: 500 }
    );
  }
}
