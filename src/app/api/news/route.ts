import { NextResponse } from 'next/server';
import { getTop10News } from '@/lib/tools/news';
import type { NewsCategory } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const cat = (searchParams.get('category') || 'All') as NewsCategory | 'All';
    const data = await getTop10News(cat);
    return NextResponse.json(data);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to fetch news' },
      { status: 500 }
    );
  }
}
