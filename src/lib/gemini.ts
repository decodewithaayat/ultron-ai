import {
  deleteMemory,
  formatMemoriesForPrompt,
  listMemories,
  searchMemories,
  upsertMemory,
} from './memory';
import { createCalendarEvent, listCalendarEvents } from './tools/calendar';
import { getTop10News } from './tools/news';
import { runDeepResearch } from './tools/research';
import { getStockQuote } from './tools/stocks';
import { prepareStudyNotesAnalysis } from './tools/study';
import {
  buildAutonomousWorkflow,
  launchLocalAppOrUrl,
  runJunkCleaner,
  searchLocalFiles,
} from './tools/system';
import { getSystemTelemetry } from './tools/telemetry';
import { getYouTubeDashboard } from './tools/youtube';
import type {
  ChatAttachment,
  ClientAction,
  MemoryCategory,
  NewsCategory,
  ToolTrace,
} from './types';

interface GeminiPart {
  text?: string;
  inlineData?: { mimeType: string; data: string };
  functionCall?: { name: string; args?: Record<string, unknown> };
  functionResponse?: { name: string; response: Record<string, unknown> };
}

interface GeminiContent {
  role: 'user' | 'model';
  parts: GeminiPart[];
}

export interface ChatTurnInput {
  message: string;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  attachments?: ChatAttachment[];
  clientContext?: {
    localTime?: string;
    timezone?: string;
    batteryLevel?: number | null;
    batteryCharging?: boolean | null;
    online?: boolean;
  };
}

export interface ChatTurnOutput {
  reply: string;
  toolTraces: ToolTrace[];
  clientActions: ClientAction[];
  memoriesUpdated: boolean;
  demoMode: boolean;
}

