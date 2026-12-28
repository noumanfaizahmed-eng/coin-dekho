import crypto from 'node:crypto';
import {
  getAlerts,
  getSettings,
  logDiagnostic,
  markAlertTriggered,
  recordAlertHistory,
  saveMarketActivity,
  syncKnownTokens,
} from './db';
import { dispatchAlertChannels, isQuietHoursActive } from './dispatcher';
import { emitLiveEvent } from './events';
import { binanceAlphaUrl, fmtCompactUsd, fmtPrice } from './format';
import { calcEMA, calcMACD, computeTechnicals, detectConsolidation } from './indicators';
import type { Coin, EngineStatus, Kline, RadarEvent, ScannedCoin } from './types';

const DEFAULT_BASE_URL = 'https://www.binance.com';
const TOKEN_LIST_PATH = '/bapi/defi/v1/public/wallet-direct/buw/wallet/cex/alpha/all/token/list';
const EXCHANGE_INFO_PATH = '/bapi/defi/v1/public/alpha-trade/get-exchange-info';
const KLINES_PATH = '/bapi/defi/v1/public/alpha-trade/klines';

interface SnapshotPoint {
  ts: number;
  price: number;
  volume24h: number;
}

declare global {
  // eslint-disable-next-line no-var
  var __crCoinsCache: { coins: Coin[]; fetchedAt: number } | undefined;
  // eslint-disable-next-line no-var
  var __crPairMap: { map: Map<string, string>; fetchedAt: number } | undefined;
  // eslint-disable-next-line no-var
  var __crKlinesCache: Map<string, { klines: Kline[]; fetchedAt: number }> | undefined;
  // eslint-disable-next-line no-var
  var __crSnapshots: Map<string, SnapshotPoint[]> | undefined;
  // eslint-disable-next-line no-var
  var __crScanCache: Map<string, { items: ScannedCoin[]; fetchedAt: number }> | undefined;
  // eslint-disable-next-line no-var
  var __crEventCooldown: Map<string, number> | undefined;
  // eslint-disable-next-line no-var
  var __crAlertEvalAt: number | undefined;
  // eslint-disable-next-line no-var
  var __crRecentAlertTimes: number[] | undefined;
  // eslint-disable-next-line no-var
  var __crEngineStatus: EngineStatus | undefined;
}

export function getEngineStatus(): EngineStatus {
  if (!global.__crEngineStatus) {
    global.__crEngineStatus = {
      status: 'reconnecting',
      lastSyncAt: null,
      lastPingMs: null,
      reconnectAttempts: 0,
      activeSince: Date.now(),
      trackedCoins: 0,
      lastError: null,
      nextPollMs: 20_000,
    };
  }
  return global.__crEngineStatus;
}

