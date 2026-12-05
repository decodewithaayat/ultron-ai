import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import path from 'path';
import { promises as fs } from 'fs';
import {
  deleteMemory,
  formatMemoriesForPrompt,
  listMemories,
  searchMemories,
  upsertMemory,
} from '@/lib/memory';
import { prepareStudyNotesAnalysis } from '@/lib/tools/study';
import {
  buildAutonomousWorkflow,
  isLocalAutomationAllowed,
  launchLocalAppOrUrl,
  runJunkCleaner,
} from '@/lib/tools/system';
import { generateYouTubeIdeas, getYouTubeDashboard } from '@/lib/tools/youtube';
import { getSystemTelemetry } from '@/lib/tools/telemetry';
import { createCalendarEvent, listCalendarEvents } from '@/lib/tools/calendar';
import { runUltronBrain } from '@/lib/gemini';

describe('Ultron Core Modules', () => {
  const testMemoryFile = path.join(process.cwd(), 'data', 'memory.json');
  const testCalFile = path.join(process.cwd(), 'data', 'calendar.json');
  let origMemoryBackup: string | null = null;
  let origCalBackup: string | null = null;

  beforeEach(async () => {
    try {
      origMemoryBackup = await fs.readFile(testMemoryFile, 'utf-8');
    } catch {
      origMemoryBackup = null;
    }
    try {
      origCalBackup = await fs.readFile(testCalFile, 'utf-8');
    } catch {
      origCalBackup = null;
    }
  });

  afterEach(async () => {
    if (origMemoryBackup !== null) {
      await fs.writeFile(testMemoryFile, origMemoryBackup, 'utf-8');
    } else {
      await fs.rm(testMemoryFile, { force: true });
    }
    if (origCalBackup !== null) {
      await fs.writeFile(testCalFile, origCalBackup, 'utf-8');
    } else {
      await fs.rm(testCalFile, { force: true });
    }
  });

  it('persists, searches, formats, and deletes long-term memory facts', async () => {
    const saved = await upsertMemory({
      key: 'favorite_stack',
      fact: 'Prefers Next.js, TypeScript, and dark red UIs',
      category: 'preference',
    });
    expect(saved.item.key).toBe('favorite_stack');

    const { facts } = await listMemories();
    expect(facts.some((f) => f.key === 'favorite_stack')).toBe(true);

    const hits = await searchMemories('TypeScript');
    expect(hits.length).toBeGreaterThanOrEqual(1);

    const promptText = formatMemoriesForPrompt(facts);
    expect(promptText).toContain('favorite_stack');

    const del = await deleteMemory('favorite_stack');
    expect(del.deleted).toBe(true);
  });

  it('generates YouTube growth ideas and returns demo dashboard when API key omitted', async () => {
    const { ideas, scheduleSuggestion } = generateYouTubeIdeas('AI Agents');
    expect(ideas.length).toBe(3);
    expect(scheduleSuggestion.length).toBe(3);

    const prevKey = process.env.YOUTUBE_API_KEY;
    delete process.env.YOUTUBE_API_KEY;
    const dash = await getYouTubeDashboard('AI Agents');
    expect(dash.demoMode).toBe(true);
    expect(dash.subscribers).toBeGreaterThan(0);
    if (prevKey) process.env.YOUTUBE_API_KEY = prevKey;
  });

  it('lists and creates calendar events in local fallback mode', async () => {
    const prevId = process.env.GOOGLE_CLIENT_ID;
    delete process.env.GOOGLE_CLIENT_ID;

    const created = await createCalendarEvent({
      title: 'Ultron Architecture Sync',
      startIso: new Date(Date.now() + 3600_000).toISOString(),
    });
    expect(created.demoMode).toBe(true);
    expect(created.event.title).toBe('Ultron Architecture Sync');

    const list = await listCalendarEvents(5);
    expect(list.events.some((e) => e.title === 'Ultron Architecture Sync')).toBe(
      true
    );

    if (prevId) process.env.GOOGLE_CLIENT_ID = prevId;
  });

  it('prepares structured study notes outline', () => {
    const out = prepareStudyNotesAnalysis(
      'Neural networks learn weights via backpropagation.\nGradient descent minimizes loss over epochs.',
      'Deep Learning 101'
    );
    expect(out.subject).toBe('Deep Learning 101');
    expect(out.wordCount).toBeGreaterThan(5);
    expect(out.extractedKeyLines.length).toBe(2);
  });

  it('builds multi-step autonomous YouTube workflow cleanly', async () => {
    const plan = await buildAutonomousWorkflow(
      'Open YouTube, search for MrBeast, and like the latest video'
    );
    expect(plan.steps.length).toBe(3);
    expect(plan.launchUrl).toContain('youtube.com');
  });

  it('enforces local automation safety guards when disabled or on Vercel', async () => {
    const prevAllow = process.env.ULTRON_ALLOW_LOCAL_AUTOMATION;
    delete process.env.ULTRON_ALLOW_LOCAL_AUTOMATION;
    expect(isLocalAutomationAllowed()).toBe(false);

    const scan = await runJunkCleaner('scan');
    expect(scan.allowed).toBe(false);

    const urlLaunch = await launchLocalAppOrUrl({
      targetType: 'url',
      target: 'https://nextjs.org',
    });
    expect(urlLaunch.launched).toBe(true);
    expect(urlLaunch.openUrlInBrowser).toBe('https://nextjs.org/');

    if (prevAllow) process.env.ULTRON_ALLOW_LOCAL_AUTOMATION = prevAllow;
  });

  it('collects real-time system telemetry', async () => {
    const tel = await getSystemTelemetry();
    expect(tel.cpuCores).toBeGreaterThan(0);
    expect(tel.totalMemoryGb).toBeGreaterThan(0);
  });

  it('handles unconfigured GEMINI_KEY deterministically without crashing', async () => {
    const prevKey = process.env.GEMINI_KEY;
    delete process.env.GEMINI_KEY;
    const out = await runUltronBrain({
      message: 'Check my YouTube channel stats',
    });
    expect(out.demoMode).toBe(true);
    expect(out.reply).toContain('YouTube Telemetry');
    if (prevKey) process.env.GEMINI_KEY = prevKey;
  });
});
