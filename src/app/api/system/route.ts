import { NextResponse } from 'next/server';
import {
  buildAutonomousWorkflow,
  launchLocalAppOrUrl,
  runJunkCleaner,
  searchLocalFiles,
} from '@/lib/tools/system';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      action: 'scan_junk' | 'clean_junk' | 'search_files' | 'launch' | 'workflow';
      query?: string;
      targetType?: 'url' | 'app' | 'file';
      target?: string;
      command?: string;
    };

    switch (body.action) {
      case 'scan_junk':
        return NextResponse.json(await runJunkCleaner('scan'));
      case 'clean_junk':
        return NextResponse.json(await runJunkCleaner('clean'));
      case 'search_files':
        return NextResponse.json(await searchLocalFiles(body.query || ''));
      case 'launch':
        return NextResponse.json(
          await launchLocalAppOrUrl({
            targetType: body.targetType || 'url',
            target: body.target || '',
          })
        );
      case 'workflow':
        return NextResponse.json(
          await buildAutonomousWorkflow(body.command || '')
        );
      default:
        return NextResponse.json(
          { error: 'Unknown system action.' },
          { status: 400 }
        );
    }
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'System action failed' },
      { status: 500 }
    );
  }
}