function num(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function getSnapshotsMap(): Map<string, SnapshotPoint[]> {
  if (!global.__crSnapshots) global.__crSnapshots = new Map();
  return global.__crSnapshots;
}

function getKlinesCache(): Map<string, { klines: Kline[]; fetchedAt: number }> {
  if (!global.__crKlinesCache) global.__crKlinesCache = new Map();
  return global.__crKlinesCache;
}

function getScanCache(): Map<string, { items: ScannedCoin[]; fetchedAt: number }> {
  if (!global.__crScanCache) global.__crScanCache = new Map();
  return global.__crScanCache;
}

function getEventCooldown(): Map<string, number> {
  if (!global.__crEventCooldown) global.__crEventCooldown = new Map();
  return global.__crEventCooldown;
}

function getBaseUrl(custom?: string): string {
  const trimmed = (custom || '').trim().replace(/\/+$/, '');
  if (trimmed && /^https?:\/\//.test(trimmed)) return trimmed;
  return process.env.BINANCE_API_BASE_URL || DEFAULT_BASE_URL;
}

function findRefPrice(arr: SnapshotPoint[], now: number, windowMs: number): SnapshotPoint | null {
  if (arr.length < 2) return null;
  const target = now - windowMs;
  for (let i = arr.length - 2; i >= 0; i--) {
    if (arr[i].ts <= target) return arr[i];
  }
  return arr[0];
}

async function fetchPairMap(baseUrl: string): Promise<Map<string, string>> {
  const now = Date.now();
  if (global.__crPairMap && now - global.__crPairMap.fetchedAt < 10 * 60_000) {
    return global.__crPairMap.map;
  }
  const map = new Map<string, string>();
  try {
    const res = await fetch(`${baseUrl}${EXCHANGE_INFO_PATH}`, { cache: 'no-store' });
    if (!res.ok) {
      logDiagnostic(
        res.status === 429 || res.status === 451 ? 'warn' : 'error',
        'exchange-info',
        `HTTP ${res.status} fetching exchange info`,
        res.status
      );
      return global.__crPairMap?.map || map;
    }
    const json = await res.json();
    const symbols = json?.data?.symbols || [];
    for (const s of symbols) {
      if (!s?.baseAsset || !s?.symbol) continue;
      const existing = map.get(s.baseAsset);
      if (!existing || s.quoteAsset === 'USDT') {
        map.set(s.baseAsset, s.symbol);
      }
    }
    global.__crPairMap = { map, fetchedAt: now };
  } catch (err) {
    logDiagnostic('error', 'exchange-info', err instanceof Error ? err.message : 'Fetch error');
  }
  return global.__crPairMap?.map || map;
}

export async function getLiveCoins(forceRefresh = false): Promise<Coin[]> {
  const now = Date.now();
  if (!forceRefresh && global.__crCoinsCache && now - global.__crCoinsCache.fetchedAt < 15_000) {
    return global.__crCoinsCache.coins;
  }

  const settings = await getSettings();
  if (!settings.exchangeAlphaEnabled && global.__crCoinsCache) {
    return global.__crCoinsCache.coins;
  }

  const baseUrl = getBaseUrl(settings.customApiBaseUrl);
  const start = Date.now();
  const status = getEngineStatus();

  let res: Response;
  try {
    res = await fetch(`${baseUrl}${TOKEN_LIST_PATH}`, {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Network error';
    status.status = global.__crCoinsCache ? 'degraded' : 'reconnecting';
    status.lastError = msg;
    status.reconnectAttempts += 1;
    logDiagnostic('error', 'binance-alpha', `Network error: ${msg}`);
    emitLiveEvent('status', status);
    if (global.__crCoinsCache) return global.__crCoinsCache.coins;
    throw new Error(`Market API error: ${msg}`);
  }

  const pingMs = Date.now() - start;

  if (!res.ok) {
    const code = res.status;
    const hint =
      code === 451
        ? 'Geo-blocked (HTTP 451). Configure a custom API proxy URL in Settings -> Data & Exchanges.'
        : code === 429
          ? 'Rate limited (HTTP 429). Backing off automatically.'
          : `Market API returned HTTP ${code}`;
    status.status = 'degraded';
    status.lastError = hint;
    status.lastPingMs = pingMs;
    status.reconnectAttempts += 1;
    logDiagnostic(code === 429 || code === 451 ? 'warn' : 'error', 'binance-alpha', hint, code);
    emitLiveEvent('status', status);
    if (global.__crCoinsCache) return global.__crCoinsCache.coins;
    throw new Error(hint);
  }

  const json = await res.json();
  const rawList = Array.isArray(json?.data) ? json.data : [];
  const snapshots = getSnapshotsMap();
  const cooldowns = getEventCooldown();
  const newEvents: RadarEvent[] = [];
  const coins: Coin[] = [];

  for (const r of rawList) {
    if (!r?.alphaId || r.offline) continue;
    const price = num(r.price);
    if (price <= 0) continue;

    const id = String(r.alphaId);
    const vol24 = num(r.volume24h);
    const liq = num(r.liquidity);
    const pc24 = num(r.percentChange24h);

    let arr = snapshots.get(id);
    if (!arr) {
      arr = [];
      snapshots.set(id, arr);
    }
    const lastPt = arr[arr.length - 1];
    if (!lastPt || now - lastPt.ts >= 15_000) {
      arr.push({ ts: now, price, volume24h: vol24 });
      const cutoff = now - 2 * 60 * 60_000;
      while (arr.length > 0 && arr[0].ts < cutoff) arr.shift();
    }

    const r1 = findRefPrice(arr, now, 60_000);
    const r5 = findRefPrice(arr, now, 5 * 60_000);
    const r15 = findRefPrice(arr, now, 15 * 60_000);
    const r60 = findRefPrice(arr, now, 60 * 60_000);
    const pct = (p: number, ref: SnapshotPoint | null) =>
      ref && ref.price > 0 ? Number((((p - ref.price) / ref.price) * 100).toFixed(2)) : 0;

    const change1m = pct(price, r1);
    const change5m = pct(price, r5);
    const change15m = pct(price, r15);
    const change1h = pct(price, r60);

    // Build compact sparkline (up to 16 points, or synthetic open->low/high->close from 24h range if just started)
    let sparkline: number[];
    if (arr.length >= 4) {
      sparkline = arr.slice(-16).map((p) => p.price);
    } else {
      const high = num(r.priceHigh24h, price);
      const low = num(r.priceLow24h, price);
      const openApprox = pc24 !== 0 ? price / (1 + pc24 / 100) : price;
      sparkline = [openApprox, (openApprox + low) / 2, pc24 >= 0 ? low : high, pc24 >= 0 ? high : low, price];
    }

    let volumeRatio = 1;
    let deltaUsd5m = 0;
    if (r5 && vol24 > r5.volume24h && now - r5.ts >= 60_000) {
      const mins = (now - r5.ts) / 60_000;
      deltaUsd5m = vol24 - r5.volume24h;
      const deltaPerMin = deltaUsd5m / mins;
      const baselinePerMin = Math.max(vol24 / 1440, 200);
      volumeRatio = Number((deltaPerMin / baselinePerMin).toFixed(2));
    } else if (liq > 0 && vol24 > 0) {
      volumeRatio = Number(Math.min(12, Math.max(0.5, vol24 / Math.max(liq * 0.8, 10_000))).toFixed(2));
    }

    const coin: Coin = {
      id,
      symbol: String(r.symbol || id),
      name: String(r.name || r.symbol || id),
      exchange: 'Binance Alpha',
      chain: String(r.chainName || ''),
      contractAddress: String(r.contractAddress || ''),
      quoteAsset: 'USDT',
      logo: String(r.iconUrl || ''),
      price,
      change24h: Number(pc24.toFixed(2)),
      change1m,
      change5m,
      change15m,
      change1h,
      volume24h: vol24,
      liquidity: liq,
      marketCap: num(r.marketCap),
      high24h: num(r.priceHigh24h),
      low24h: num(r.priceLow24h),
      holders: num(r.holders),
      volumeRatio,
      sparkline,
      updatedAt: now,
    };
    coins.push(coin);

    const emitEvent = (
      eventType: RadarEvent['eventType'],
      chg: number,
      tf: string,
      detail: string
    ) => {
      const cdKey = `${id}:${eventType}`;
      if (now - (cooldowns.get(cdKey) || 0) < 10 * 60_000) return;
      cooldowns.set(cdKey, now);
      const ev: RadarEvent = {
        id: crypto.randomUUID(),
        coinId: id,
        symbol: coin.symbol,
        name: coin.name,
        logo: coin.logo,
        chain: coin.chain,
        contractAddress: coin.contractAddress,
        binanceUrl: binanceAlphaUrl(coin.chain, coin.contractAddress),
        eventType,
        changePct: Number(chg.toFixed(2)),
        volumeRatio,
        price,
        detail,
        timeframe: tf,
        timestamp: now,
      };
      newEvents.push(ev);
    };

    if (vol24 >= 50_000) {
      if (deltaUsd5m >= 250_000) {
        emitEvent('whale_order', change5m, '5m', `Large turnover spike: ${fmtCompactUsd(deltaUsd5m)} in 5m`);
      } else if (change5m >= 3.5) {
        emitEvent('price_surge', change5m, '5m', `${coin.symbol} jumped +${change5m.toFixed(2)}% in 5m`);
      } else if (change5m <= -3.5) {
        emitEvent('price_drop', change5m, '5m', `${coin.symbol} dropped ${change5m.toFixed(2)}% in 5m`);
      } else if (volumeRatio >= 3.2 && Math.abs(change15m) >= 1.2) {
        emitEvent('volume_spike', change15m, '15m', `Volume running ${volumeRatio.toFixed(1)}× above baseline`);
      } else if (Math.abs(pc24) >= 18) {
        emitEvent(
          pc24 > 0 ? 'price_surge' : 'price_drop',
          pc24,
          '24h',
          `${coin.symbol} moved ${pc24 >= 0 ? '+' : ''}${pc24.toFixed(1)}% in 24h (${fmtCompactUsd(vol24)} vol)`
        );
      }
    }
  }

  coins.sort((a, b) => b.volume24h - a.volume24h);
  global.__crCoinsCache = { coins, fetchedAt: now };

  // Update engine status
  status.status = 'connected';
  status.lastSyncAt = now;
  status.lastPingMs = pingMs;
  status.reconnectAttempts = 0;
  status.trackedCoins = coins.length;
  status.lastError = null;
  status.nextPollMs = Math.max(5, settings.pollingIntervalSec || 20) * 1000;
  emitLiveEvent('status', status);

  // Detect real new listings / delistings via SQLite known_tokens diff
  const { newListings, delisted } = syncKnownTokens(
    coins.map((c) => ({
      id: c.id,
      symbol: c.symbol,
      name: c.name,
      chain: c.chain,
      contractAddress: c.contractAddress,
      logo: c.logo,
    }))
  );

  for (const t of newListings) {
    const ev: RadarEvent = {
      id: crypto.randomUUID(),
      coinId: t.id,
      symbol: t.symbol,
      name: t.name,
      logo: t.logo,
      chain: t.chain,
      contractAddress: t.contractAddress,
      binanceUrl: binanceAlphaUrl(t.chain, t.contractAddress),
      eventType: 'new_listing',
      changePct: 0,
      volumeRatio: 1,
      price: coins.find((c) => c.id === t.id)?.price || 0,
      detail: `NEW LISTING detected on Binance Alpha: ${t.symbol} (${t.chain || 'Multi-chain'})`,
      timeframe: 'live',
      timestamp: now,
    };
    newEvents.push(ev);
    logDiagnostic('info', 'listings', `New listing detected: ${t.symbol} (${t.id})`);
  }

  for (const t of delisted) {
    const ev: RadarEvent = {
      id: crypto.randomUUID(),
      coinId: t.id,
      symbol: t.symbol,
      name: t.name,
      logo: t.logo,
      chain: t.chain,
      contractAddress: t.contractAddress,
      binanceUrl: binanceAlphaUrl(t.chain, t.contractAddress),
      eventType: 'delisting',
      changePct: 0,
      volumeRatio: 1,
      price: 0,
      detail: `DELISTING / OFFLINE detected on Binance Alpha: ${t.symbol}`,
      timeframe: 'live',
      timestamp: now,
    };
    newEvents.push(ev);
    logDiagnostic('warn', 'listings', `Token removed/offline: ${t.symbol} (${t.id})`);
  }

  if (newEvents.length > 0) {
    saveMarketActivity(newEvents).catch(() => {});
    for (const ev of newEvents.slice(0, 5)) {
      emitLiveEvent('radar', ev);
    }
  }

  emitLiveEvent('tick', { count: coins.length, ts: now, pingMs });

  // Evaluate personal alerts
  if (forceRefresh || !global.__crAlertEvalAt || now - global.__crAlertEvalAt >= 15_000) {
    global.__crAlertEvalAt = now;
    evaluatePersonalAlerts(coins, newListings, delisted).catch(() => {});
  }

  return coins;
}

export async function getCoinKlines(coinId: string, interval = '1h', limit = 120): Promise<Kline[]> {
  const validIntervals = new Set(['1m', '5m', '15m', '1h', '4h', '1d']);
  const tf = validIntervals.has(interval) ? interval : '1h';
  const cacheKey = `${coinId}:${tf}:${limit}`;
  const cache = getKlinesCache();
  const now = Date.now();
  const hit = cache.get(cacheKey);
  if (hit && now - hit.fetchedAt < 45_000) return hit.klines;

  const settings = await getSettings();
  const baseUrl = getBaseUrl(settings.customApiBaseUrl);
  const pairMap = await fetchPairMap(baseUrl);
  const pair = pairMap.get(coinId) || `${coinId}USDT`;
  const url = `${baseUrl}${KLINES_PATH}?symbol=${encodeURIComponent(pair)}&interval=${encodeURIComponent(tf)}&limit=${Math.min(250, Math.max(20, limit))}`;
  try {
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) {
      if (res.status === 429 || res.status === 451) {
        logDiagnostic('warn', 'klines', `HTTP ${res.status} for ${coinId} (${tf})`, res.status);
      }
      return hit?.klines || [];
    }
    const json = await res.json();
    const rows = Array.isArray(json?.data) ? json.data : [];
    const klines: Kline[] = rows
      .map((r: unknown[]) => ({
        time: Math.floor(Number(r[0]) / 1000),
        open: num(r[1]),
        high: num(r[2]),
        low: num(r[3]),
        close: num(r[4]),
        volume: num(r[5]),
      }))
      .filter((k: Kline) => k.time > 0 && k.close > 0);

    if (klines.length > 0) cache.set(cacheKey, { klines, fetchedAt: now });
    return klines;
  } catch (err) {
    logDiagnostic('error', 'klines', err instanceof Error ? err.message : 'Kline fetch error');
    return hit?.klines || [];
  }
}

export async function getScannedCoins(timeframe = '1h', limit = 24): Promise<ScannedCoin[]> {
  const validTf = ['15m', '1h', '4h', '1d'].includes(timeframe) ? timeframe : '1h';
  const cache = getScanCache();
  const now = Date.now();
  const hit = cache.get(validTf);
  if (hit && now - hit.fetchedAt < 65_000) return hit.items;

  const coins = await getLiveCoins();
  const targets = coins.filter((c) => c.volume24h >= 50_000).slice(0, limit);
  const results: ScannedCoin[] = [];

  for (let i = 0; i < targets.length; i += 6) {
    const batch = targets.slice(i, i + 6);
    const settled = await Promise.allSettled(
      batch.map(async (coin) => {
        const klines = await getCoinKlines(coin.id, validTf, 210);
        if (klines.length < 15) return null;
        return {
          ...coin,
          timeframe: validTf,
          technicals: computeTechnicals(klines),
          consolidation: detectConsolidation(klines, validTf),
        } satisfies ScannedCoin;
      })
    );
    for (const r of settled) {
      if (r.status === 'fulfilled' && r.value) results.push(r.value);
    }
  }

  if (results.length > 0) cache.set(validTf, { items: results, fetchedAt: now });
  return results.length > 0 ? results : hit?.items || [];
}

function checkRateLimit(maxPerMin: number): boolean {
  const now = Date.now();
  if (!global.__crRecentAlertTimes) global.__crRecentAlertTimes = [];
  global.__crRecentAlertTimes = global.__crRecentAlertTimes.filter((t) => now - t < 60_000);
  if (global.__crRecentAlertTimes.length >= maxPerMin) return false;
  global.__crRecentAlertTimes.push(now);
  return true;
}

export async function evaluatePersonalAlerts(
  coinsInput?: Coin[],
  newListings: Array<{ id: string; symbol: string; name: string; chain: string; contractAddress: string; logo: string }> = [],
  delisted: Array<{ id: string; symbol: string; name: string; chain: string; contractAddress: string; logo: string }> = []
): Promise<number> {
  const alerts = await getAlerts();
  const active = alerts.filter((a) => a.enabled);
  if (!active.length) return 0;

  const settings = await getSettings();
  const coins = coinsInput || (await getLiveCoins());
  const byId = new Map(coins.map((c) => [c.id, c]));
  const quiet = isQuietHoursActive(settings);
  const now = Date.now();
  let triggeredCount = 0;

  for (const alert of active) {
    // Handle global listing / delisting alerts
    if (alert.conditionType === 'new_listing' && newListings.length > 0) {
      for (const t of newListings) {
        if (alert.coinId !== 'ALL' && alert.coinId !== t.id) continue;
        if (!checkRateLimit(settings.maxAlertsPerMinute || 10)) break;
        const msg = `New listing on Binance Alpha: ${t.symbol} (${t.chain || 'Multi-chain'})`;
        const c = byId.get(t.id);
        const dispatch = quiet
          ? { deliveryStatus: 'local' as const }
          : await dispatchAlertChannels(
              alert.channels,
              {
                title: `${settings.appName} New Listing`,
                symbol: t.symbol,
                coinName: t.name,
                message: msg,
                price: c?.price || 0,
                change24h: c?.change24h,
                priority: alert.priority,
                chain: t.chain,
                contractAddress: t.contractAddress,
                logo: t.logo,
                note: alert.note,
                dedupeKey: `alert:${alert.id}:${t.id}`,
                cooldownMs: 60 * 60_000,
              },
              settings
            );
        await markAlertTriggered(alert.id, now, alert.mode === 'once' || settings.autoDisableAfterTrigger);
        const rec = await recordAlertHistory({
          alertId: alert.id,
          coinId: t.id,
          symbol: t.symbol,
          name: t.name,
          exchange: alert.exchange,
          conditionType: alert.conditionType,
          message: msg,
          triggerPrice: c?.price || 0,
          priority: alert.priority,
          channels: alert.channels,
          deliveryStatus: dispatch.deliveryStatus,
          telegramSent: Boolean(dispatch.telegram?.ok),
          discordSent: Boolean(dispatch.discord?.ok),
          webhookSent: Boolean(dispatch.webhook?.ok),
          emailSent: Boolean(dispatch.email?.ok),
        });
        emitLiveEvent('alert', { ...rec, logo: t.logo, chain: t.chain, contractAddress: t.contractAddress, binanceUrl: binanceAlphaUrl(t.chain, t.contractAddress) });
        triggeredCount++;
      }
      continue;
    }

    if (alert.conditionType === 'delisting' && delisted.length > 0) {
      for (const t of delisted) {
        if (alert.coinId !== 'ALL' && alert.coinId !== t.id) continue;
        if (!checkRateLimit(settings.maxAlertsPerMinute || 10)) break;
        const msg = `Delisting / offline on Binance Alpha: ${t.symbol}`;
        const dispatch = quiet
          ? { deliveryStatus: 'local' as const }
          : await dispatchAlertChannels(
              alert.channels,
              {
                title: `${settings.appName} Delisting`,
                symbol: t.symbol,
                coinName: t.name,
                message: msg,
                price: 0,
                priority: alert.priority,
                chain: t.chain,
                contractAddress: t.contractAddress,
                logo: t.logo,
                note: alert.note,
                dedupeKey: `alert:${alert.id}:${t.id}`,
                cooldownMs: 60 * 60_000,
              },
              settings
            );
        await markAlertTriggered(alert.id, now, alert.mode === 'once' || settings.autoDisableAfterTrigger);
        const rec = await recordAlertHistory({
          alertId: alert.id,
          coinId: t.id,
          symbol: t.symbol,
          name: t.name,
          exchange: alert.exchange,
          conditionType: alert.conditionType,
          message: msg,
          triggerPrice: 0,
          priority: alert.priority,
          channels: alert.channels,
          deliveryStatus: dispatch.deliveryStatus,
          telegramSent: Boolean(dispatch.telegram?.ok),
          discordSent: Boolean(dispatch.discord?.ok),
          webhookSent: Boolean(dispatch.webhook?.ok),
          emailSent: Boolean(dispatch.email?.ok),
        });
        emitLiveEvent('alert', { ...rec, logo: t.logo, chain: t.chain, contractAddress: t.contractAddress, binanceUrl: binanceAlphaUrl(t.chain, t.contractAddress) });
        triggeredCount++;
      }
      continue;
    }

    const coin = byId.get(alert.coinId);
    if (!coin) continue;

    const cdMs = Math.max(1, alert.cooldownMinutes || settings.defaultCooldownMinutes || 15) * 60_000;
    if (alert.lastTriggeredAt && now - alert.lastTriggeredAt < cdMs) continue;

    let hit = false;
    let message = '';

    if (alert.conditionType === 'price_above' && coin.price >= alert.threshold) {
      hit = true;
      message = `${coin.symbol} crossed above ${fmtPrice(alert.threshold)} (now ${fmtPrice(coin.price)})`;
    } else if (alert.conditionType === 'price_below' && coin.price <= alert.threshold) {
      hit = true;
      message = `${coin.symbol} crossed below ${fmtPrice(alert.threshold)} (now ${fmtPrice(coin.price)})`;
    } else if (alert.conditionType === 'pct_up') {
      const chg = alert.timeframe === '5m' ? coin.change5m : alert.timeframe === '15m' ? coin.change15m : alert.timeframe === '1h' ? coin.change1h : coin.change24h;
      if (chg >= alert.threshold) {
        hit = true;
        message = `${coin.symbol} rose +${chg.toFixed(2)}% (${alert.timeframe}, target +${alert.threshold}%)`;
      }
    } else if (alert.conditionType === 'pct_down') {
      const chg = alert.timeframe === '5m' ? coin.change5m : alert.timeframe === '15m' ? coin.change15m : alert.timeframe === '1h' ? coin.change1h : coin.change24h;
      if (chg <= -Math.abs(alert.threshold)) {
        hit = true;
        message = `${coin.symbol} dropped ${chg.toFixed(2)}% (${alert.timeframe}, target -${Math.abs(alert.threshold)}%)`;
      }
    } else if (alert.conditionType === 'volume_spike' && coin.volumeRatio >= alert.threshold) {
      hit = true;
      message = `${coin.symbol} volume spiked ${coin.volumeRatio.toFixed(2)}× (target ${alert.threshold}×)`;
    } else if (alert.conditionType === 'whale_order' && coin.volume24h >= alert.threshold && coin.volumeRatio >= 2.5) {
      hit = true;
      message = `${coin.symbol} large volume surge: ${fmtCompactUsd(coin.volume24h)} 24h (${coin.volumeRatio.toFixed(1)}× baseline)`;
    } else if (
      alert.conditionType === 'rsi_above' ||
      alert.conditionType === 'rsi_below' ||
      alert.conditionType === 'ema_cross_up' ||
      alert.conditionType === 'ema_cross_down' ||
      alert.conditionType === 'macd_cross_up' ||
      alert.conditionType === 'macd_cross_down'
    ) {
      const klines = await getCoinKlines(coin.id, alert.timeframe || '1h', 120);
      if (klines.length >= 30) {
        if (alert.conditionType === 'rsi_above' || alert.conditionType === 'rsi_below') {
          const tech = computeTechnicals(klines);
          if (alert.conditionType === 'rsi_above' && tech.rsi !== null && tech.rsi >= alert.threshold) {
            hit = true;
            message = `${coin.symbol} RSI(${alert.timeframe}) reached ${tech.rsi} (≥ ${alert.threshold})`;
          } else if (alert.conditionType === 'rsi_below' && tech.rsi !== null && tech.rsi <= alert.threshold) {
            hit = true;
            message = `${coin.symbol} RSI(${alert.timeframe}) dropped to ${tech.rsi} (≤ ${alert.threshold})`;
          }
        } else if (alert.conditionType === 'ema_cross_up' || alert.conditionType === 'ema_cross_down') {
          const closes = klines.map((k) => k.close);
          const fastP = alert.threshold === 50 ? 50 : 9;
          const slowP = alert.threshold === 50 ? 200 : 21;
          if (closes.length >= slowP + 2) {
            const emaF = calcEMA(closes, fastP);
            const emaS = calcEMA(closes, slowP);
            const i = closes.length - 1;
            const p = i - 1;
            if (emaF[i] !== null && emaS[i] !== null && emaF[p] !== null && emaS[p] !== null) {
              if (alert.conditionType === 'ema_cross_up' && emaF[p]! <= emaS[p]! && emaF[i]! > emaS[i]!) {
                hit = true;
                message = `${coin.symbol} bullish EMA ${fastP}/${slowP} crossover (${alert.timeframe})`;
              } else if (alert.conditionType === 'ema_cross_down' && emaF[p]! >= emaS[p]! && emaF[i]! < emaS[i]!) {
                hit = true;
                message = `${coin.symbol} bearish EMA ${fastP}/${slowP} crossover (${alert.timeframe})`;
              }
            }
          }
        } else if (alert.conditionType === 'macd_cross_up' || alert.conditionType === 'macd_cross_down') {
          const closes = klines.map((k) => k.close);
          const cur = calcMACD(closes);
          const prev = calcMACD(closes.slice(0, -1));
          if (cur.histogram !== null && prev.histogram !== null) {
            if (alert.conditionType === 'macd_cross_up' && prev.histogram <= 0 && cur.histogram > 0) {
              hit = true;
              message = `${coin.symbol} bullish MACD signal crossover (${alert.timeframe})`;
            } else if (alert.conditionType === 'macd_cross_down' && prev.histogram >= 0 && cur.histogram < 0) {
              hit = true;
              message = `${coin.symbol} bearish MACD signal crossover (${alert.timeframe})`;
            }
          }
        }
      }
    }

    if (!hit) continue;
    if (!checkRateLimit(settings.maxAlertsPerMinute || 10)) continue;

    const dispatch = quiet
      ? { deliveryStatus: 'local' as const }
      : await dispatchAlertChannels(
          alert.channels,
          {
            title: `${settings.appName} Alert`,
            symbol: coin.symbol,
            coinName: coin.name,
            message,
            price: coin.price,
            change24h: coin.change24h,
            priority: alert.priority,
            chain: coin.chain,
            contractAddress: coin.contractAddress,
            logo: coin.logo,
            note: alert.note,
            dedupeKey: `alert:${alert.id}`,
            cooldownMs: cdMs,
          },
          settings
        );

    const shouldDisable = alert.mode === 'once' || settings.autoDisableAfterTrigger;
    await markAlertTriggered(alert.id, now, shouldDisable);
    const rec = await recordAlertHistory({
      alertId: alert.id,
      coinId: coin.id,
      symbol: coin.symbol,
      name: coin.name,
      exchange: alert.exchange,
      conditionType: alert.conditionType,
      message,
      triggerPrice: coin.price,
      priority: alert.priority,
      channels: alert.channels,
      deliveryStatus: dispatch.deliveryStatus,
      telegramSent: Boolean(dispatch.telegram?.ok),
      discordSent: Boolean(dispatch.discord?.ok),
      webhookSent: Boolean(dispatch.webhook?.ok),
      emailSent: Boolean(dispatch.email?.ok),
    });

    emitLiveEvent('alert', {
      ...rec,
      logo: coin.logo,
      chain: coin.chain,
      contractAddress: coin.contractAddress,
      binanceUrl: binanceAlphaUrl(coin.chain, coin.contractAddress),
    });

    triggeredCount++;
  }

  return triggeredCount;
}
