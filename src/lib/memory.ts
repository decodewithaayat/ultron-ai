import { promises as fs } from 'fs';
import path from 'path';
import crypto from 'crypto';
import type { MemoryCategory, MemoryFact } from './types';

export type MemoryBackend = 'kv' | 'local-json' | 'vercel-tmp';

const KV_KEY = 'ultron:memories:v1';

function hasKvConfig(): boolean {
  return Boolean(process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN);
}

function getFilePath(): { filePath: string; backend: MemoryBackend } {
  if (process.env.VERCEL === '1') {
    return {
      filePath: path.join('/tmp', 'ultron-memory.json'),
      backend: 'vercel-tmp',
    };
  }
  return {
    filePath: path.join(process.cwd(), 'data', 'memory.json'),
    backend: 'local-json',
  };
}

export function getMemoryBackend(): MemoryBackend {
  if (hasKvConfig()) return 'kv';
  return getFilePath().backend;
}

async function readFromKv(): Promise<MemoryFact[]> {
  const url = `${process.env.KV_REST_API_URL}/get/${encodeURIComponent(KV_KEY)}`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${process.env.KV_REST_API_TOKEN}` },
    cache: 'no-store',
  });
  if (!res.ok) return [];
  const data = (await res.json()) as { result?: string | MemoryFact[] | null };
  if (!data.result) return [];
  if (typeof data.result === 'string') {
    return JSON.parse(data.result) as MemoryFact[];
  }
  return Array.isArray(data.result) ? data.result : [];
}

async function writeToKv(facts: MemoryFact[]): Promise<void> {
  const url = `${process.env.KV_REST_API_URL}/set/${encodeURIComponent(KV_KEY)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.KV_REST_API_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(JSON.stringify(facts)),
  });
  if (!res.ok) {
    throw new Error(`KV write failed with status ${res.status}`);
  }
}

async function readFromFile(filePath: string): Promise<MemoryFact[]> {
  try {
    const raw = await fs.readFile(filePath, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as MemoryFact[]) : [];
  } catch {
    return [];
  }
}

async function writeToFile(filePath: string, facts: MemoryFact[]): Promise<void> {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, JSON.stringify(facts, null, 2), 'utf-8');
}

export async function listMemories(): Promise<{
  facts: MemoryFact[];
  backend: MemoryBackend;
}> {
  if (hasKvConfig()) {
    const facts = await readFromKv();
    return { facts, backend: 'kv' };
  }
  const { filePath, backend } = getFilePath();
  const facts = await readFromFile(filePath);
  return { facts, backend };
}

async function saveMemories(facts: MemoryFact[]): Promise<MemoryBackend> {
  if (hasKvConfig()) {
    await writeToKv(facts);
    return 'kv';
  }
  const { filePath, backend } = getFilePath();
  await writeToFile(filePath, facts);
  return backend;
}

export async function upsertMemory(input: {
  key: string;
  fact: string;
  category?: MemoryCategory;
}): Promise<{ item: MemoryFact; backend: MemoryBackend }> {
  const { facts } = await listMemories();
  const normalizedKey = input.key.trim().toLowerCase().replace(/\s+/g, '_');
  const now = new Date().toISOString();
  const existingIdx = facts.findIndex(
    (f) => f.key.toLowerCase() === normalizedKey
  );

  let item: MemoryFact;
  if (existingIdx >= 0) {
    item = {
      ...facts[existingIdx],
      key: normalizedKey,
      fact: input.fact.trim(),
      category: input.category ?? facts[existingIdx].category,
      updatedAt: now,
    };
    facts[existingIdx] = item;
  } else {
    item = {
      id: crypto.randomUUID(),
      key: normalizedKey,
      fact: input.fact.trim(),
      category: input.category ?? 'general',
      createdAt: now,
      updatedAt: now,
    };
    facts.unshift(item);
  }

  const backend = await saveMemories(facts);
  return { item, backend };
}

export async function deleteMemory(idOrKey: string): Promise<{
  deleted: boolean;
  backend: MemoryBackend;
}> {
  const { facts } = await listMemories();
  const target = idOrKey.trim().toLowerCase();
  const filtered = facts.filter(
    (f) => f.id.toLowerCase() !== target && f.key.toLowerCase() !== target
  );
  if (filtered.length === facts.length) {
    return { deleted: false, backend: getMemoryBackend() };
  }
  const backend = await saveMemories(filtered);
  return { deleted: true, backend };
}

export async function searchMemories(query?: string): Promise<MemoryFact[]> {
  const { facts } = await listMemories();
  if (!query || !query.trim()) return facts;
  const q = query.trim().toLowerCase();
  return facts.filter(
    (f) =>
      f.key.toLowerCase().includes(q) ||
      f.fact.toLowerCase().includes(q) ||
      f.category.toLowerCase().includes(q)
  );
}

export function formatMemoriesForPrompt(facts: MemoryFact[]): string {
  if (facts.length === 0) {
    return 'No long-term user facts stored yet. Proactively use remember_fact whenever the user shares personal details, preferences, channel goals, or ongoing projects.';
  }
  return facts
    .map((f) => `- [${f.category}] ${f.key}: ${f.fact}`)
    .join('\n');
}