const TOOL_DECLARATIONS = [
  {
    name: 'remember_fact',
    description:
      'Store or update a persistent long-term fact about the user (preferences, identity, projects, YouTube goals, academic subjects).',
    parameters: {
      type: 'OBJECT',
      properties: {
        key: { type: 'STRING', description: 'Short snake_case key' },
        fact: { type: 'STRING', description: 'Concise fact to remember' },
        category: {
          type: 'STRING',
          description:
            'One of: preference, identity, project, youtube, academic, general',
        },
      },
      required: ['key', 'fact'],
    },
  },
  {
    name: 'recall_memories',
    description: 'Search or list all stored long-term facts about the user.',
    parameters: {
      type: 'OBJECT',
      properties: {
        query: { type: 'STRING', description: 'Optional search filter' },
      },
    },
  },
  {
    name: 'forget_fact',
    description: 'Delete a stored long-term memory fact by key or id.',
    parameters: {
      type: 'OBJECT',
      properties: {
        idOrKey: { type: 'STRING', description: 'Fact ID or key' },
      },
      required: ['idOrKey'],
    },
  },
  {
    name: 'get_youtube_stats',
    description:
      'Fetch YouTube channel analytics (subscribers, views, estimated watch hours, monetization progress), recent comments, and viral upload ideas/SEO strategy.',
    parameters: {
      type: 'OBJECT',
      properties: {
        nicheHint: {
          type: 'STRING',
          description: 'Optional topic/niche for tailored viral video ideas',
        },
      },
    },
  },
  {
    name: 'list_calendar_events',
    description: 'List upcoming meetings and events from Google Calendar.',
    parameters: {
      type: 'OBJECT',
      properties: {
        maxResults: { type: 'NUMBER', description: 'Max events to return' },
      },
    },
  },
  {
    name: 'create_calendar_event',
    description: 'Schedule a new meeting or event in Google Calendar.',
    parameters: {
      type: 'OBJECT',
      properties: {
        title: { type: 'STRING', description: 'Meeting title' },
        startIso: {
          type: 'STRING',
          description: 'Start date-time in ISO 8601 format',
        },
        endIso: {
          type: 'STRING',
          description: 'Optional end date-time in ISO 8601 format',
        },
        description: { type: 'STRING', description: 'Optional notes' },
        location: { type: 'STRING', description: 'Optional location/link' },
      },
      required: ['title', 'startIso'],
    },
  },
  {
    name: 'get_stock_quote',
    description:
      'Get current stock quote and short informational-only market analysis for a ticker symbol (e.g. NVDA, AAPL, TSLA).',
    parameters: {
      type: 'OBJECT',
      properties: {
        symbol: { type: 'STRING', description: 'Ticker symbol' },
      },
      required: ['symbol'],
    },
  },
  {
    name: 'get_top_news',
    description:
      'Fetch the Top 10 trending news headlines across Technology, AI, Finance, and Global events.',
    parameters: {
      type: 'OBJECT',
      properties: {
        category: {
          type: 'STRING',
          description: 'One of: All, Technology, AI, Finance, Global',
        },
      },
    },
  },
  {
    name: 'get_system_telemetry',
    description:
      'Inspect real-time server/system telemetry including CPU load, RAM, disk space, uptime, and runtime environment.',
    parameters: {
      type: 'OBJECT',
      properties: {},
    },
  },
  {
    name: 'deep_research',
    description:
      'Conduct structured web research on a topic with factual summaries, source URLs, and comparison angles.',
    parameters: {
      type: 'OBJECT',
      properties: {
        topic: { type: 'STRING', description: 'Research topic' },
        focus: { type: 'STRING', description: 'Optional comparison/angle' },
      },
      required: ['topic'],
    },
  },
  {
    name: 'analyze_study_notes',
    description:
      'Pre-process raw class notes into structured study guidance, key lines, and revision structure.',
    parameters: {
      type: 'OBJECT',
      properties: {
        rawNotes: { type: 'STRING', description: 'Raw study/lecture text' },
        subject: { type: 'STRING', description: 'Subject or course name' },
      },
      required: ['rawNotes'],
    },
  },
  {
    name: 'clean_storage_junk',
    description:
      'Scan or clean stale temporary/cache files locally. Always prefer mode="scan" first unless user explicitly asked to clean.',
    parameters: {
      type: 'OBJECT',
      properties: {
        mode: { type: 'STRING', description: 'Either "scan" or "clean"' },
      },
      required: ['mode'],
    },
  },
  {
    name: 'search_local_files',
    description:
      'Search local Desktop, Documents, Downloads, and workspace files by filename.',
    parameters: {
      type: 'OBJECT',
      properties: {
        query: { type: 'STRING', description: 'Filename search query' },
      },
      required: ['query'],
    },
  },
  {
    name: 'launch_app_or_website',
    description:
      'Open a website URL in the browser or launch an allowlisted local desktop application/file.',
    parameters: {
      type: 'OBJECT',
      properties: {
        targetType: {
          type: 'STRING',
          description: 'One of: url, app, file',
        },
        target: {
          type: 'STRING',
          description:
            'URL (e.g. https://youtube.com), app name (notepad, calculator, vscode, explorer, terminal), or file path',
        },
      },
      required: ['targetType', 'target'],
    },
  },
  {
    name: 'execute_autonomous_workflow',
    description:
      'Execute a multi-step chained natural-language browser or UI workflow (e.g. "Open YouTube, search for MrBeast, and like the latest video").',
    parameters: {
      type: 'OBJECT',
      properties: {
        command: { type: 'STRING', description: 'Full chained command' },
      },
      required: ['command'],
    },
  },
];

