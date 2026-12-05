import os from 'os';
import path from 'path';
import { promises as fs } from 'fs';
import { spawn } from 'child_process';
import type { JunkScanReport, WorkflowPlan, WorkflowStep } from '../types';

export function isLocalAutomationAllowed(): boolean {
  return (
    process.env.VERCEL !== '1' &&
    process.env.ULTRON_ALLOW_LOCAL_AUTOMATION === 'true'
  );
}

const ALLOWED_APPS: Record<string, { win32: string; darwin: string; linux: string }> = {
  notepad: { win32: 'notepad.exe', darwin: 'TextEdit', linux: 'gedit' },
  calculator: { win32: 'calc.exe', darwin: 'Calculator', linux: 'gnome-calculator' },
  calc: { win32: 'calc.exe', darwin: 'Calculator', linux: 'gnome-calculator' },
  explorer: { win32: 'explorer.exe', darwin: 'Finder', linux: 'xdg-open' },
  vscode: { win32: 'code', darwin: 'Visual Studio Code', linux: 'code' },
  code: { win32: 'code', darwin: 'Visual Studio Code', linux: 'code' },
  chrome: { win32: 'chrome', darwin: 'Google Chrome', linux: 'google-chrome' },
  edge: { win32: 'msedge', darwin: 'Microsoft Edge', linux: 'microsoft-edge' },
  terminal: { win32: 'wt.exe', darwin: 'Terminal', linux: 'x-terminal-emulator' },
};

async function scanDirShallow(
  dirPath: string,
  maxEntries = 200
): Promise<{ filesCount: number; bytes: number; files: string[] }> {
  let filesCount = 0;
  let bytes = 0;
  const files: string[] = [];

  try {
    const entries = await fs.readdir(dirPath, { withFileTypes: true });
    for (const entry of entries.slice(0, maxEntries)) {
      if (!entry.isFile()) continue;
      const fullPath = path.join(dirPath, entry.name);
      try {
        const stat = await fs.stat(fullPath);
        filesCount += 1;
        bytes += stat.size;
        files.push(fullPath);
      } catch {
        // Skip locked/inaccessible temp files
      }
    }
  } catch {
    // Directory inaccessible
  }
  return { filesCount, bytes, files };
}

export async function runJunkCleaner(
  mode: 'scan' | 'clean' = 'scan'
): Promise<JunkScanReport> {
  const isVercel = process.env.VERCEL === '1';
  if (!isLocalAutomationAllowed()) {
    return {
      allowed: false,
      environment: isVercel ? 'vercel' : 'local',
      targetDirs: [],
      totalFiles: 0,
      totalBytes: 0,
      message: isVercel
        ? 'Running in Vercel cloud sandbox: local device storage cleaning is only available when running Ultron locally with ULTRON_ALLOW_LOCAL_AUTOMATION=true.'
        : 'Local automation is disabled. Set ULTRON_ALLOW_LOCAL_AUTOMATION=true in .env.local to enable scoped temp cleaning.',
    };
  }

  const candidateDirs = [
    os.tmpdir(),
    path.join(process.cwd(), '.next', 'cache'),
  ];

  const targetDirs: JunkScanReport['targetDirs'] = [];
  let totalFiles = 0;
  let totalBytes = 0;
  let cleanedFiles = 0;
  let cleanedBytes = 0;
  const oneHourAgo = Date.now() - 60 * 60 * 1000;

  for (const dir of candidateDirs) {
    const scan = await scanDirShallow(dir);
    targetDirs.push({
      path: dir,
      filesCount: scan.filesCount,
      bytes: scan.bytes,
    });
    totalFiles += scan.filesCount;
    totalBytes += scan.bytes;

    if (mode === 'clean') {
      for (const filePath of scan.files) {
        try {
          const stat = await fs.stat(filePath);
          // Safety guard: only clean stale temp files (>1h old) inside os.tmpdir()
          if (dir === os.tmpdir() && stat.mtimeMs > oneHourAgo) continue;
          await fs.unlink(filePath);
          cleanedFiles += 1;
          cleanedBytes += stat.size;
        } catch {
          // Skip files currently held open by OS/apps
        }
      }
    }
  }

  return {
    allowed: true,
    environment: 'local',
    targetDirs,
    totalFiles,
    totalBytes,
    ...(mode === 'clean' ? { cleanedFiles, cleanedBytes } : {}),
    message:
      mode === 'clean'
        ? `Cleaned ${cleanedFiles} stale temporary files (${(cleanedBytes / (1024 * 1024)).toFixed(2)} MB freed).`
        : `Scanned ${totalFiles} temporary files (${(totalBytes / (1024 * 1024)).toFixed(2)} MB reclaimable).`,
  };
}

