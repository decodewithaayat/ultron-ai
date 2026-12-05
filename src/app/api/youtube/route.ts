import { NextResponse } from 'next/server';
import { getYouTubeDashboard } from '@/lib/tools/youtube';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const niche = searchParams.get('niche') ?? undefined;
    const data = await getYouTubeDashboard(niche);
    return NextResponse.json(data);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load YouTube stats' },
      { status: 500 }
    );
  }
}
