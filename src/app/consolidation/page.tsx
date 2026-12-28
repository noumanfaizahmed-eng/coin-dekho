'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { CoinAvatar } from '@/components/CoinAvatar';
import { fmtPct, fmtPrice } from '@/lib/format';
import type { ScannedCoin } from '@/lib/types';

const TIMEFRAMES = ['15m', '1h', '4h', '1d'];
const STATUS_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'consolidating', label: 'Consolidating' },
  { id: 'breakout', label: 'Breakout' },
  { id: 'breakdown', label: 'Breakdown' },
];

export default function ConsolidationScannerPage() {
  const [tf, setTf] = useState('1h');
  const [statusFilter, setStatusFilter] = useState('all');
  const [items, setItems] = useState<ScannedCoin[]>([]);
  const [loading, setLoading] = useState(true);

  async function load(selectedTf = tf) {
    setLoading(true);
    try {
      const res = await fetch(`/api/scanner?tf=${selectedTf}&limit=28`, { cache: 'no-store' });
      const json = await res.json();
      setItems(json.items || []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load(tf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tf]);

  const filtered = items
    .filter((i) => statusFilter === 'all' || i.consolidation.status === statusFilter)
    .sort((a, b) => a.consolidation.rangePct - b.consolidation.rangePct);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Consolidation Scanner</h1>
          <p className="text-sm text-slate-400">
            Find sideways coins with narrow ranges, clear support/resistance, and confirmed breakouts.
          </p>
        </div>
        <button type="button" onClick={() => load(tf)} className="btn-secondary self-start">
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          Rescan
        </button>
      </div>

      <div className="card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {STATUS_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                statusFilter === f.id
                  ? 'bg-brand text-white'
                  : 'bg-charcoal-800 text-slate-300 hover:bg-charcoal-700'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="inline-flex rounded-lg bg-charcoal-950 border border-charcoal-700 p-0.5 self-start">
          {TIMEFRAMES.map((t) => (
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

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wider text-slate-500 bg-charcoal-800/60 border-b border-charcoal-700">
                <th className="py-3 px-4">Coin</th>
                <th className="py-3 px-4 text-right">Price</th>
                <th className="py-3 px-4 text-right">Range %</th>
                <th className="py-3 px-4 text-right">Support</th>
                <th className="py-3 px-4 text-right">Resistance</th>
                <th className="py-3 px-4 text-right">Duration</th>
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-charcoal-700/50">
              {filtered.map((c) => {
                const st = c.consolidation.status;
                const badge =
                  st === 'breakout'
                    ? 'bg-bull/15 text-bull'
                    : st === 'breakdown'
                      ? 'bg-bear/15 text-bear'
                      : st === 'consolidating'
                        ? 'bg-brand/15 text-brand'
                        : 'bg-charcoal-800 text-slate-400';
                const label =
                  st === 'breakout'
                    ? 'Breakout'
                    : st === 'breakdown'
                      ? 'Breakdown'
                      : st === 'consolidating'
                        ? 'Consolidating'
                        : 'Trending';
                return (
                  <tr key={c.id} className="hover:bg-charcoal-800/50 transition">
                    <td className="py-3 px-4">
                      <Link href={`/coin/${encodeURIComponent(c.id)}`} className="flex items-center gap-2.5">
                        <CoinAvatar symbol={c.symbol} logo={c.logo} size={28} />
                        <div>
                          <div className="font-semibold text-white">{c.symbol}</div>
                          <div className={`text-xs font-mono ${c.change24h >= 0 ? 'text-bull' : 'text-bear'}`}>
                            {fmtPct(c.change24h)}
                          </div>
                        </div>
                      </Link>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-white">{fmtPrice(c.price)}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-200">
                      {c.consolidation.rangePct.toFixed(2)}%
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-bull">
                      {fmtPrice(c.consolidation.support)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-bear">
                      {fmtPrice(c.consolidation.resistance)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-300">
                      {c.consolidation.durationLabel}
                    </td>
                    <td className="py-3 px-4">
                      <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium ${badge}`}>
                        {label}
                      </span>
                    </td>
                  </tr>
                );
              })}
              {loading && (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400 text-sm">
                    Scanning live price ranges for {tf}...
                  </td>
                </tr>
              )}
              {!loading && filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400 text-sm">
                    No coins matched &quot;{statusFilter}&quot; on {tf}. Try switching timeframe or filter.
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
