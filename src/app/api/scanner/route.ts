import { NextRequest, NextResponse } from 'next/server';
import { getScannedCoins } from '@/lib/market';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const tf = req.nextUrl.searchParams.get('tf') || '1h';
    const limit = Math.min(36, Math.max(10, Number(req.nextUrl.searchParams.get('limit') || 24)));
    const items = await getScannedCoins(tf, limit);
    return NextResponse.json({ timeframe: tf, total: items.length, items, updatedAt: Date.now() });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to scan market' },
      { status: 502 }
    );
  }
}
