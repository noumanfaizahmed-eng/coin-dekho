import { NextRequest, NextResponse } from 'next/server';
import { addWatchlistItem, getWatchlist, removeWatchlistItem, updateWatchlistZones } from '@/lib/db';
import { getLiveCoins } from '@/lib/market';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const [items, coins] = await Promise.all([getWatchlist(), getLiveCoins().catch(() => [])]);
    const byId = new Map(coins.map((c) => [c.id, c]));
    return NextResponse.json({
      items: items.map((it) => ({ ...it, coin: byId.get(it.coinId) })),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load watchlist' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const coinId = String(body.coinId || '').trim();
    if (!coinId) return NextResponse.json({ error: 'coinId required' }, { status: 400 });
    const items = await addWatchlistItem({
      coinId,
      symbol: String(body.symbol || coinId),
      name: String(body.name || coinId),
      chain: String(body.chain || ''),
      logo: String(body.logo || ''),
      entryZone: String(body.entryZone || ''),
      exitZone: String(body.exitZone || ''),
      note: String(body.note || ''),
    });
    return NextResponse.json({ ok: true, items }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to add to watchlist' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const coinId = String(body.coinId || '').trim();
    if (!coinId) return NextResponse.json({ error: 'coinId required' }, { status: 400 });
    const items = await updateWatchlistZones(coinId, {
      entryZone: body.entryZone !== undefined ? String(body.entryZone) : undefined,
      exitZone: body.exitZone !== undefined ? String(body.exitZone) : undefined,
      note: body.note !== undefined ? String(body.note) : undefined,
    });
    return NextResponse.json({ ok: true, items });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to update watchlist' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const coinId = String(req.nextUrl.searchParams.get('coinId') || '').trim();
    if (!coinId) return NextResponse.json({ error: 'coinId required' }, { status: 400 });
    const items = await removeWatchlistItem(coinId);
    return NextResponse.json({ ok: true, items });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to remove from watchlist' },
      { status: 500 }
    );
  }
}
