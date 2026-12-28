'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { CoinAvatar } from '@/components/CoinAvatar';
import { fmtPrice } from '@/lib/format';
import type { ScannedCoin } from '@/lib/types';

const TIMEFRAMES = ['15m', '1h', '4h', '1d'];
const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'oversold', label: 'Oversold (RSI ≤ 35)' },
  { id: 'overbought', label: 'Overbought (RSI ≥ 65)' },
  { id: 'volume', label: 'Volume Spikes' },
  { id: 'bullish', label: 'Above EMA 20 & 50' },
  { id: 'bearish', label: 'Below EMA 20 & 50' },
];

export default function TechnicalScannerPage() {
  const [tf, setTf] = useState('1h');
  const [filter, setFilter] = useState('all');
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

  const filtered = items.filter((c) => {
    const t = c.technicals;
    if (filter === 'oversold') return (t.rsi !== null && t.rsi <= 35) || (t.mfi !== null && t.mfi <= 25);
    if (filter === 'overbought') return (t.rsi !== null && t.rsi >= 65) || (t.mfi !== null && t.mfi >= 75);
    if (filter === 'volume') return t.volumeSpikeRatio >= 1.6;
    if (filter === 'bullish') return t.aboveEma20 && t.aboveEma50;
    if (filter === 'bearish') return !t.aboveEma20 && !t.aboveEma50;
    return true;
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Technical Scanner</h1>
          <p className="text-sm text-slate-400">
            Scan RSI, MFI, MACD, EMA 20 / 50 / 200, volume spikes, and oversold/overbought coins.
          </p>
        </div>
        <button type="button" onClick={() => load(tf)} className="btn-secondary self-start">
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          Rescan
        </button>
      </div>

      <div className="card p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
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
                <th className="py-3 px-3 text-right">Price</th>
                <th className="py-3 px-3 text-right">RSI (14)</th>
                <th className="py-3 px-3 text-right">MFI (14)</th>
                <th className="py-3 px-3 text-right">MACD Hist</th>
                <th className="py-3 px-3 text-right">EMA 20 / 50 / 200</th>
                <th className="py-3 px-3 text-right">Vol Spike</th>
                <th className="py-3 px-4">Condition</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-charcoal-700/50">
              {filtered.map((c) => {
                const t = c.technicals;
                const rsiCls =
                  t.rsi === null
                    ? 'text-slate-400'
                    : t.rsi >= 70
                      ? 'text-bear font-semibold'
                      : t.rsi <= 30
                        ? 'text-bull font-semibold'
                        : 'text-slate-200';
                const sigCls =
                  t.signalLabel === 'Overbought' || t.signalLabel === 'Bearish'
                    ? 'bg-bear/15 text-bear'
                    : t.signalLabel === 'Oversold' || t.signalLabel === 'Bullish'
                      ? 'bg-bull/15 text-bull'
                      : 'bg-charcoal-800 text-slate-400';
                return (
                  <tr key={c.id} className="hover:bg-charcoal-800/50 transition">
                    <td className="py-3 px-4">
                      <Link href={`/coin/${encodeURIComponent(c.id)}`} className="flex items-center gap-2.5">
                        <CoinAvatar symbol={c.symbol} logo={c.logo} size={28} />
                        <span className="font-semibold text-white">{c.symbol}</span>
                      </Link>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-white">{fmtPrice(c.price)}</td>
                    <td className={`py-3 px-3 text-right font-mono tabular-nums ${rsiCls}`}>
                      {t.rsi !== null ? t.rsi.toFixed(1) : '—'}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-300">
                      {t.mfi !== null ? t.mfi.toFixed(1) : '—'}
                    </td>
                    <td
                      className={`py-3 px-3 text-right font-mono tabular-nums ${
                        (t.macd.histogram ?? 0) >= 0 ? 'text-bull' : 'text-bear'
                      }`}
                    >
                      {t.macd.histogram !== null ? t.macd.histogram.toPrecision(3) : '—'}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-[11px] whitespace-nowrap">
                      <span className={t.aboveEma20 ? 'text-bull' : 'text-bear'}>20</span>
                      <span className="text-slate-600 mx-1">/</span>
                      <span className={t.aboveEma50 ? 'text-bull' : 'text-bear'}>50</span>
                      <span className="text-slate-600 mx-1">/</span>
                      <span className={t.ema200 === null ? 'text-slate-500' : t.aboveEma200 ? 'text-bull' : 'text-bear'}>
                        200
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-300">
                      {t.volumeSpikeRatio.toFixed(2)}×
                    </td>
                    <td className="py-3 px-4">
                      <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium ${sigCls}`}>
                        {t.signalLabel}
                      </span>
                    </td>
                  </tr>
                );
              })}
              {loading && (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-400 text-sm">
                    Calculating RSI, MFI, MACD &amp; EMAs for {tf}...
                  </td>
                </tr>
              )}
              {!loading && filtered.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-400 text-sm">
                    No coins match this filter on {tf}.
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
