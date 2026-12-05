import { NextResponse } from 'next/server';
import { createCalendarEvent, listCalendarEvents } from '@/lib/tools/calendar';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const data = await listCalendarEvents(12);
    return NextResponse.json(data);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load calendar' },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      title?: string;
      startIso?: string;
      endIso?: string;
      description?: string;
      location?: string;
    };
    if (!body.title?.trim() || !body.startIso?.trim()) {
      return NextResponse.json(
        { error: '"title" and "startIso" are required.' },
        { status: 400 }
      );
    }
    const created = await createCalendarEvent({
      title: body.title,
      startIso: body.startIso,
      endIso: body.endIso,
      description: body.description,
      location: body.location,
    });
    return NextResponse.json(created, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to create event' },
      { status: 500 }
    );
  }
}
