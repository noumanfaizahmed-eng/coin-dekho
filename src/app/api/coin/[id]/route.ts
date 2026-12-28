import { NextRequest, NextResponse } from 'next/server';
import { getWatchlist } from '@/lib/db';
import { computeTechnicals, detectConsolidation } from '@/lib/indicators';
import { getCoinKlines, getLiveCoins } from '@/lib/market';

export const dynamic = 'force-dynamic';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const coinId = decodeURIComponent(id);
    const interval = req.nextUrl.searchParams.get('tf') || '1h';

    const [coins, klines, wl] = await Promise.all([
      getLiveCoins(),
      getCoinKlines(coinId, interval, 210),
      getWatchlist(),
    ]);

    const coin = coins.find(
      (c) => c.id === coinId || c.symbol.toLowerCase() === coinId.toLowerCase()
    );
    if (!coin) {
      return NextResponse.json({ error: 'Coin not found' }, { status: 404 });
    }

    const technicals = computeTechnicals(klines);
    const consolidation = detectConsolidation(klines, interval);
    const isWatched = wl.some((w) => w.coinId === coin.id);

    return NextResponse.json({
      coin,
      klines,
      technicals,
      consolidation,
      isWatched,
      timeframe: interval,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load coin details' },
      { status: 502 }
    );
  }
}
