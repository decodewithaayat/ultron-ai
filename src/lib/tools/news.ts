import type { NewsCategory, NewsItem } from '../types';

function decodeXmlEntities(str: string): string {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/<[^>]+>/g, '')
    .trim();
}

function parseRssItems(
  xml: string,
  category: NewsCategory,
  defaultSource: string,
  limit = 4
): NewsItem[] {
  const items: NewsItem[] = [];
  const matches = xml.matchAll(/<item>([\s\S]*?)<\/item>/gi);
  for (const match of matches) {
    if (items.length >= limit) break;
    const block = match[1];
    const title = decodeXmlEntities(
      block.match(/<title>([\s\S]*?)<\/title>/i)?.[1] ?? ''
    );
    const link = decodeXmlEntities(
      block.match(/<link>([\s\S]*?)<\/link>/i)?.[1] ?? ''
    );
    const desc = decodeXmlEntities(
      block.match(/<description>([\s\S]*?)<\/description>/i)?.[1] ?? ''
    );
    const sourceTag = decodeXmlEntities(
      block.match(/<source[^>]*>([\s\S]*?)<\/source>/i)?.[1] ?? defaultSource
    );
    const pubDate = decodeXmlEntities(
      block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i)?.[1] ??
        new Date().toISOString()
    );
    if (!title || !link) continue;
    items.push({
      id: `${category.toLowerCase()}-${items.length}-${Buffer.from(title).toString('base64').slice(0, 8)}`,
      title,
      summary:
        desc && desc !== title
          ? desc.slice(0, 180)
          : `${category} headline via ${sourceTag || defaultSource}.`,
      category,
      source: sourceTag || defaultSource,
      url: link,
      publishedAt: new Date(pubDate).toISOString(),
    });
  }
  return items;
}

async function fetchGoogleNewsRss(
  query: string,
  category: NewsCategory,
  limit: number
): Promise<NewsItem[]> {
  try {
    const url = `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=en-US&gl=US&ceid=US:en`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'UltronAssistant/1.0' },
      next: { revalidate: 300 },
    });
    if (!res.ok) return [];
    const xml = await res.text();
    return parseRssItems(xml, category, 'Google News', limit);
  } catch {
    return [];
  }
}

async function fetchHackerNewsTop(limit = 3): Promise<NewsItem[]> {
  try {
    const idsRes = await fetch(
      'https://hacker-news.firebaseio.com/v0/topstories.json',
      { next: { revalidate: 300 } }
    );
    if (!idsRes.ok) return [];
    const ids = ((await idsRes.json()) as number[]).slice(0, limit + 3);
    const stories = await Promise.all(
      ids.map(async (id) => {
        const r = await fetch(
          `https://hacker-news.firebaseio.com/v0/item/${id}.json`,
          { next: { revalidate: 300 } }
        );
        return r.ok
          ? ((await r.json()) as {
              id: number;
              title?: string;
              url?: string;
              score?: number;
              time?: number;
            })
          : null;
      })
    );

    const results: NewsItem[] = [];
    for (const s of stories) {
      if (!s?.title || results.length >= limit) continue;
      const lower = s.title.toLowerCase();
      const category: NewsCategory =
        lower.includes('ai') ||
        lower.includes('llm') ||
        lower.includes('gemini') ||
        lower.includes('model')
          ? 'AI'
          : 'Technology';
      results.push({
        id: `hn-${s.id}`,
        title: s.title,
        summary: `Trending on Hacker News (${s.score ?? 0} points).`,
        category,
        source: 'Hacker News',
        url: s.url || `https://news.ycombinator.com/item?id=${s.id}`,
        publishedAt: s.time
          ? new Date(s.time * 1000).toISOString()
          : new Date().toISOString(),
      });
    }
    return results;
  } catch {
    return [];
  }
}