export async function searchLocalFiles(
  query: string
): Promise<{ allowed: boolean; results: Array<{ name: string; path: string; size: number }>; message: string }> {
  if (!isLocalAutomationAllowed()) {
    return {
      allowed: false,
      results: [],
      message:
        'Local file search requires running Ultron locally with ULTRON_ALLOW_LOCAL_AUTOMATION=true.',
    };
  }

  const q = query.trim().toLowerCase();
  if (!q) {
    return { allowed: true, results: [], message: 'Empty search query.' };
  }

  const home = os.homedir();
  const roots = [
    path.join(home, 'Desktop'),
    path.join(home, 'Documents'),
    path.join(home, 'Downloads'),
    process.cwd(),
  ];

  const results: Array<{ name: string; path: string; size: number }> = [];

  async function walk(dir: string, depth: number): Promise<void> {
    if (depth > 2 || results.length >= 20) return;
    try {
      const entries = await fs.readdir(dir, { withFileTypes: true });
      for (const entry of entries) {
        if (results.length >= 20) break;
        if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
        const fullPath = path.join(dir, entry.name);
        if (entry.name.toLowerCase().includes(q)) {
          try {
            const st = await fs.stat(fullPath);
            results.push({ name: entry.name, path: fullPath, size: st.size });
          } catch {
            // ignore
          }
        }
        if (entry.isDirectory()) {
          await walk(fullPath, depth + 1);
        }
      }
    } catch {
      // ignore inaccessible dirs
    }
  }

  for (const r of roots) {
    await walk(r, 0);
  }

  return {
    allowed: true,
    results,
    message: `Found ${results.length} local match(es) for "${query}".`,
  };
}

export async function launchLocalAppOrUrl(input: {
  targetType: 'url' | 'app' | 'file';
  target: string;
}): Promise<{
  launched: boolean;
  openUrlInBrowser?: string;
  message: string;
}> {
  const { targetType, target } = input;

  if (targetType === 'url') {
    const parsed = new URL(target.startsWith('http') ? target : `https://${target}`);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new Error('Only http/https URLs are permitted.');
    }
    return {
      launched: true,
      openUrlInBrowser: parsed.toString(),
      message: `Opening ${parsed.toString()} in browser.`,
    };
  }

  if (!isLocalAutomationAllowed()) {
    return {
      launched: false,
      message:
        'Desktop app/file launching requires running Ultron locally with ULTRON_ALLOW_LOCAL_AUTOMATION=true.',
    };
  }

  if (targetType === 'app') {
    const key = target.trim().toLowerCase();
    const appSpec = ALLOWED_APPS[key];
    if (!appSpec) {
      return {
        launched: false,
        message: `App "${target}" is not in the safe allowlist (${Object.keys(ALLOWED_APPS).join(', ')}).`,
      };
    }
    const platform = process.platform;
    if (platform === 'win32') {
      spawn('cmd.exe', ['/c', 'start', '', appSpec.win32], {
        detached: true,
        stdio: 'ignore',
      }).unref();
    } else if (platform === 'darwin') {
      spawn('open', ['-a', appSpec.darwin], {
        detached: true,
        stdio: 'ignore',
      }).unref();
    } else {
      spawn(appSpec.linux, [], { detached: true, stdio: 'ignore' }).unref();
    }
    return { launched: true, message: `Launched ${target}.` };
  }

  const resolved = path.resolve(target);
  const home = path.resolve(os.homedir());
  if (!resolved.startsWith(home) && !resolved.startsWith(path.resolve(process.cwd()))) {
    return {
      launched: false,
      message: 'Safety guard: file launch restricted to user home or workspace directories.',
    };
  }
  await fs.access(resolved);
  if (process.platform === 'win32') {
    spawn('explorer.exe', [resolved], { detached: true, stdio: 'ignore' }).unref();
  } else if (process.platform === 'darwin') {
    spawn('open', [resolved], { detached: true, stdio: 'ignore' }).unref();
  } else {
    spawn('xdg-open', [resolved], { detached: true, stdio: 'ignore' }).unref();
  }
  return { launched: true, message: `Opened local file: ${resolved}` };
}