async function executeToolCall(
  name: string,
  args: Record<string, unknown>,
  clientActions: ClientAction[]
): Promise<{ result: Record<string, unknown>; memoryMutated: boolean }> {
  switch (name) {
    case 'remember_fact': {
      const saved = await upsertMemory({
        key: String(args.key ?? 'fact'),
        fact: String(args.fact ?? ''),
        category: (args.category as MemoryCategory) || 'general',
      });
      clientActions.push({ type: 'refresh_panel', payload: { panel: 'memory' } });
      return {
        result: { saved: saved.item, backend: saved.backend },
        memoryMutated: true,
      };
    }
    case 'recall_memories': {
      const facts = await searchMemories(
        typeof args.query === 'string' ? args.query : undefined
      );
      return { result: { count: facts.length, facts }, memoryMutated: false };
    }
    case 'forget_fact': {
      const out = await deleteMemory(String(args.idOrKey ?? ''));
      clientActions.push({ type: 'refresh_panel', payload: { panel: 'memory' } });
      return { result: out, memoryMutated: out.deleted };
    }
    case 'get_youtube_stats': {
      const yt = await getYouTubeDashboard(
        typeof args.nicheHint === 'string' ? args.nicheHint : undefined
      );
      return { result: yt as unknown as Record<string, unknown>, memoryMutated: false };
    }
    case 'list_calendar_events': {
      const cal = await listCalendarEvents(
        typeof args.maxResults === 'number' ? args.maxResults : 10
      );
      return { result: cal, memoryMutated: false };
    }
    case 'create_calendar_event': {
      const created = await createCalendarEvent({
        title: String(args.title ?? 'Meeting'),
        startIso: String(args.startIso ?? new Date().toISOString()),
        endIso: typeof args.endIso === 'string' ? args.endIso : undefined,
        description:
          typeof args.description === 'string' ? args.description : undefined,
        location: typeof args.location === 'string' ? args.location : undefined,
      });
      clientActions.push({ type: 'refresh_panel', payload: { panel: 'memory' } });
      return { result: created, memoryMutated: false };
    }
    case 'get_stock_quote': {
      const quote = await getStockQuote(String(args.symbol ?? 'NVDA'));
      return {
        result: quote as unknown as Record<string, unknown>,
        memoryMutated: false,
      };
    }
    case 'get_top_news': {
      const cat =
        (args.category as NewsCategory | 'All' | undefined) ?? 'All';
      const news = await getTop10News(cat);
      return { result: news, memoryMutated: false };
    }
    case 'get_system_telemetry': {
      const tel = await getSystemTelemetry();
      return {
        result: tel as unknown as Record<string, unknown>,
        memoryMutated: false,
      };
    }
    case 'deep_research': {
      const res = await runDeepResearch(
        String(args.topic ?? ''),
        typeof args.focus === 'string' ? args.focus : undefined
      );
      return {
        result: res as unknown as Record<string, unknown>,
        memoryMutated: false,
      };
    }
    case 'analyze_study_notes': {
      const out = prepareStudyNotesAnalysis(
        String(args.rawNotes ?? ''),
        typeof args.subject === 'string' ? args.subject : undefined
      );
      return {
        result: out as unknown as Record<string, unknown>,
        memoryMutated: false,
      };
    }
    case 'clean_storage_junk': {
      const mode = args.mode === 'clean' ? 'clean' : 'scan';
      const report = await runJunkCleaner(mode);
      return {
        result: report as unknown as Record<string, unknown>,
        memoryMutated: false,
      };
    }
    case 'search_local_files': {
      const found = await searchLocalFiles(String(args.query ?? ''));
      return { result: found, memoryMutated: false };
    }
    case 'launch_app_or_website': {
      const launched = await launchLocalAppOrUrl({
        targetType:
          args.targetType === 'app' || args.targetType === 'file'
            ? args.targetType
            : 'url',
        target: String(args.target ?? ''),
      });
      if (launched.openUrlInBrowser) {
        clientActions.push({
          type: 'open_url',
          payload: { url: launched.openUrlInBrowser, label: args.target },
        });
      }
      return { result: launched, memoryMutated: false };
    }
    case 'execute_autonomous_workflow': {
      const plan = await buildAutonomousWorkflow(String(args.command ?? ''));
      clientActions.push({
        type: 'workflow_plan',
        payload: plan as unknown as Record<string, unknown>,
      });
      if (plan.launchUrl) {
        clientActions.push({
          type: 'open_url',
          payload: { url: plan.launchUrl, label: 'Workflow Target' },
        });
      }
      return {
        result: plan as unknown as Record<string, unknown>,
        memoryMutated: false,
      };
    }
    default:
      return {
        result: { error: `Unknown tool "${name}"` },
        memoryMutated: false,
      };
  }
}