export async function getTop10News(
  categoryFilter?: NewsCategory | 'All'
): Promise<{ items: NewsItem[]; sourceMode: 'newsapi' | 'live-feeds' | 'fallback' }> {
  const newsApiKey = process.env.NEWS_API_KEY?.trim();

  if (newsApiKey) {
    try {
      const catMap: Record<string, string> = {
        Technology: 'technology',
        Finance: 'business',
        Global: 'general',
      };
      const apiCat =
        categoryFilter && categoryFilter !== 'All' && catMap[categoryFilter]
          ? `&category=${catMap[categoryFilter]}`
          : '&category=technology';
      const url = `https://newsapi.org/v2/top-headlines?language=en&pageSize=10${apiCat}&apiKey=${encodeURIComponent(newsApiKey)}`;
      const res = await fetch(url, { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as {
          articles?: Array<{
            title?: string;
            description?: string;
            url?: string;
            publishedAt?: string;
            source?: { name?: string };
          }>;
        };
        const items: NewsItem[] = (data.articles ?? [])
          .filter((a) => a.title && a.url)
          .slice(0, 10)
          .map((a, idx) => ({
            id: `newsapi-${idx}`,
            title: a.title!,
            summary: a.description || 'Top breaking headline.',
            category:
              categoryFilter && categoryFilter !== 'All'
                ? categoryFilter
                : 'Technology',
            source: a.source?.name || 'NewsAPI',
            url: a.url!,
            publishedAt: a.publishedAt || new Date().toISOString(),
          }));
        if (items.length > 0) {
          return { items, sourceMode: 'newsapi' };
        }
      }
    } catch {
      // Fall back to RSS + HN feeds
    }
  }

  const [aiNews, techNews, financeNews, globalNews, hnNews] = await Promise.all([
    fetchGoogleNewsRss('artificial intelligence OR Gemini OR OpenAI', 'AI', 3),
    fetchGoogleNewsRss('software technology semiconductors', 'Technology', 3),
    fetchGoogleNewsRss('stock market federal reserve finance', 'Finance', 3),
    fetchGoogleNewsRss('world economy geopolitics global', 'Global', 3),
    fetchHackerNewsTop(3),
  ]);

  const combined = [...aiNews, ...hnNews, ...techNews, ...financeNews, ...globalNews];
  const deduped: NewsItem[] = [];
  const seenTitles = new Set<string>();

  for (const item of combined) {
    const key = item.title.toLowerCase().slice(0, 48);
    if (seenTitles.has(key)) continue;
    seenTitles.add(key);
    if (categoryFilter && categoryFilter !== 'All' && item.category !== categoryFilter) {
      continue;
    }
    deduped.push(item);
    if (deduped.length >= 10) break;
  }

  if (deduped.length > 0) {
    return { items: deduped, sourceMode: 'live-feeds' };
  }

  const fallback: NewsItem[] = [
    {
      id: 'fb-1',
      title: 'Next-Generation Multimodal AI Agents Accelerate Autonomous Workflows',
      summary: 'Enterprises adopt tool-calling AI assistants across developer and creator pipelines.',
      category: 'AI',
      source: 'Ultron Briefing Cache',
      url: 'https://news.google.com',
      publishedAt: new Date().toISOString(),
    },
    {
      id: 'fb-2',
      title: 'Semiconductor & Cloud Infrastructure Demand Remains Elevated',
      summary: 'Chipmakers and hyperscalers expand inference capacity for edge and voice models.',
      category: 'Technology',
      source: 'Ultron Briefing Cache',
      url: 'https://news.google.com',
      publishedAt: new Date().toISOString(),
    },
    {
      id: 'fb-3',
      title: 'Global Equity Markets Watch Tech Earnings and Yield Curves',
      summary: 'Investors balance AI capital expenditure growth against macro rate expectations.',
      category: 'Finance',
      source: 'Ultron Briefing Cache',
      url: 'https://news.google.com',
      publishedAt: new Date().toISOString(),
    },
    {
      id: 'fb-4',
      title: 'International Tech Summits Focus on Autonomous Systems Governance',
      summary: 'Global policymakers align on safety standards for agentic software.',
      category: 'Global',
      source: 'Ultron Briefing Cache',
      url: 'https://news.google.com',
      publishedAt: new Date().toISOString(),
    },
  ];

  return { items: fallback, sourceMode: 'fallback' };
}
