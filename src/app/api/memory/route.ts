import { NextResponse } from 'next/server';
import { deleteMemory, listMemories, upsertMemory } from '@/lib/memory';
import type { MemoryCategory } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const data = await listMemories();
    return NextResponse.json(data);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load memory' },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      key?: string;
      fact?: string;
      category?: MemoryCategory;
    };
    if (!body.key?.trim() || !body.fact?.trim()) {
      return NextResponse.json(
        { error: 'Both "key" and "fact" are required.' },
        { status: 400 }
      );
    }
    const result = await upsertMemory({
      key: body.key,
      fact: body.fact,
      category: body.category,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to save memory' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json(
        { error: 'Query parameter "id" is required.' },
        { status: 400 }
      );
    }
    const result = await deleteMemory(id);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to delete memory' },
      { status: 500 }
    );
  }
}
