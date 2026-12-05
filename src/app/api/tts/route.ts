import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const { text } = (await req.json()) as { text?: string };
    const cleanText = text?.trim();
    if (!cleanText) {
      return NextResponse.json({ error: 'Text is required.' }, { status: 400 });
    }

    const apiKey = process.env.ELEVENLABS_KEY?.trim();
    const voiceId =
      process.env.VOICE_ID?.trim() || 'pNInz6obpgDQGcFmaJgB';

    if (!apiKey) {
      return NextResponse.json(
        {
          fallback: true,
          reason: 'ELEVENLABS_KEY is not configured; using browser speech synthesis.',
        },
        { status: 200 }
      );
    }

    // Keep voice response concise enough for low-latency TTS
    const clipped = cleanText.slice(0, 1800);
    const response = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`,
      {
        method: 'POST',
        headers: {
          'xi-api-key': apiKey,
          'Content-Type': 'application/json',
          Accept: 'audio/mpeg',
        },
        body: JSON.stringify({
          text: clipped,
          model_id: 'eleven_multilingual_v2',
          voice_settings: {
            stability: 0.45,
            similarity_boost: 0.8,
            style: 0.35,
            use_speaker_boost: true,
          },
        }),
      }
    );

    if (!response.ok) {
      const errMsg = await response.text();
      return NextResponse.json(
        {
          fallback: true,
          reason: `ElevenLabs error (${response.status}): ${errMsg.slice(0, 140)}`,
        },
        { status: 200 }
      );
    }

    const audioBuffer = await response.arrayBuffer();
    return new NextResponse(audioBuffer, {
      status: 200,
      headers: {
        'Content-Type': 'audio/mpeg',
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    return NextResponse.json(
      {
        fallback: true,
        reason: err instanceof Error ? err.message : 'TTS request failed',
      },
      { status: 200 }
    );
  }
}