export async function buildAutonomousWorkflow(
  command: string
): Promise<WorkflowPlan> {
  const lower = command.toLowerCase();
  const steps: WorkflowStep[] = [];
  let launchUrl: string | undefined;

  // Smart YouTube chained command support: e.g. "Open YouTube, search for MrBeast, and like the latest video"
  if (lower.includes('youtube')) {
    const searchMatch = command.match(/search\s+(?:for\s+)?([^,]+?)(?:\s+and\s+|\s+then\s+|,|$)/i);
    const searchQuery = searchMatch?.[1]?.trim();
    const ytSearchUrl = searchQuery
      ? `https://www.youtube.com/results?search_query=${encodeURIComponent(searchQuery)}`
      : 'https://www.youtube.com';

    steps.push({
      id: 'step-1',
      action: 'Open YouTube',
      target: 'https://www.youtube.com',
      status: 'completed',
      detail: 'Target origin resolved to YouTube.',
      url: 'https://www.youtube.com',
    });

    if (searchQuery) {
      let directVideoUrl: string | undefined;
      let directVideoId: string | undefined;
      const ytKey = process.env.YOUTUBE_API_KEY?.trim();

      if (ytKey) {
        try {
          const res = await fetch(
            `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&order=date&maxResults=1&q=${encodeURIComponent(searchQuery)}&key=${encodeURIComponent(ytKey)}`,
            { cache: 'no-store' }
          );
          if (res.ok) {
            const json = (await res.json()) as {
              items?: Array<{ id?: { videoId?: string }; snippet?: { title?: string } }>;
            };
            directVideoId = json.items?.[0]?.id?.videoId;
            if (directVideoId) {
              directVideoUrl = `https://www.youtube.com/watch?v=${directVideoId}`;
            }
          }
        } catch {
          // fallback to search results page
        }
      }

      launchUrl = directVideoUrl || ytSearchUrl;
      steps.push({
        id: 'step-2',
        action: `Search YouTube for "${searchQuery}"`,
        target: launchUrl,
        status: 'completed',
        detail: directVideoUrl
          ? `Resolved latest matching video via YouTube API (${directVideoUrl}).`
          : `Prepared live YouTube search URL.`,
        url: launchUrl,
      });

      if (lower.includes('like')) {
        const oauthToken = process.env.YOUTUBE_OAUTH_TOKEN?.trim();
        if (oauthToken && directVideoId) {
          const rateRes = await fetch(
            `https://www.googleapis.com/youtube/v3/videos/rate?id=${encodeURIComponent(directVideoId)}&rating=like`,
            {
              method: 'POST',
              headers: { Authorization: `Bearer ${oauthToken}` },
            }
          );
          steps.push({
            id: 'step-3',
            action: 'Like target video',
            target: directVideoId,
            status: rateRes.ok ? 'completed' : 'manual_required',
            detail: rateRes.ok
              ? `Liked video ${directVideoId} via YouTube OAuth.`
              : 'YouTube OAuth rating call failed; opened video so you can click Like.',
            url: launchUrl,
          });
        } else {
          steps.push({
            id: 'step-3',
            action: 'Like latest video',
            target: launchUrl,
            status: 'manual_required',
            detail:
              'Browser same-origin security prevents third-party web apps from clicking Like inside YouTube without YOUTUBE_OAUTH_TOKEN. Video tab prepared for one-click confirmation.',
            url: launchUrl,
          });
        }
      }
    } else {
      launchUrl = 'https://www.youtube.com';
    }

    return {
      command,
      summary: `Executed ${steps.length}-step YouTube autonomous workflow.`,
      steps,
      launchUrl,
    };
  }

  // Generic chained command splitter ("then", "and", ",")
  const rawParts = command
    .split(/(?:,\s*then\s+|,\s*and\s+|,\s*|\s+then\s+|\s+and\s+)/i)
    .map((p) => p.trim())
    .filter(Boolean);

  for (let i = 0; i < rawParts.length; i++) {
    const part = rawParts[i];
    const partLower = part.toLowerCase();
    const urlMatch = part.match(/(https?:\/\/[^\s]+|[a-z0-9-]+\.(?:com|org|io|ai|dev|net))/i);

    if (partLower.startsWith('open ') && urlMatch) {
      const targetUrl = urlMatch[1].startsWith('http')
        ? urlMatch[1]
        : `https://${urlMatch[1]}`;
      if (!launchUrl) launchUrl = targetUrl;
      steps.push({
        id: `step-${i + 1}`,
        action: part,
        target: targetUrl,
        status: 'completed',
        detail: `Queued browser navigation to ${targetUrl}.`,
        url: targetUrl,
      });
    } else if (partLower.includes('search')) {
      const q = part.replace(/^.*search\s+(?:for\s+)?/i, '').trim();
      const searchUrl = `https://www.google.com/search?q=${encodeURIComponent(q)}`;
      if (!launchUrl) launchUrl = searchUrl;
      steps.push({
        id: `step-${i + 1}`,
        action: part,
        target: searchUrl,
        status: 'completed',
        detail: `Prepared web search for "${q}".`,
        url: searchUrl,
      });
    } else {
      steps.push({
        id: `step-${i + 1}`,
        action: part,
        status: 'manual_required',
        detail:
          'Queued in Autonomous Execution Console (external OS/browser UI step requires confirmation or local desktop bridge).',
      });
    }
  }

  return {
    command,
    summary: `Decomposed command into ${steps.length} workflow step(s).`,
    steps,
    launchUrl,
  };
}
