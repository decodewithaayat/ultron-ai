import { promises as fs } from 'fs';
import path from 'path';
import crypto from 'crypto';
import type { CalendarEvent } from '../types';

function getLocalCalendarPath(): string {
  if (process.env.VERCEL === '1') {
    return path.join('/tmp', 'ultron-calendar.json');
  }
  return path.join(process.cwd(), 'data', 'calendar.json');
}

function hasGoogleCalendarConfig(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID &&
      process.env.GOOGLE_CLIENT_SECRET &&
      process.env.GOOGLE_REFRESH_TOKEN
  );
}

async function getGoogleAccessToken(): Promise<string> {
  const body = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!,
    client_secret: process.env.GOOGLE_CLIENT_SECRET!,
    refresh_token: process.env.GOOGLE_REFRESH_TOKEN!,
    grant_type: 'refresh_token',
  });

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
    cache: 'no-store',
  });

  if (!res.ok) {
    throw new Error(`Google OAuth token refresh failed (${res.status})`);
  }

  const data = (await res.json()) as { access_token?: string };
  if (!data.access_token) {
    throw new Error('Google OAuth response missing access_token');
  }
  return data.access_token;
}

async function readLocalEvents(): Promise<CalendarEvent[]> {
  const filePath = getLocalCalendarPath();
  try {
    const raw = await fs.readFile(filePath, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CalendarEvent[]) : [];
  } catch {
    const now = new Date();
    const later = new Date(now.getTime() + 2 * 3600 * 1000);
    const laterEnd = new Date(later.getTime() + 45 * 60 * 1000);
    const seed: CalendarEvent[] = [
      {
        id: 'demo-cal-1',
        title: 'Ultron Daily Strategy & Channel Review',
        start: later.toISOString(),
        end: laterEnd.toISOString(),
        description:
          'Local demo calendar event (configure GOOGLE_CLIENT_ID/SECRET/REFRESH_TOKEN for live Google Calendar sync).',
        location: 'Command Deck',
        source: 'local',
      },
    ];
    await writeLocalEvents(seed);
    return seed;
  }
}

async function writeLocalEvents(events: CalendarEvent[]): Promise<void> {
  const filePath = getLocalCalendarPath();
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, JSON.stringify(events, null, 2), 'utf-8');
}

export async function listCalendarEvents(
  maxResults = 10
): Promise<{ events: CalendarEvent[]; demoMode: boolean }> {
  if (!hasGoogleCalendarConfig()) {
    const events = await readLocalEvents();
    return {
      events: events
        .sort((a, b) => a.start.localeCompare(b.start))
        .slice(0, maxResults),
      demoMode: true,
    };
  }

  const token = await getGoogleAccessToken();
  const calendarId = encodeURIComponent(
    process.env.GOOGLE_CALENDAR_ID || 'primary'
  );
  const timeMin = encodeURIComponent(new Date().toISOString());
  const url = `https://www.googleapis.com/calendar/v3/calendars/${calendarId}/events?timeMin=${timeMin}&singleEvents=true&orderBy=startTime&maxResults=${maxResults}`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  });

  if (!res.ok) {
    throw new Error(`Google Calendar list failed (${res.status})`);
  }

  const json = (await res.json()) as {
    items?: Array<{
      id: string;
      summary?: string;
      description?: string;
      location?: string;
      start?: { dateTime?: string; date?: string };
      end?: { dateTime?: string; date?: string };
    }>;
  };

  const events: CalendarEvent[] = (json.items ?? []).map((item) => ({
    id: item.id,
    title: item.summary || '(Untitled Event)',
    start: item.start?.dateTime || item.start?.date || '',
    end: item.end?.dateTime || item.end?.date || '',
    description: item.description,
    location: item.location,
    source: 'google',
  }));

  return { events, demoMode: false };
}

export async function createCalendarEvent(input: {
  title: string;
  startIso: string;
  endIso?: string;
  description?: string;
  location?: string;
}): Promise<{ event: CalendarEvent; demoMode: boolean }> {
  const startDate = new Date(input.startIso);
  if (Number.isNaN(startDate.getTime())) {
    throw new Error(`Invalid start time: ${input.startIso}`);
  }
  const endDate = input.endIso
    ? new Date(input.endIso)
    : new Date(startDate.getTime() + 60 * 60 * 1000);

  if (!hasGoogleCalendarConfig()) {
    const events = await readLocalEvents();
    const created: CalendarEvent = {
      id: crypto.randomUUID(),
      title: input.title.trim(),
      start: startDate.toISOString(),
      end: endDate.toISOString(),
      description: input.description,
      location: input.location,
      source: 'local',
    };
    events.push(created);
    await writeLocalEvents(events);
    return { event: created, demoMode: true };
  }

  const token = await getGoogleAccessToken();
  const calendarId = encodeURIComponent(
    process.env.GOOGLE_CALENDAR_ID || 'primary'
  );
  const url = `https://www.googleapis.com/calendar/v3/calendars/${calendarId}/events`;

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      summary: input.title.trim(),
      description: input.description,
      location: input.location,
      start: { dateTime: startDate.toISOString() },
      end: { dateTime: endDate.toISOString() },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Google Calendar create failed (${res.status}): ${errText}`);
  }

  const item = (await res.json()) as {
    id: string;
    summary?: string;
    description?: string;
    location?: string;
    start?: { dateTime?: string };
    end?: { dateTime?: string };
  };

  return {
    demoMode: false,
    event: {
      id: item.id,
      title: item.summary || input.title,
      start: item.start?.dateTime || startDate.toISOString(),
      end: item.end?.dateTime || endDate.toISOString(),
      description: item.description,
      location: item.location,
      source: 'google',
    },
  };
}
