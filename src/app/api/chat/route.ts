import { NextResponse } from 'next/server';
import { runUltronBrain, type ChatTurnInput } from '@/lib/gemini';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as ChatTurnInput;
    if (!body.message?.trim() && (!body.attachments || body.attachments.length === 0)) {
      return NextResponse.json(
        { error: 'Message or attachment is required.' },
        { status: 400 }
      );
    }

    const result = await runUltronBrain({
      message: body.message || 'Analyze the attached file(s).',
      history: body.history ?? [],
      attachments: body.attachments ?? [],
      clientContext: body.clientContext,
    });

    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : 'Ultron brain request failed.',
      },
      { status: 500 }
    );
  }
}