export async function runUltronBrain(
  input: ChatTurnInput
): Promise<ChatTurnOutput> {
  const apiKey = process.env.GEMINI_KEY?.trim();
  const model = process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash';

  const { facts } = await listMemories();
  const memoryBlock = formatMemoriesForPrompt(facts);
  const toolTraces: ToolTrace[] = [];
  const clientActions: ClientAction[] = [];
  let memoriesUpdated = false;

  // Offline / unconfigured GEMINI_KEY fallback that still routes direct tool demos cleanly
  if (!apiKey) {
    const lower = input.message.toLowerCase();
    let fallbackReply =
      'GEMINI_KEY is not configured yet in `.env.local`, so Ultron is operating in deterministic local tool mode. Add `GEMINI_KEY` to enable full Gemini AI reasoning.';

    if (lower.includes('news') || lower.includes('briefing')) {
      const t0 = Date.now();
      const news = await getTop10News('All');
      toolTraces.push({
        name: 'get_top_news',
        args: { category: 'All' },
        resultSummary: `Loaded ${news.items.length} headlines (${news.sourceMode})`,
        status: 'ok',
        durationMs: Date.now() - t0,
      });
      fallbackReply =
        `Daily Briefing (${news.items.length} headlines):\n\n` +
        news.items
          .slice(0, 5)
          .map((n, i) => `${i + 1}. [${n.category}] ${n.title}`)
          .join('\n');
    } else if (lower.includes('youtube')) {
      const t0 = Date.now();
      const yt = await getYouTubeDashboard();
      toolTraces.push({
        name: 'get_youtube_stats',
        args: {},
        resultSummary: `${yt.channelTitle}: ${yt.subscribers} subs`,
        status: 'ok',
        durationMs: Date.now() - t0,
      });
      fallbackReply = `YouTube Telemetry (${yt.channelTitle}): ${yt.subscribers.toLocaleString()} subscribers, ${yt.totalViews.toLocaleString()} views, ~${yt.estimatedWatchHours.toLocaleString()} watch hours. Top idea: "${yt.uploadIdeas[0]?.title}".`;
    } else if (lower.includes('stock')) {
      const sym = input.message.match(/\b[A-Z]{2,5}\b/)?.[0] || 'NVDA';
      const q = await getStockQuote(sym);
      fallbackReply = `${q.symbol}: ${q.currency} ${q.price.toFixed(2)} (${q.changePercent.toFixed(2)}%). ${q.analysis} ${q.disclaimer}`;
    } else if (lower.includes('battery') || lower.includes('status') || lower.includes('telemetry')) {
      const tel = await getSystemTelemetry();
      const bat =
        input.clientContext?.batteryLevel !== null &&
        input.clientContext?.batteryLevel !== undefined
          ? `Battery: ${input.clientContext.batteryLevel}% (${input.clientContext.batteryCharging ? 'charging' : 'on battery'}). `
          : '';
      fallbackReply = `${bat}System (${tel.environment}): CPU ${tel.cpuLoadPercent}%, RAM ${tel.memoryUsedPercent}% used (${tel.freeMemoryGb} GB free), Local time: ${input.clientContext?.localTime || tel.timestamp}.`;
    }

    return {
      reply: fallbackReply,
      toolTraces,
      clientActions,
      memoriesUpdated,
      demoMode: true,
    };
  }

  const systemInstruction = [
    'You are ULTRON, an intelligent, proactive, hyper-efficient personal AI & autonomous system assistant.',
    'Style: sharp, calm, authoritative, concise (optimized for voice playback when spoken, structured markdown when detailed).',
    `Current server UTC time: ${new Date().toISOString()}.`,
    input.clientContext
      ? `User device context: localTime=${input.clientContext.localTime ?? 'unknown'}, timezone=${input.clientContext.timezone ?? 'unknown'}, battery=${input.clientContext.batteryLevel ?? 'unavailable'}%, charging=${String(input.clientContext.batteryCharging ?? 'unknown')}, online=${String(input.clientContext.online ?? true)}.`
      : '',
    '',
    'LONG-TERM USER MEMORY (always recall and apply naturally):',
    memoryBlock,
    '',
    'OPERATING RULES:',
    '- Proactively call remember_fact when the user shares personal info, preferences, study courses, channel details, or ongoing projects.',
    '- For stock quotes, always include the informational-only disclaimer (never financial advice).',
    '- For uploaded class notes, PDFs, or code, produce structured executive summaries, key takeaways, exam revision points, and offer follow-up Q&A.',
    '- For multi-step browser/UI commands (e.g. "Open YouTube, search for MrBeast, and like the latest video"), call execute_autonomous_workflow and report exact step outcomes honestly.',
    '- Never fabricate tool results or claim an action succeeded if a tool reported manual confirmation or missing credentials.',
  ]
    .filter(Boolean)
    .join('\n');

  const contents: GeminiContent[] = [];

  for (const turn of (input.history ?? []).slice(-14)) {
    contents.push({
      role: turn.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: turn.content }],
    });
  }

  const userParts: GeminiPart[] = [{ text: input.message }];
  for (const att of input.attachments ?? []) {
    if (att.textContent) {
      userParts.push({
        text: `\n[Attached File: ${att.name} (${att.mimeType})]\n${att.textContent.slice(0, 45000)}`,
      });
    } else if (att.base64Data) {
      userParts.push({
        inlineData: {
          mimeType: att.mimeType || 'application/pdf',
          data: att.base64Data,
        },
      });
    }
  }
  contents.push({ role: 'user', parts: userParts });

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  let finalText = '';
  for (let round = 0; round < 6; round++) {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemInstruction }] },
        contents,
        tools: [{ functionDeclarations: TOOL_DECLARATIONS }],
        generationConfig: {
          temperature: 0.55,
          maxOutputTokens: 2048,
        },
      }),
      cache: 'no-store',
    });

    if (!res.ok) {
      const errBody = await res.text();
      throw new Error(`Gemini API error (${res.status}): ${errBody.slice(0, 260)}`);
    }

    const json = (await res.json()) as {
      candidates?: Array<{
        content?: { role: 'model'; parts?: GeminiPart[] };
      }>;
    };

    const parts = json.candidates?.[0]?.content?.parts ?? [];
    const functionCalls = parts.filter((p) => p.functionCall);

    if (functionCalls.length === 0) {
      finalText = parts
        .map((p) => p.text ?? '')
        .join('')
        .trim();
      break;
    }

    contents.push({ role: 'model', parts });
    const responseParts: GeminiPart[] = [];

    for (const part of functionCalls) {
      const fc = part.functionCall!;
      const t0 = Date.now();
      try {
        const { result, memoryMutated } = await executeToolCall(
          fc.name,
          fc.args ?? {},
          clientActions
        );
        if (memoryMutated) memoriesUpdated = true;
        toolTraces.push({
          name: fc.name,
          args: fc.args ?? {},
          resultSummary: JSON.stringify(result).slice(0, 140),
          status: 'ok',
          durationMs: Date.now() - t0,
        });
        responseParts.push({
          functionResponse: {
            name: fc.name,
            response: result,
          },
        });
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : 'Tool failed';
        toolTraces.push({
          name: fc.name,
          args: fc.args ?? {},
          resultSummary: errMsg,
          status: 'error',
          durationMs: Date.now() - t0,
        });
        responseParts.push({
          functionResponse: {
            name: fc.name,
            response: { error: errMsg },
          },
        });
      }
    }

    contents.push({ role: 'user', parts: responseParts });
  }

  return {
    reply:
      finalText ||
      'Task processed. Check the command telemetry panels for details.',
    toolTraces,
    clientActions,
    memoriesUpdated,
    demoMode: false,
  };
}
