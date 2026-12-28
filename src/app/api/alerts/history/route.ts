import { NextResponse } from 'next/server';
import { clearAlertHistory, getAlertHistory } from '@/lib/db';
import { binanceAlphaUrl } from '@/lib/format';
import { getLiveCoins } from '@/lib/market';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const [rawHistory, coins] = await Promise.all([
      getAlertHistory(100),
      getLiveCoins().catch(() => []),
    ]);
    const coinMap = new Map(coins.map((c) => [c.id, c]));
    const history = rawHistory.map((h) => {
      const c = coinMap.get(h.coinId);
      return {
        ...h,
        logo: c?.logo || '',
        chain: c?.chain || '',
        contractAddress: c?.contractAddress || '',
        binanceUrl: binanceAlphaUrl(c?.chain, c?.contractAddress),
      };
    });
    return NextResponse.json({ history });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load alert history' },
      { status: 500 }
    );
  }
}

export async function DELETE() {
  try {
    await clearAlertHistory();
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to clear alert history' },
      { status: 500 }
    );
  }
}
