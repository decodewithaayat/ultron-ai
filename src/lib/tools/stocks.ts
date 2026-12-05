import type { StockQuote } from '../types';

const DISCLAIMER =
  'Informational only — not financial, investment, or trading advice.';

function buildShortAnalysis(params: {
  symbol: string;
  price: number;
  changePercent: number;
  high?: number;
  low?: number;
}): string {
  const { symbol, price, changePercent, high, low } = params;
  const direction =
    changePercent > 1.5
      ? 'strong upward intraday momentum'
      : changePercent > 0
        ? 'modest positive bias'
        : changePercent < -1.5
          ? 'notable downward pressure'
          : changePercent < 0
            ? 'mild pullback'
            : 'flat consolidation';

  let rangeNote = '';
  if (high !== undefined && low !== undefined && high > low) {
    const pos = ((price - low) / (high - low)) * 100;
    rangeNote = ` Trading near ${pos.toFixed(0)}% of today's ${low.toFixed(2)}–${high.toFixed(2)} range.`;
  }

  return `${symbol} is showing ${direction} (${changePercent >= 0 ? '+' : ''}${changePercent.toFixed(2)}%).${rangeNote}`;
}

export async function getStockQuote(rawSymbol: string): Promise<StockQuote> {
  const symbol = rawSymbol.trim().toUpperCase().replace(/[^A-Z0-9.\-^]/g, '');
  if (!symbol) {
    throw new Error('Stock symbol is required.');
  }

  const finnhubKey = process.env.STOCK_API_KEY?.trim();
  if (finnhubKey) {
    try {
      const res = await fetch(
        `https://finnhub.io/api/v1/quote?symbol=${encodeURIComponent(symbol)}&token=${encodeURIComponent(finnhubKey)}`,
        { cache: 'no-store' }
      );
      if (res.ok) {
        const q = (await res.json()) as {
          c?: number;
          d?: number;
          dp?: number;
          h?: number;
          l?: number;
          pc?: number;
        };
        if (q.c && q.c > 0) {
          const change = q.d ?? 0;
          const changePercent = q.dp ?? 0;
          return {
            symbol,
            name: symbol,
            price: q.c,
            change,
            changePercent,
            currency: 'USD',
            high: q.h,
            low: q.l,
            previousClose: q.pc,
            analysis: buildShortAnalysis({
              symbol,
              price: q.c,
              changePercent,
              high: q.h,
              low: q.l,
            }),
            disclaimer: DISCLAIMER,
            source: 'Finnhub',
            updatedAt: new Date().toISOString(),
          };
        }
      }
    } catch {
      // Fall through to Yahoo public quote endpoint
    }
  }

  const yahooUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&range=5d`;
  const yahooRes = await fetch(yahooUrl, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (compatible; UltronAssistant/1.0)',
      Accept: 'application/json',
    },
    cache: 'no-store',
  });

  if (!yahooRes.ok) {
    throw new Error(`Could not fetch quote for ${symbol} (${yahooRes.status})`);
  }

  const yahooJson = (await yahooRes.json()) as {
    chart?: {
      result?: Array<{
        meta: {
          symbol: string;
          shortName?: string;
          longName?: string;
          regularMarketPrice?: number;
          chartPreviousClose?: number;
          previousClose?: number;
          regularMarketDayHigh?: number;
          regularMarketDayLow?: number;
          regularMarketVolume?: number;
          currency?: string;
        };
      }>;
      error?: { description?: string };
    };
  };

  const meta = yahooJson.chart?.result?.[0]?.meta;
  if (!meta || meta.regularMarketPrice === undefined) {
    throw new Error(
      yahooJson.chart?.error?.description || `Ticker "${symbol}" not found.`
    );
  }

  const price = meta.regularMarketPrice;
  const prevClose = meta.previousClose ?? meta.chartPreviousClose ?? price;
  const change = price - prevClose;
  const changePercent = prevClose ? (change / prevClose) * 100 : 0;

  return {
    symbol: meta.symbol || symbol,
    name: meta.shortName || meta.longName || symbol,
    price,
    change,
    changePercent,
    currency: meta.currency || 'USD',
    high: meta.regularMarketDayHigh,
    low: meta.regularMarketDayLow,
    previousClose: prevClose,
    volume: meta.regularMarketVolume,
    analysis: buildShortAnalysis({
      symbol: meta.symbol || symbol,
      price,
      changePercent,
      high: meta.regularMarketDayHigh,
      low: meta.regularMarketDayLow,
    }),
    disclaimer: DISCLAIMER,
    source: 'Yahoo Finance',
    updatedAt: new Date().toISOString(),
  };
}
