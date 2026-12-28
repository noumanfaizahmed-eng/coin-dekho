import { NextRequest, NextResponse } from 'next/server';
import { getLiveCoins } from '@/lib/market';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const q = (req.nextUrl.searchParams.get('q') || '').trim().toLowerCase();
    let coins = await getLiveCoins();
    if (q) {
      coins = coins.filter(
        (c) => c.symbol.toLowerCase().includes(q) || c.name.toLowerCase().includes(q)
      );
    }
    return NextResponse.json({ coins: coins.slice(0, 150), total: coins.length });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load coins' },
      { status: 502 }
    );
  }
}
