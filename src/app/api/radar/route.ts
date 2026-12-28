import { NextRequest, NextResponse } from 'next/server';
import { getLiveCoins } from '@/lib/market';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const tf = sp.get('tf') || '24h';
    const filter = sp.get('filter') || 'all';
    const q = (sp.get('q') || '').trim().toLowerCase();

    const coins = await getLiveCoins();
    const changeOf = (c: (typeof coins)[number]) => {
      if (tf === '1m') return c.change1m;
      if (tf === '5m') return c.change5m;
      if (tf === '15m') return c.change15m;
      if (tf === '1h') return c.change1h;
      return c.change24h;
    };

    let rows = coins.map((c) => {
      const chg = changeOf(c);
      const isSurge = chg >= (tf === '24h' ? 8 : 2.0);
      const isDrop = chg <= (tf === '24h' ? -8 : -2.0);
      const isVolSpike = c.volumeRatio >= 2.2;
      const activityType = isSurge
        ? 'surge'
        : isDrop
          ? 'drop'
          : isVolSpike
            ? 'volume_spike'
            : 'normal';
      return { ...c, activeChange: chg, activityType };
    });

    if (filter === 'surge') rows = rows.filter((r) => r.activityType === 'surge' || r.activeChange > 0);
    else if (filter === 'drop') rows = rows.filter((r) => r.activityType === 'drop' || r.activeChange < 0);
    else if (filter === 'volume') rows = rows.filter((r) => r.volumeRatio >= 1.8);
    else if (filter === 'unusual') rows = rows.filter((r) => r.activityType !== 'normal');

    if (q) {
      rows = rows.filter(
        (r) =>
          r.symbol.toLowerCase().includes(q) ||
          r.name.toLowerCase().includes(q) ||
          r.chain.toLowerCase().includes(q)
      );
    }

    rows.sort((a, b) => Math.abs(b.activeChange) - Math.abs(a.activeChange));

    return NextResponse.json({
      timeframe: tf,
      total: rows.length,
      coins: rows.slice(0, 120),
      updatedAt: Date.now(),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load market radar' },
      { status: 502 }
    );
  }
}
