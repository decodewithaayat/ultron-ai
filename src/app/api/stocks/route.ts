import { NextResponse } from 'next/server';
import { getStockQuote } from '@/lib/tools/stocks';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const symbol = searchParams.get('symbol') || 'NVDA';
    const quote = await getStockQuote(symbol);
    return NextResponse.json(quote);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to fetch stock quote' },
      { status: 400 }
    );
  }
}
