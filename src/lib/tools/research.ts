export interface ResearchSource {
  title: string;
  url: string;
  snippet: string;
}

export interface DeepResearchResult {
  topic: string;
  sourceMode: 'tavily' | 'web-open';
  summary: string;
  sources: ResearchSource[];
  keyAngles: string[];
}

export async function runDeepResearch(
  topic: string,
  focus?: string
): Promise<DeepResearchResult> {
  const cleanTopic = topic.trim();
  if (!cleanTopic) {
    throw new Error('Research topic is required.');
  }

  const query = focus ? `${cleanTopic} ${focus}` : cleanTopic;
  const tavilyKey = process.env.TAVILY_API_KEY?.trim();

  if (tavilyKey) {
    try {
      const res = await fetch('https://api.tavily.com/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          api_key: tavilyKey,
          query,
          search_depth: 'advanced',
          include_answer: true,
          max_results: 5,
        }),
        cache: 'no-store',
      });
      if (res.ok) {
        const data = (await res.json()) as {
          answer?: string;
          results?: Array<{ title: string; url: string; content: string }>;
        };
        return {
          topic: cleanTopic,
          sourceMode: 'tavily',
          summary: data.answer || `Deep research findings for "${cleanTopic}".`,
          sources: (data.results ?? []).map((r) => ({
            title: r.title,
            url: r.url,
            snippet: r.content.slice(0, 320),
          })),
          keyAngles: [
            'Core definitions & current state',
            'Comparative trade-offs & benchmarks',
            'Actionable takeaways',
          ],
        };
      }
    } catch {
      // Fall back to open Wikipedia + DuckDuckGo Instant Answer
    }
  }

  const sources: ResearchSource[] = [];
  let summary = '';

  const [wikiRes, ddgRes] = await Promise.allSettled([
    fetch(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(cleanTopic.replace(/\s+/g, '_'))}`,
      { headers: { 'User-Agent': 'UltronAssistant/1.0' }, cache: 'no-store' }
    ),
    fetch(
      `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`,
      { cache: 'no-store' }
    ),
  ]);

  if (wikiRes.status === 'fulfilled' && wikiRes.value.ok) {
    const wiki = (await wikiRes.value.json()) as {
      title?: string;
      extract?: string;
      content_urls?: { desktop?: { page?: string } };
    };
    if (wiki.extract) {
      summary = wiki.extract;
      sources.push({
        title: wiki.title || cleanTopic,
        url:
          wiki.content_urls?.desktop?.page ||
          `https://en.wikipedia.org/wiki/${encodeURIComponent(cleanTopic)}`,
        snippet: wiki.extract.slice(0, 320),
      });
    }
  }

  if (ddgRes.status === 'fulfilled' && ddgRes.value.ok) {
    const ddg = (await ddgRes.value.json()) as {
      AbstractText?: string;
      AbstractURL?: string;
      Heading?: string;
      RelatedTopics?: Array<{ Text?: string; FirstURL?: string }>;
    };
    if (ddg.AbstractText) {
      if (!summary) summary = ddg.AbstractText;
      if (ddg.AbstractURL) {
        sources.push({
          title: ddg.Heading || cleanTopic,
          url: ddg.AbstractURL,
          snippet: ddg.AbstractText.slice(0, 320),
        });
      }
    }
    for (const rel of (ddg.RelatedTopics ?? []).slice(0, 4)) {
      if (rel.Text && rel.FirstURL) {
        sources.push({
          title: rel.Text.split(' - ')[0].slice(0, 80),
          url: rel.FirstURL,
          snippet: rel.Text.slice(0, 220),
        });
      }
    }
  }

  return {
    topic: cleanTopic,
    sourceMode: 'web-open',
    summary:
      summary ||
      `Synthesize structured deep research on "${query}" including definitions, comparisons, and practical conclusions.`,
    sources,
    keyAngles: [
      'Core concepts & factual baseline',
      'Strengths, limitations & comparisons',
      'Practical recommendations & next steps',
    ],
  };
}
