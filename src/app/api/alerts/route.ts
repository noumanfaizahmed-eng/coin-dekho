import { NextRequest, NextResponse } from 'next/server';
import { createAlert, deleteAlert, getAlerts, updateAlert } from '@/lib/db';
import { binanceAlphaUrl } from '@/lib/format';
import { evaluatePersonalAlerts, getLiveCoins } from '@/lib/market';
import type { AlertChannel, AlertCondition, AlertMode, AlertPriority } from '@/lib/types';

export const dynamic = 'force-dynamic';

const VALID_CONDITIONS = new Set<AlertCondition>([
  'price_above',
  'price_below',
  'pct_up',
  'pct_down',
  'volume_spike',
  'new_listing',
  'delisting',
  'whale_order',
  'rsi_above',
  'rsi_below',
  'ema_cross_up',
  'ema_cross_down',
  'macd_cross_up',
  'macd_cross_down',
]);

const NO_THRESHOLD_CONDITIONS = new Set<AlertCondition>([
  'new_listing',
  'delisting',
  'ema_cross_up',
  'ema_cross_down',
  'macd_cross_up',
  'macd_cross_down',
]);

export async function GET(req: NextRequest) {
  try {
    if (req.nextUrl.searchParams.get('evaluate') === '1') {
      await evaluatePersonalAlerts();
    }
    const [rawAlerts, coins] = await Promise.all([
      getAlerts(),
      getLiveCoins().catch(() => []),
    ]);
    const coinMap = new Map(coins.map((c) => [c.id, c]));
    const alerts = rawAlerts.map((a) => {
      const c = coinMap.get(a.coinId);
      const currentPrice = c?.price || 0;
      const distancePct =
        currentPrice > 0 && a.threshold > 0 && (a.conditionType === 'price_above' || a.conditionType === 'price_below')
          ? Number((((a.threshold - currentPrice) / currentPrice) * 100).toFixed(2))
          : null;
      return {
        ...a,
        logo: c?.logo || '',
        chain: c?.chain || '',
        contractAddress: c?.contractAddress || '',
        binanceUrl: binanceAlphaUrl(c?.chain, c?.contractAddress),
        currentPrice,
        distancePct,
      };
    });
    return NextResponse.json({ alerts });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load alerts' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const coinId = String(body.coinId || '').trim();
    const conditionType = String(body.conditionType || '') as AlertCondition;
    const rawThreshold = Number(body.threshold ?? 0);
    const threshold = NO_THRESHOLD_CONDITIONS.has(conditionType) ? rawThreshold : rawThreshold;

    if (!coinId || !VALID_CONDITIONS.has(conditionType)) {
      return NextResponse.json({ error: 'Valid coin and condition type are required' }, { status: 400 });
    }
    if (!NO_THRESHOLD_CONDITIONS.has(conditionType) && (!Number.isFinite(threshold) || threshold <= 0)) {
      return NextResponse.json({ error: 'A positive threshold value is required' }, { status: 400 });
    }

    const alert = await createAlert({
      coinId,
      symbol: String(body.symbol || (coinId === 'ALL' ? 'ALL' : coinId)),
      name: String(body.name || (coinId === 'ALL' ? 'All Alpha Listings' : body.symbol || coinId)),
      exchange: String(body.exchange || 'Binance Alpha'),
      conditionType,
      threshold: Number.isFinite(threshold) ? threshold : 0,
      timeframe: String(body.timeframe || '1h'),
      mode: (body.mode === 'once' ? 'once' : 'recurring') as AlertMode,
      cooldownMinutes: Number(body.cooldownMinutes || 15),
      note: String(body.note || ''),
      priority: (['low', 'normal', 'critical'].includes(String(body.priority)) ? body.priority : 'normal') as AlertPriority,
      channels: Array.isArray(body.channels) ? (body.channels as AlertChannel[]) : ['browser', 'telegram'],
    });

    await evaluatePersonalAlerts().catch(() => {});
    return NextResponse.json({ ok: true, alert }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to create alert' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const id = Number(body.id);
    if (!Number.isFinite(id) || id <= 0) {
      return NextResponse.json({ error: 'Valid alert id required' }, { status: 400 });
    }
    const patch: Parameters<typeof updateAlert>[1] = {};
    if (body.enabled !== undefined) patch.enabled = Boolean(body.enabled);
    if (body.conditionType && VALID_CONDITIONS.has(body.conditionType)) patch.conditionType = body.conditionType;
    if (body.threshold !== undefined && Number.isFinite(Number(body.threshold))) patch.threshold = Number(body.threshold);
    if (body.timeframe !== undefined) patch.timeframe = String(body.timeframe);
    if (body.mode === 'once' || body.mode === 'recurring') patch.mode = body.mode;
    if (body.cooldownMinutes !== undefined) patch.cooldownMinutes = Number(body.cooldownMinutes);
    if (body.note !== undefined) patch.note = String(body.note);
    if (body.priority === 'low' || body.priority === 'normal' || body.priority === 'critical') patch.priority = body.priority;
    if (Array.isArray(body.channels)) patch.channels = body.channels as AlertChannel[];

    const updated = await updateAlert(id, patch);
    if (!updated) return NextResponse.json({ error: 'Alert not found' }, { status: 404 });
    return NextResponse.json({ ok: true, alert: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to update alert' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const id = Number(req.nextUrl.searchParams.get('id'));
    if (!Number.isFinite(id) || id <= 0) {
      return NextResponse.json({ error: 'Valid alert id required' }, { status: 400 });
    }
    const ok = await deleteAlert(id);
    if (!ok) return NextResponse.json({ error: 'Alert not found' }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to delete alert' },
      { status: 500 }
    );
  }
}
