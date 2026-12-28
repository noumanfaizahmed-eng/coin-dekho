'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ArrowLeft, Bell, ExternalLink, Star } from 'lucide-react';
import { CoinAvatar } from '@/components/CoinAvatar';
import { PriceChart } from '@/components/PriceChart';
import { binanceAlphaUrl, fmtCompactUsd, fmtPct, fmtPrice } from '@/lib/format';
import type { AlertCondition, Coin, ConsolidationInfo, Kline, TechnicalSummary } from '@/lib/types';

interface CoinDetailResponse {
  coin: Coin;
  klines: Kline[];
  technicals: TechnicalSummary;
  consolidation: ConsolidationInfo;
  isWatched: boolean;
  timeframe: string;
}

export default function CoinDetailPage() {
  const params = useParams<{ id: string }>();
  const coinId = decodeURIComponent(params.id || '');

  const [tf, setTf] = useState('1h');
  const [data, setData] = useState<CoinDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [watched, setWatched] = useState(false);

  // Quick alert form
  const [condition, setCondition] = useState<AlertCondition>('price_above');
  const [threshold, setThreshold] = useState('');
  const [alertMsg, setAlertMsg] = useState('');

  async function load(interval = tf) {
    setLoading(true);
    try {
      const res = await fetch(`/api/coin/${encodeURIComponent(coinId)}?tf=${interval}`, {
        cache: 'no-store',
      });
      if (!res.ok) return;
      const json: CoinDetailResponse = await res.json();
      setData(json);
      setWatched(json.isWatched);
      if (!threshold && json.coin.price > 0) {
        setThreshold(String(Number((json.coin.price * 1.05).toPrecision(5))));
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (coinId) load(tf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coinId, tf]);

  async function toggleWatchlist() {
    if (!data?.coin) return;
    if (watched) {
      await fetch(`/api/watchlist?coinId=${encodeURIComponent(data.coin.id)}`, { method: 'DELETE' });
      setWatched(false);
    } else {
      await fetch('/api/watchlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          coinId: data.coin.id,
          symbol: data.coin.symbol,
          name: data.coin.name,
          chain: data.coin.chain,
          logo: data.coin.logo,
        }),
      });
      setWatched(true);
    }
  }

  async function handleCreateAlert(e: React.FormEvent) {
    e.preventDefault();
    if (!data?.coin || !Number(threshold)) return;
    const res = await fetch('/api/alerts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        coinId: data.coin.id,
        symbol: data.coin.symbol,
        name: data.coin.name,
        conditionType: condition,
        threshold: Number(threshold),
        timeframe: tf,
      }),
    });
    if (res.ok) {
      setAlertMsg(`Price alert saved for ${data.coin.symbol}!`);
      setTimeout(() => setAlertMsg(''), 3000);
    }
  }

  if (loading && !data) {
    return (
      <div className="card p-10 text-center text-slate-400 text-sm">
        Loading coin details &amp; live chart...
      </div>
    );
  }

  if (!data?.coin) {
    return (
      <div className="card p-10 text-center space-y-3">
        <p className="text-slate-300">Coin not found.</p>
        <Link href="/" className="btn-secondary">
          <ArrowLeft className="w-4 h-4" /> Back to Dashboard
        </Link>
      </div>
    );
  }

  const { coin, klines, technicals, consolidation } = data;

  return (
    <div className="space-y-5">
      <Link href="/" className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-white transition">
        <ArrowLeft className="w-4 h-4" /> Back to Dashboard
      </Link>

      {/* Header */}
      <div className="card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <CoinAvatar symbol={coin.symbol} logo={coin.logo} size={46} />
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold text-white">{coin.symbol}</h1>
              {coin.chain && (
                <span className="px-2 py-0.5 rounded bg-charcoal-800 text-xs text-slate-300">
                  {coin.chain}
                </span>
              )}
            </div>
            <p className="text-sm text-slate-400">{coin.name}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <div className="sm:text-right font-mono tabular-nums">
            <div className="text-2xl font-bold text-white">{fmtPrice(coin.price)}</div>
            <div className={`text-sm font-semibold ${coin.change24h >= 0 ? 'text-bull' : 'text-bear'}`}>
              {fmtPct(coin.change24h)} (24h)
            </div>
          </div>

          <a
            href={binanceAlphaUrl(coin.chain, coin.contractAddress)}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-secondary"
          >
            <ExternalLink className="w-4 h-4 text-brand" />
            Open on Binance
          </a>

          <button
            type="button"
            onClick={toggleWatchlist}
            className={watched ? 'btn-primary' : 'btn-secondary'}
          >
            <Star className={`w-4 h-4 ${watched ? 'fill-current' : ''}`} />
            {watched ? 'In Watchlist' : 'Add to Watchlist'}
          </button>
        </div>
      </div>

      {/* Key Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="card p-4">
          <div className="text-xs text-slate-400">Market Cap</div>
          <div className="mt-1 text-lg font-bold font-mono text-white tabular-nums">
            {coin.marketCap > 0 ? fmtCompactUsd(coin.marketCap) : '—'}
          </div>
        </div>
        <div className="card p-4">
          <div className="text-xs text-slate-400">24h Trading Volume</div>
          <div className="mt-1 text-lg font-bold font-mono text-white tabular-nums">
            {fmtCompactUsd(coin.volume24h)}
          </div>
        </div>
        <div className="card p-4">
          <div className="text-xs text-slate-400">RSI (14) · {tf}</div>
          <div
            className={`mt-1 text-lg font-bold font-mono tabular-nums ${
              technicals.rsi === null
                ? 'text-slate-400'
                : technicals.rsi >= 70
                  ? 'text-bear'
                  : technicals.rsi <= 30
                    ? 'text-bull'
                    : 'text-white'
            }`}
          >
            {technicals.rsi !== null ? technicals.rsi.toFixed(1) : '—'}
          </div>
        </div>
        <div className="card p-4">
          <div className="text-xs text-slate-400">MFI (14) · {tf}</div>
          <div className="mt-1 text-lg font-bold font-mono text-white tabular-nums">
            {technicals.mfi !== null ? technicals.mfi.toFixed(1) : '—'}
          </div>
        </div>
      </div>

      {/* TradingView Lightweight Chart */}
      <div className="card p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div>
            <h2 className="text-base font-semibold text-white">Price Chart</h2>
            <p className="text-xs text-slate-400">
              TradingView Lightweight Charts · Drag to pan · Scroll to zoom · EMA 20 / 50 &amp; Support/Resistance
            </p>
          </div>
          <div className="inline-flex rounded-lg bg-charcoal-950 border border-charcoal-700 p-0.5">
            {['15m', '1h', '4h', '1d'].map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTf(t)}
                className={`px-3 py-1 rounded-md text-xs font-mono font-medium transition ${
                  tf === t ? 'bg-charcoal-700 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        <PriceChart
          klines={klines}
          height={390}
          showEmas
          support={consolidation.support}
          resistance={consolidation.resistance}
        />
      </div>

      {/* Quick Create Price Alert + Technical Snapshot */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <form onSubmit={handleCreateAlert} className="card p-5 space-y-4">
          <h2 className="text-base font-semibold text-white inline-flex items-center gap-2">
            <Bell className="w-4 h-4 text-brand" />
            Create Alert for {coin.symbol}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <select
              value={condition}
              onChange={(e) => setCondition(e.target.value as AlertCondition)}
              className="input-dark"
            >
              <option value="price_above">Price rises above ($)</option>
              <option value="price_below">Price drops below ($)</option>
              <option value="pct_up">Percentage increase (%)</option>
              <option value="pct_down">Percentage decrease (%)</option>
              <option value="volume_spike">Volume spike (×)</option>
              <option value="rsi_above">RSI rises above</option>
              <option value="rsi_below">RSI drops below</option>
            </select>
            <input
              type="number"
              step="any"
              min="0"
              value={threshold}
              onChange={(e) => setThreshold(e.target.value)}
              placeholder="Target value"
              className="input-dark font-mono"
              required
            />
          </div>
          <div className="flex items-center gap-3">
            <button type="submit" className="btn-primary">
              Create Price Alert
            </button>
            {alertMsg && <span className="text-xs text-bull">{alertMsg}</span>}
          </div>
        </form>

        <div className="card p-5 space-y-3">
          <h2 className="text-base font-semibold text-white">Technical Snapshot ({tf})</h2>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div className="p-3 rounded-lg bg-charcoal-950 border border-charcoal-700/60">
              <div className="text-xs text-slate-400">Consolidation</div>
              <div className="font-semibold text-white capitalize mt-0.5">{consolidation.status}</div>
              <div className="text-[11px] text-slate-500 font-mono">Range: {consolidation.rangePct}%</div>
            </div>
            <div className="p-3 rounded-lg bg-charcoal-950 border border-charcoal-700/60">
              <div className="text-xs text-slate-400">Volume Ratio</div>
              <div className="font-semibold font-mono text-white mt-0.5">
                {technicals.volumeSpikeRatio.toFixed(2)}×
              </div>
              <div className="text-[11px] text-slate-500">
                {technicals.isVolumeSpike ? 'Spike detected' : 'Normal volume'}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-charcoal-950 border border-charcoal-700/60">
              <div className="text-xs text-slate-400">Support</div>
              <div className="font-semibold font-mono text-bull mt-0.5">
                {fmtPrice(consolidation.support)}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-charcoal-950 border border-charcoal-700/60">
              <div className="text-xs text-slate-400">Resistance</div>
              <div className="font-semibold font-mono text-bear mt-0.5">
                {fmtPrice(consolidation.resistance)}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
