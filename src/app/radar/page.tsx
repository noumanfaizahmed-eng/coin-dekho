'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { RefreshCw, Search } from 'lucide-react';
import { CoinAvatar } from '@/components/CoinAvatar';
import { fmtCompactUsd, fmtPct, fmtPrice } from '@/lib/format';
import type { Coin } from '@/lib/types';

interface RadarCoin extends Coin {
  activeChange: number;
  activityType: 'surge' | 'drop' | 'volume_spike' | 'normal';
}

const TIMEFRAMES = ['1m', '5m', '15m', '1h', '24h'];
const FILTERS = [
  { id: 'all', label: 'All Coins' },
  { id: 'unusual', label: 'Unusual Activity' },
  { id: 'surge', label: 'Rising' },
  { id: 'drop', label: 'Falling' },
  { id: 'volume', label: 'Volume Spikes' },
];

export default function MarketRadarPage() {
  const [tf, setTf] = useState('24h');
  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');
  const [coins, setCoins] = useState<RadarCoin[]>([]);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    try {
      const params = new URLSearchParams({ tf, filter, q });
      const res = await fetch(`/api/radar?${params.toString()}`, { cache: 'no-store' });
      const json = await res.json();
      setCoins(json.coins || []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    const timer = setInterval(load, 25_000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tf, filter]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Market Radar</h1>
          <p className="text-sm text-slate-400">
            Detect sudden price increases, drops, and unusual volume spikes across the market.
          </p>
        </div>
        <button type="button" onClick={load} className="btn-secondary self-start">
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Filters */}
      <div className="card p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                filter === f.id
                  ? 'bg-brand text-white'
                  : 'bg-charcoal-800 text-slate-300 hover:bg-charcoal-700'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-charcoal-950 border border-charcoal-700 p-0.5">
            {TIMEFRAMES.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTf(t)}
                className={`px-2.5 py-1 rounded-md text-xs font-mono font-medium transition ${
                  tf === t ? 'bg-charcoal-700 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5 pointer-events-none" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && load()}
              placeholder="Search coin..."
              className="input-dark !pl-9 w-48"
            />
          </div>
        </div>
      </div>

      {/* Clean Table */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wider text-slate-500 bg-charcoal-800/60 border-b border-charcoal-700">
                <th className="py-3 px-4">Coin</th>
                <th className="py-3 px-4 text-right">Price</th>
                <th className="py-3 px-4 text-right">{tf} Change</th>
                <th className="py-3 px-4 text-right">24h Volume</th>
                <th className="py-3 px-4 text-right">Vol Ratio</th>
                <th className="py-3 px-4 text-left">Signal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-charcoal-700/50">
              {coins
                .filter(
                  (c) =>
                    !q ||
                    c.symbol.toLowerCase().includes(q.toLowerCase()) ||
                    c.name.toLowerCase().includes(q.toLowerCase())
                )
                .map((c) => {
                  const badge =
                    c.activityType === 'surge'
                      ? 'bg-bull/15 text-bull'
                      : c.activityType === 'drop'
                        ? 'bg-bear/15 text-bear'
                        : c.activityType === 'volume_spike'
                          ? 'bg-amber/15 text-amber'
                          : 'bg-charcoal-800 text-slate-400';
                  const badgeText =
                    c.activityType === 'surge'
                      ? 'Price Surge'
                      : c.activityType === 'drop'
                        ? 'Price Drop'
                        : c.activityType === 'volume_spike'
                          ? 'Volume Spike'
                          : 'Normal';
                  return (
                    <tr key={c.id} className="hover:bg-charcoal-800/50 transition">
                      <td className="py-3 px-4">
                        <Link href={`/coin/${encodeURIComponent(c.id)}`} className="flex items-center gap-2.5">
                          <CoinAvatar symbol={c.symbol} logo={c.logo} size={30} />
                          <div>
                            <div className="font-semibold text-white">{c.symbol}</div>
                            <div className="text-xs text-slate-400">{c.name}</div>
                          </div>
                        </Link>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-white">
                        {fmtPrice(c.price)}
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono tabular-nums font-semibold ${
                          c.activeChange >= 0 ? 'text-bull' : 'text-bear'
                        }`}
                      >
                        {fmtPct(c.activeChange)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-300">
                        {fmtCompactUsd(c.volume24h)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-300">
                        {c.volumeRatio.toFixed(2)}×
                      </td>
                      <td className="py-3 px-4">
                        <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium ${badge}`}>
                          {badgeText}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              {!loading && coins.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400 text-sm">
                    No coins match the selected filter right now.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
