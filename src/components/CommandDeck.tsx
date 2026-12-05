'use client';

import React, { useEffect, useState } from 'react';
import {
  Activity,
  BatteryCharging,
  BookOpen,
  Brain,
  Calendar,
  Cpu,
  ExternalLink,
  FolderSearch,
  HardDrive,
  Newspaper,
  Play,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  TrendingUp,
  Youtube,
  Zap,
} from 'lucide-react';
import type {
  CalendarEvent,
  JunkScanReport,
  MemoryCategory,
  MemoryFact,
  NewsCategory,
  NewsItem,
  StockQuote,
  SystemTelemetry,
  WorkflowPlan,
  YouTubeDashboardData,
} from '@/lib/types';

export type DeckTab = 'briefing' | 'youtube' | 'study' | 'memory' | 'automation';

interface CommandDeckProps {
  activeTab: DeckTab;
  onTabChange: (tab: DeckTab) => void;
  onDispatchPrompt: (prompt: string) => void;
  refreshSignal: number;
  latestWorkflow: WorkflowPlan | null;
}

interface ClientBatteryInfo {
  supported: boolean;
  level?: number;
  charging?: boolean;
}

export function CommandDeck({
  activeTab,
  onTabChange,
  onDispatchPrompt,
  refreshSignal,
  latestWorkflow,
}: CommandDeckProps) {
  // Briefing & Telemetry
  const [now, setNow] = useState<Date>(() => new Date());
  const [battery, setBattery] = useState<ClientBatteryInfo>({ supported: false });
  const [telemetry, setTelemetry] = useState<SystemTelemetry | null>(null);
  const [news, setNews] = useState<NewsItem[]>([]);
  const [newsCategory, setNewsCategory] = useState<NewsCategory | 'All'>('All');
  const [newsSourceMode, setNewsSourceMode] = useState<string>('');
  const [loadingNews, setLoadingNews] = useState(false);

  // YouTube
  const [yt, setYt] = useState<YouTubeDashboardData | null>(null);
  const [ytNiche, setYtNiche] = useState('');
  const [loadingYt, setLoadingYt] = useState(false);

  // Study & Research
  const [studyText, setStudyText] = useState('');
  const [researchTopic, setResearchTopic] = useState('');

  // Memory, Calendar & Stocks
  const [memories, setMemories] = useState<MemoryFact[]>([]);
  const [memoryBackend, setMemoryBackend] = useState('');
  const [memKey, setMemKey] = useState('');
  const [memFact, setMemFact] = useState('');
  const [memCategory, setMemCategory] = useState<MemoryCategory>('preference');

  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [calDemo, setCalDemo] = useState(true);
  const [eventTitle, setEventTitle] = useState('');
  const [eventStart, setEventStart] = useState('');

  const [ticker, setTicker] = useState('NVDA');
  const [stock, setStock] = useState<StockQuote | null>(null);
  const [stockError, setStockError] = useState('');

  // Automation
  const [junkReport, setJunkReport] = useState<JunkScanReport | null>(null);
  const [fileQuery, setFileQuery] = useState('');
  const [fileResults, setFileResults] = useState<
    Array<{ name: string; path: string; size: number }>
  >([]);
  const [autoNote, setAutoNote] = useState('');
  const [workflowCmd, setWorkflowCmd] = useState(
    'Open YouTube, search for MrBeast, and like the latest video'
  );
  const [localWorkflow, setLocalWorkflow] = useState<WorkflowPlan | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const nav = navigator as unknown as {
      getBattery?: () => Promise<{
        level: number;
        charging: boolean;
        addEventListener?: (t: string, cb: () => void) => void;
      }>;
    };
    if (!nav.getBattery) return;
    nav
      .getBattery()
      .then((bat) => {
        const update = () =>
          setBattery({
            supported: true,
            level: Math.round(bat.level * 100),
            charging: bat.charging,
          });
        update();
        bat.addEventListener?.('levelchange', update);
        bat.addEventListener?.('chargingchange', update);
      })
      .catch(() => {});
  }, []);

  const fetchTelemetry = async () => {
    try {
      const res = await fetch('/api/telemetry');
      if (res.ok) setTelemetry((await res.json()) as SystemTelemetry);
    } catch {
      // ignore
    }
  };

  const fetchNews = async (cat: NewsCategory | 'All' = newsCategory) => {
    setLoadingNews(true);
    try {
      const res = await fetch(`/api/news?category=${encodeURIComponent(cat)}`);
      if (res.ok) {
        const data = (await res.json()) as {
          items: NewsItem[];
          sourceMode: string;
        };
        setNews(data.items);
        setNewsSourceMode(data.sourceMode);
      }
    } finally {
      setLoadingNews(false);
    }
  };

  const fetchYouTube = async (niche?: string) => {
    setLoadingYt(true);
    try {
      const url = niche
        ? `/api/youtube?niche=${encodeURIComponent(niche)}`
        : '/api/youtube';
      const res = await fetch(url);
      if (res.ok) setYt((await res.json()) as YouTubeDashboardData);
    } finally {
      setLoadingYt(false);
    }
  };

  const fetchMemories = async () => {
    try {
      const res = await fetch('/api/memory');
      if (res.ok) {
        const data = (await res.json()) as {
          facts: MemoryFact[];
          backend: string;
        };
        setMemories(data.facts);
        setMemoryBackend(data.backend);
      }
    } catch {
      // ignore
    }
  };

  const fetchCalendar = async () => {
    try {
      const res = await fetch('/api/calendar');
      if (res.ok) {
        const data = (await res.json()) as {
          events: CalendarEvent[];
          demoMode: boolean;
        };
        setEvents(data.events);
        setCalDemo(data.demoMode);
      }
    } catch {
      // ignore
    }
  };

  const fetchStock = async (sym = ticker) => {
    setStockError('');
    try {
      const res = await fetch(
        `/api/stocks?symbol=${encodeURIComponent(sym.trim() || 'NVDA')}`
      );
      const data = await res.json();
      if (!res.ok) setStockError(data.error || 'Quote unavailable');
      else setStock(data as StockQuote);
    } catch {
      setStockError('Network error fetching stock quote');
    }
  };

  useEffect(() => {
    void fetchTelemetry();
    void fetchNews('All');
    void fetchYouTube();
    void fetchMemories();
    void fetchCalendar();
    void fetchStock('NVDA');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshSignal]);

  const activeWorkflow = localWorkflow ?? latestWorkflow;

  const tabs: Array<{ id: DeckTab; label: string; icon: React.ReactNode }> = [
    { id: 'briefing', label: 'Briefing', icon: <Newspaper className="w-3.5 h-3.5" /> },
    { id: 'youtube', label: 'YouTube', icon: <Youtube className="w-3.5 h-3.5" /> },
    { id: 'study', label: 'Study', icon: <BookOpen className="w-3.5 h-3.5" /> },
    { id: 'memory', label: 'Memory', icon: <Brain className="w-3.5 h-3.5" /> },
    { id: 'automation', label: 'System', icon: <Zap className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="hud-panel rounded-2xl flex flex-col h-full min-h-[540px] max-h-[calc(100vh-8.5rem)] overflow-hidden">
      {/* Tab Bar */}
      <div className="p-2 border-b border-red-900/40 bg-black/40 grid grid-cols-5 gap-1">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => onTabChange(t.id)}
            className={`flex items-center justify-center gap-1 py-2 px-1.5 rounded-xl text-[11px] font-mono transition border ${
              activeTab === t.id
                ? 'bg-red-600/25 border-red-500 text-red-100 shadow-[0_0_12px_rgba(220,38,38,0.3)]'
                : 'bg-transparent border-transparent text-zinc-400 hover:text-red-200 hover:bg-red-950/30'
            }`}
          >
            {t.icon}
            <span className="hidden sm:inline">{t.label}</span>
          </button>
        ))}
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* 1. BRIEFING & TELEMETRY */}
        {activeTab === 'briefing' && (
          <>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="p-3 rounded-xl bg-black/50 border border-red-900/40">
                <div className="text-[10px] font-mono text-red-400/90 flex items-center justify-between">
                  <span>LOCAL CHRONO</span>
                  <Activity className="w-3 h-3" />
                </div>
                <div suppressHydrationWarning className="font-display text-lg text-red-100 mt-1">
                  {now.toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  })}
                </div>
                <div className="text-[11px] font-mono text-zinc-400">
                  {now.toLocaleDateString([], {
                    weekday: 'short',
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  })}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-black/50 border border-red-900/40">
                <div className="text-[10px] font-mono text-red-400/90 flex items-center justify-between">
                  <span>POWER & DEVICE</span>
                  <BatteryCharging className="w-3 h-3" />
                </div>
                <div className="font-display text-lg text-red-100 mt-1">
                  {battery.supported ? `${battery.level}%` : 'AC / N/A'}
                </div>
                <div className="text-[11px] font-mono text-zinc-400">
                  {battery.supported
                    ? battery.charging
                      ? 'Charging Active'
                      : 'On Battery'
                    : 'Battery API restricted'}
                </div>
              </div>
            </div>

            {telemetry && (
              <div className="p-3 rounded-xl bg-black/45 border border-red-900/35 space-y-2">
                <div className="flex items-center justify-between text-[11px] font-mono text-red-300">
                  <span className="flex items-center gap-1.5">
                    <Cpu className="w-3.5 h-3.5" />
                    SYSTEM TELEMETRY ({telemetry.environment.toUpperCase()})
                  </span>
                  <button
                    type="button"
                    onClick={() => void fetchTelemetry()}
                    className="text-zinc-400 hover:text-red-300"
                    title="Refresh telemetry"
                  >
                    <RefreshCw className="w-3 h-3" />
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-2 text-[11px] font-mono">
                  <div className="p-2 rounded-lg bg-red-950/20 border border-red-950">
                    <div className="text-zinc-500">CPU LOAD</div>
                    <div className="text-red-200 font-semibold">
                      {telemetry.cpuLoadPercent}% ({telemetry.cpuCores}c)
                    </div>
                  </div>
                  <div className="p-2 rounded-lg bg-red-950/20 border border-red-950">
                    <div className="text-zinc-500">MEMORY</div>
                    <div className="text-red-200 font-semibold">
                      {telemetry.memoryUsedPercent}% ({telemetry.freeMemoryGb}GB free)
                    </div>
                  </div>
                  <div className="p-2 rounded-lg bg-red-950/20 border border-red-950">
                    <div className="text-zinc-500">DISK</div>
                    <div className="text-red-200 font-semibold">
                      {telemetry.diskFreeGb !== undefined
                        ? `${telemetry.diskFreeGb}GB free`
                        : 'Sandbox'}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Top 10 News Dashboard */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="text-xs font-mono text-red-300 flex items-center gap-1.5">
                  <Newspaper className="w-3.5 h-3.5" />
                  TOP 10 TRENDING BRIEFING
                  {newsSourceMode && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-red-950/70 border border-red-800/50 text-red-300">
                      {newsSourceMode}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => void fetchNews(newsCategory)}
                  className="text-xs font-mono text-zinc-400 hover:text-red-300 flex items-center gap-1"
                >
                  <RefreshCw
                    className={`w-3 h-3 ${loadingNews ? 'animate-spin' : ''}`}
                  />
                  Refresh
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(['All', 'AI', 'Technology', 'Finance', 'Global'] as const).map(
                  (cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        setNewsCategory(cat);
                        void fetchNews(cat);
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-mono border transition ${
                        newsCategory === cat
                          ? 'bg-red-600/30 border-red-500 text-red-100'
                          : 'bg-black/40 border-red-950 text-zinc-400 hover:text-red-200'
                      }`}
                    >
                      {cat}
                    </button>
                  )
                )}
              </div>

              <div className="space-y-2">
                {news.map((item, idx) => (
                  <a
                    key={item.id}
                    href={item.url}
                    target="_blank"
                    rel="noreferrer"
                    className="block p-3 rounded-xl bg-black/45 border border-red-950/80 hover:border-red-500/60 transition group"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-medium text-zinc-100 group-hover:text-red-200 leading-snug">
                        <span className="text-red-400 font-mono mr-1.5">
                          #{idx + 1}
                        </span>
                        {item.title}
                      </span>
                      <ExternalLink className="w-3.5 h-3.5 text-zinc-500 group-hover:text-red-400 shrink-0 mt-0.5" />
                    </div>
                    <p className="text-[11px] text-zinc-400 mt-1 line-clamp-2">
                      {item.summary}
                    </p>
                    <div className="mt-1.5 flex items-center justify-between text-[10px] font-mono text-zinc-500">
                      <span className="text-red-400/80">{item.category}</span>
                      <span>{item.source}</span>
                    </div>
                  </a>
                ))}
              </div>
            </div>
          </>
        )}

        {/* 2. YOUTUBE STUDIO */}
        {activeTab === 'youtube' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs font-mono text-red-300 flex items-center gap-1.5">
                  <Youtube className="w-4 h-4 text-red-500" />
                  {yt?.channelTitle || 'YOUTUBE GROWTH STUDIO'}
                </div>
                <span className="text-[10px] font-mono text-zinc-400">
                  {yt?.demoMode
                    ? 'Demo telemetry (set YOUTUBE_API_KEY & YOUTUBE_CHANNEL_ID for live channel)'
                    : `Live channel ${yt?.channelHandle || ''}`}
                </span>
              </div>
              <button
                type="button"
                onClick={() => void fetchYouTube(ytNiche)}
                className="p-1.5 rounded-lg bg-red-950/40 border border-red-900/50 text-red-300 hover:bg-red-900/40"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${loadingYt ? 'animate-spin' : ''}`}
                />
              </button>
            </div>

            {yt && (
              <>
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="p-3 rounded-xl bg-black/50 border border-red-900/40">
                    <div className="text-[10px] font-mono text-zinc-400">
                      SUBSCRIBERS
                    </div>
                    <div className="font-display text-lg text-red-100">
                      {yt.subscribers.toLocaleString()}
                    </div>
                    <div className="mt-1.5 h-1.5 rounded-full bg-red-950 overflow-hidden">
                      <div
                        className="h-full bg-red-500"
                        style={{
                          width: `${Math.min(100, (yt.subscribers / yt.monetizationTargetSubs) * 100)}%`,
                        }}
                      />
                    </div>
                    <div className="text-[10px] font-mono text-zinc-500 mt-1">
                      Goal: {yt.monetizationTargetSubs.toLocaleString()} (YPP)
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-black/50 border border-red-900/40">
                    <div className="text-[10px] font-mono text-zinc-400">
                      EST. WATCH HOURS
                    </div>
                    <div className="font-display text-lg text-red-100">
                      {yt.estimatedWatchHours.toLocaleString()}h
                    </div>
                    <div className="mt-1.5 h-1.5 rounded-full bg-red-950 overflow-hidden">
                      <div
                        className="h-full bg-red-500"
                        style={{
                          width: `${Math.min(100, (yt.estimatedWatchHours / yt.monetizationTargetHours) * 100)}%`,
                        }}
                      />
                    </div>
                    <div className="text-[10px] font-mono text-zinc-500 mt-1">
                      Views: {yt.totalViews.toLocaleString()} · {yt.videoCount} videos
                    </div>
                  </div>
                </div>

                {/* Growth Idea Generator */}
                <div className="p-3 rounded-xl bg-black/45 border border-red-900/40 space-y-2">
                  <div className="text-[11px] font-mono text-red-300">
                    VIRAL UPLOAD IDEAS & SEO STRATEGY
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={ytNiche}
                      onChange={(e) => setYtNiche(e.target.value)}
                      placeholder="Target topic/niche (e.g. AI Agents)..."
                      className="flex-1 bg-zinc-950 border border-red-900/50 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100"
                    />
                    <button
                      type="button"
                      onClick={() => void fetchYouTube(ytNiche)}
                      className="px-3 py-1.5 rounded-lg bg-red-600/30 border border-red-500/60 text-xs font-mono text-red-100 hover:bg-red-600/50"
                    >
                      Generate
                    </button>
                  </div>
                  <div className="space-y-2 mt-2">
                    {yt.uploadIdeas.map((idea, i) => (
                      <div
                        key={i}
                        className="p-2.5 rounded-lg bg-red-950/20 border border-red-900/40"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-red-100">
                            {idea.title}
                          </span>
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-red-600/30 text-red-200 shrink-0">
                            {idea.estimatedViralScore}% · {idea.format}
                          </span>
                        </div>
                        <p className="text-[11px] text-zinc-400 mt-1">
                          Hook: {idea.hook}
                        </p>
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {idea.tags.map((tag) => (
                            <span
                              key={tag}
                              className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-black/50 text-red-300/80"
                            >
                              #{tag}
                            </span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Recent Comments */}
                <div className="space-y-2">
                  <div className="text-[11px] font-mono text-red-300">
                    LATEST COMMENTS
                  </div>
                  {yt.recentComments.map((c) => (
                    <div
                      key={c.id}
                      className="p-2.5 rounded-xl bg-black/45 border border-red-950 text-xs"
                    >
                      <div className="flex items-center justify-between text-[11px] font-mono text-red-300">
                        <span>{c.author}</span>
                        <span className="text-zinc-500">{c.likeCount} likes</span>
                      </div>
                      <p className="text-zinc-300 mt-1">{c.text}</p>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {/* 3. STUDY & RESEARCH */}
        {activeTab === 'study' && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-xl bg-black/50 border border-red-900/40 space-y-2.5">
              <div className="text-xs font-mono text-red-300 flex items-center gap-1.5">
                <BookOpen className="w-4 h-4" />
                CLASS NOTES SUMMARIZER
              </div>
              <p className="text-[11px] text-zinc-400">
                Paste raw lecture notes below (or attach PDFs/files directly in
                the chat console) for structured takeaways and exam revision
                flashcards.
              </p>
              <textarea
                rows={5}
                value={studyText}
                onChange={(e) => setStudyText(e.target.value)}
                placeholder="Paste raw class notes, definitions, or transcript here..."
                className="w-full bg-zinc-950 border border-red-900/50 rounded-xl p-2.5 text-xs text-zinc-100 focus:outline-none focus:border-red-500"
              />
              <button
                type="button"
                disabled={!studyText.trim()}
                onClick={() => {
                  onDispatchPrompt(
                    `Summarize these class notes into structured headings, key takeaways, exam revision points, and 3 flashcard Q&As:\n\n${studyText}`
                  );
                }}
                className="w-full py-2 rounded-xl bg-red-600/30 border border-red-500/60 text-xs font-mono text-red-100 hover:bg-red-600/45 disabled:opacity-40 flex items-center justify-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Summarize & Generate Exam Points
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-black/50 border border-red-900/40 space-y-2.5">
              <div className="text-xs font-mono text-red-300 flex items-center gap-1.5">
                <Search className="w-4 h-4" />
                DEEP RESEARCH ASSISTANT
              </div>
              <input
                type="text"
                value={researchTopic}
                onChange={(e) => setResearchTopic(e.target.value)}
                placeholder="Topic to research (e.g. RAG vs Fine-Tuning 2026)..."
                className="w-full bg-zinc-950 border border-red-900/50 rounded-xl px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:border-red-500"
              />
              <button
                type="button"
                disabled={!researchTopic.trim()}
                onClick={() => {
                  onDispatchPrompt(
                    `Run deep research on "${researchTopic}" and present structured facts, comparisons, citations, and actionable insights.`
                  );
                }}
                className="w-full py-2 rounded-xl bg-red-950/50 border border-red-700/60 text-xs font-mono text-red-200 hover:bg-red-900/50 disabled:opacity-40"
              >
                Launch Deep Research
              </button>
            </div>
          </div>
        )}

        {/* 4. MEMORY, CALENDAR & STOCKS */}
        {activeTab === 'memory' && (
          <div className="space-y-4">
            {/* Long-term Memory Vault */}
            <div className="p-3 rounded-xl bg-black/50 border border-red-900/40 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono text-red-300 flex items-center gap-1.5">
                  <Brain className="w-4 h-4" />
                  LONG-TERM MEMORY VAULT
                </span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-red-950 text-red-300">
                  {memoryBackend || 'json'}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                <input
                  type="text"
                  value={memKey}
                  onChange={(e) => setMemKey(e.target.value)}
                  placeholder="Key (e.g. goal)"
                  className="bg-zinc-950 border border-red-900/50 rounded-lg px-2 py-1.5 text-xs text-zinc-100"
                />
                <select
                  value={memCategory}
                  onChange={(e) =>
                    setMemCategory(e.target.value as MemoryCategory)
                  }
                  className="bg-zinc-950 border border-red-900/50 rounded-lg px-2 py-1.5 text-xs text-zinc-200"
                >
                  <option value="preference">preference</option>
                  <option value="identity">identity</option>
                  <option value="project">project</option>
                  <option value="youtube">youtube</option>
                  <option value="academic">academic</option>
                  <option value="general">general</option>
                </select>
                <button
                  type="button"
                  onClick={async () => {
                    if (!memKey.trim() || !memFact.trim()) return;
                    await fetch('/api/memory', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        key: memKey,
                        fact: memFact,
                        category: memCategory,
                      }),
                    });
                    setMemKey('');
                    setMemFact('');
                    void fetchMemories();
                  }}
                  className="rounded-lg bg-red-600/35 border border-red-500/60 text-xs font-mono text-red-100 flex items-center justify-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Save
                </button>
              </div>
              <input
                type="text"
                value={memFact}
                onChange={(e) => setMemFact(e.target.value)}
                placeholder="Fact about you recalled in every chat..."
                className="w-full bg-zinc-950 border border-red-900/50 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100"
              />

              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {memories.length === 0 ? (
                  <p className="text-[11px] text-zinc-500 font-mono">
                    No stored memories yet. Chat with Ultron or add one above.
                  </p>
                ) : (
                  memories.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-start justify-between gap-2 p-2 rounded-lg bg-red-950/20 border border-red-950 text-xs"
                    >
                      <div>
                        <span className="font-mono text-[10px] text-red-400 mr-1.5">
                          [{m.category}] {m.key}:
                        </span>
                        <span className="text-zinc-200">{m.fact}</span>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await fetch(
                            `/api/memory?id=${encodeURIComponent(m.id)}`,
                            { method: 'DELETE' }
                          );
                          void fetchMemories();
                        }}
                        className="text-zinc-500 hover:text-red-400 shrink-0"
                        title="Forget fact"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Calendar */}
            <div className="p-3 rounded-xl bg-black/50 border border-red-900/40 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono text-red-300 flex items-center gap-1.5">
                  <Calendar className="w-4 h-4" />
                  GOOGLE CALENDAR
                </span>
                <span className="text-[10px] font-mono text-zinc-400">
                  {calDemo ? 'Local fallback' : 'Live Google Sync'}
                </span>
              </div>

              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={eventTitle}
                  onChange={(e) => setEventTitle(e.target.value)}
                  placeholder="Meeting title..."
                  className="flex-1 bg-zinc-950 border border-red-900/50 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100"
                />
                <input
                  type="datetime-local"
                  value={eventStart}
                  onChange={(e) => setEventStart(e.target.value)}
                  className="bg-zinc-950 border border-red-900/50 rounded-lg px-2 py-1.5 text-xs text-zinc-200"
                />
                <button
                  type="button"
                  onClick={async () => {
                    if (!eventTitle.trim() || !eventStart) return;
                    await fetch('/api/calendar', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        title: eventTitle,
                        startIso: new Date(eventStart).toISOString(),
                      }),
                    });
                    setEventTitle('');
                    void fetchCalendar();
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-red-600/35 border border-red-500/60 text-xs font-mono text-red-100"
                >
                  Add
                </button>
              </div>

              <div className="space-y-1.5 max-h-36 overflow-y-auto">
                {events.map((ev) => (
                  <div
                    key={ev.id}
                    className="p-2 rounded-lg bg-red-950/20 border border-red-950 text-xs"
                  >
                    <div className="font-medium text-red-100">{ev.title}</div>
                    <div className="text-[10px] font-mono text-zinc-400">
                      {new Date(ev.start).toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Stock Watch */}
            <div className="p-3 rounded-xl bg-black/50 border border-red-900/40 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono text-red-300 flex items-center gap-1.5">
                  <TrendingUp className="w-4 h-4" />
                  STOCK QUOTE (INFO ONLY)
                </span>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={ticker}
                    onChange={(e) => setTicker(e.target.value.toUpperCase())}
                    className="w-20 bg-zinc-950 border border-red-900/50 rounded-lg px-2 py-1 text-xs font-mono text-zinc-100"
                  />
                  <button
                    type="button"
                    onClick={() => void fetchStock(ticker)}
                    className="px-2.5 py-1 rounded-lg bg-red-600/30 border border-red-500/50 text-xs font-mono text-red-100"
                  >
                    Quote
                  </button>
                </div>
              </div>
              {stockError && (
                <p className="text-xs text-red-400 font-mono">{stockError}</p>
              )}
              {stock && (
                <div className="p-2.5 rounded-lg bg-red-950/20 border border-red-950 space-y-1">
                  <div className="flex items-baseline justify-between">
                    <span className="font-display text-sm text-red-100">
                      {stock.symbol} · {stock.name}
                    </span>
                    <span className="font-mono text-sm text-white">
                      {stock.currency} {stock.price.toFixed(2)}{' '}
                      <span
                        className={
                          stock.change >= 0 ? 'text-emerald-400' : 'text-red-400'
                        }
                      >
                        ({stock.change >= 0 ? '+' : ''}
                        {stock.changePercent.toFixed(2)}%)
                      </span>
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-300">{stock.analysis}</p>
                  <p className="text-[10px] font-mono text-zinc-500">
                    {stock.disclaimer}
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* 5. SYSTEM AUTOMATION & AUTONOMOUS WORKFLOWS */}
        {activeTab === 'automation' && (
          <div className="space-y-4">
            {/* Storage & Junk Cleaner */}
            <div className="p-3 rounded-xl bg-black/50 border border-red-900/40 space-y-2.5">
              <div className="text-xs font-mono text-red-300 flex items-center gap-1.5">
                <HardDrive className="w-4 h-4" />
                STORAGE & JUNK CLEANER
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const res = await fetch('/api/system', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ action: 'scan_junk' }),
                    });
                    setJunkReport((await res.json()) as JunkScanReport);
                  }}
                  className="flex-1 py-1.5 rounded-lg bg-red-950/50 border border-red-800/60 text-xs font-mono text-red-200 hover:bg-red-900/40"
                >
                  Scan Temp & Cache
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await fetch('/api/system', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ action: 'clean_junk' }),
                    });
                    setJunkReport((await res.json()) as JunkScanReport);
                  }}
                  className="flex-1 py-1.5 rounded-lg bg-red-600/35 border border-red-500/70 text-xs font-mono text-red-100 hover:bg-red-600/50"
                >
                  Clean Stale Junk
                </button>
              </div>
              {junkReport && (
                <div className="p-2.5 rounded-lg bg-red-950/20 border border-red-950 text-[11px] font-mono text-zinc-300 space-y-1">
                  <div>{junkReport.message}</div>
                  {junkReport.targetDirs.map((d) => (
                    <div key={d.path} className="text-zinc-500 truncate">
                      {d.path}: {d.filesCount} files (
                      {(d.bytes / (1024 * 1024)).toFixed(2)} MB)
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* File & Application Control */}
            <div className="p-3 rounded-xl bg-black/50 border border-red-900/40 space-y-2.5">
              <div className="text-xs font-mono text-red-300 flex items-center gap-1.5">
                <FolderSearch className="w-4 h-4" />
                FILE & APPLICATION CONTROL
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={fileQuery}
                  onChange={(e) => setFileQuery(e.target.value)}
                  placeholder="Search local files (Desktop/Docs/Downloads)..."
                  className="flex-1 bg-zinc-950 border border-red-900/50 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100"
                />
                <button
                  type="button"
                  onClick={async () => {
                    const res = await fetch('/api/system', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        action: 'search_files',
                        query: fileQuery,
                      }),
                    });
                    const data = (await res.json()) as {
                      results?: Array<{ name: string; path: string; size: number }>;
                      message: string;
                    };
                    setFileResults(data.results ?? []);
                    setAutoNote(data.message);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-red-600/30 border border-red-500/60 text-xs font-mono text-red-100"
                >
                  Find
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {['notepad', 'calculator', 'explorer', 'vscode', 'terminal'].map(
                  (app) => (
                    <button
                      key={app}
                      type="button"
                      onClick={async () => {
                        const res = await fetch('/api/system', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                            action: 'launch',
                            targetType: 'app',
                            target: app,
                          }),
                        });
                        const data = (await res.json()) as { message: string };
                        setAutoNote(data.message);
                      }}
                      className="px-2 py-1 rounded bg-red-950/40 border border-red-900/50 text-[11px] font-mono text-red-200 hover:border-red-500"
                    >
                      Open {app}
                    </button>
                  )
                )}
              </div>
              {autoNote && (
                <p className="text-[11px] font-mono text-zinc-400">{autoNote}</p>
              )}
              {fileResults.length > 0 && (
                <div className="space-y-1 max-h-28 overflow-y-auto">
                  {fileResults.map((f) => (
                    <button
                      key={f.path}
                      type="button"
                      onClick={async () => {
                        await fetch('/api/system', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                            action: 'launch',
                            targetType: 'file',
                            target: f.path,
                          }),
                        });
                      }}
                      className="w-full text-left p-1.5 rounded bg-red-950/20 border border-red-950 text-[11px] font-mono text-zinc-300 hover:border-red-500 truncate"
                    >
                      {f.name} — <span className="text-zinc-500">{f.path}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Multi-Step Autonomous Workflow Console */}
            <div className="p-3 rounded-xl bg-black/50 border border-red-900/40 space-y-2.5">
              <div className="text-xs font-mono text-red-300 flex items-center gap-1.5">
                <Play className="w-4 h-4" />
                MULTI-STEP AUTONOMOUS WORKFLOWS
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={workflowCmd}
                  onChange={(e) => setWorkflowCmd(e.target.value)}
                  className="flex-1 bg-zinc-950 border border-red-900/50 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100"
                />
                <button
                  type="button"
                  onClick={async () => {
                    const res = await fetch('/api/system', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        action: 'workflow',
                        command: workflowCmd,
                      }),
                    });
                    const plan = (await res.json()) as WorkflowPlan;
                    setLocalWorkflow(plan);
                    if (plan.launchUrl) {
                      window.open(plan.launchUrl, '_blank', 'noopener,noreferrer');
                    }
                  }}
                  className="px-3 py-1.5 rounded-lg bg-red-600/35 border border-red-500 text-xs font-mono text-red-100"
                >
                  Execute
                </button>
              </div>
              {activeWorkflow && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-mono text-red-200">
                    {activeWorkflow.summary}
                  </div>
                  {activeWorkflow.steps.map((s) => (
                    <div
                      key={s.id}
                      className="p-2 rounded-lg bg-red-950/20 border border-red-950 text-[11px] font-mono"
                    >
                      <div className="flex items-center justify-between text-red-200">
                        <span>{s.action}</span>
                        <span
                          className={
                            s.status === 'completed'
                              ? 'text-emerald-400'
                              : 'text-amber-400'
                          }
                        >
                          {s.status}
                        </span>
                      </div>
                      <div className="text-zinc-400 mt-0.5">{s.detail}</div>
                      {s.url && (
                        <a
                          href={s.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-red-400 hover:underline mt-1"
                        >
                          <ExternalLink className="w-3 h-3" />
                          Open Target
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
