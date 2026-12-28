'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { ArrowUpDown, Bell, ExternalLink, RefreshCw, Search } from 'lucide-react';
import { CoinAvatar } from '@/components/CoinAvatar';
import { QuickAlertModal } from '@/components/QuickAlertModal';
import { Sparkline } from '@/components/Sparkline';
import { binanceAlphaUrl, fmtCompactUsd, fmtPct, fmtPrice } from '@/lib/format';
import type { Coin } from '@/lib/types';

type SortKey = 'volume24h' | 'price' | 'change1h' | 'change24h' | 'marketCap';

export default function MarketsScreenerPage() {
  const [coins, setCoins] = useState<Coin[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [chainFilter, setChainFilter] = useState('ALL');
  const [moveFilter, setMoveFilter] = useState<'all' | 'gainers' | 'losers'>('all');
  const [sortKey, setSortKey] = useState<SortKey>('volume24h');
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc');
  const [alertCoin, setAlertCoin] = useState<Coin | null>(null);

  async function load() {
    setLoading(true);
    try {
      const res = await fetch('/api/coins', { cache: 'no-store' });
      const json = await res.json();
      setCoins(json.coins || []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    const t = setInterval(load, 30_000);
    return () => clearInterval(t);
  }, []);

  const chains = useMemo(() => {
    const set = new Set<string>();
    coins.forEach((c) => {
      if (c.chain) set.add(c.chain);
    });
    return ['ALL', ...Array.from(set).sort()];
  }, [coins]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return coins
      .filter((c) => (chainFilter === 'ALL' ? true : c.chain === chainFilter))
      .filter((c) =>
        moveFilter === 'gainers' ? c.change24h > 0 : moveFilter === 'losers' ? c.change24h < 0 : true
      )
      .filter((c) => !q || c.symbol.toLowerCase().includes(q) || c.name.toLowerCase().includes(q))
      .sort((a, b) => {
        const diff = (a[sortKey] ?? 0) - (b[sortKey] ?? 0);
        return sortDir === 'desc' ? -diff : diff;
      });
  }, [coins, search, chainFilter, moveFilter, sortKey, sortDir]);

  function toggleSort(k: SortKey) {
    if (sortKey === k) setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    else {
      setSortKey(k);
      setSortDir('desc');
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Markets / Screener</h1>
          <p className="text-sm text-slate-400">
            Searchable, sortable screener of {coins.length} live Binance Alpha pairs with quick bell alerts.
          </p>
        </div>
        <button type="button" onClick={load} className="btn-secondary self-start">
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Filters */}
      <div className="card p-3.5 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search symbol or coin name..."
            className="input-dark !pl-9 w-full"
          />
        </div>

        <select value={chainFilter} onChange={(e) => setChainFilter(e.target.value)} className="input-dark">
          {chains.map((ch) => (
            <option key={ch} value={ch}>
              {ch === 'ALL' ? 'All Chains' : ch}
            </option>
          ))}
        </select>

        <div className="flex rounded-lg bg-charcoal-950 border border-charcoal-700 p-0.5">
          {(['all', 'gainers', 'losers'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMoveFilter(m)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium capitalize transition ${
                moveFilter === m ? 'bg-brand text-[#0B0E11]' : 'text-slate-400 hover:text-white'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      {/* Screener Table */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-wider text-slate-500 border-b border-charcoal-700">
                <th className="py-3 px-4">Pair</th>
                <th className="py-3 px-3 text-right cursor-pointer hover:text-white" onClick={() => toggleSort('price')}>
                  Price <ArrowUpDown className="inline w-3 h-3 ml-0.5" />
                </th>
                <th className="py-3 px-3 text-right cursor-pointer hover:text-white" onClick={() => toggleSort('change1h')}>
                  1h % <ArrowUpDown className="inline w-3 h-3 ml-0.5" />
                </th>
                <th className="py-3 px-3 text-right cursor-pointer hover:text-white" onClick={() => toggleSort('change24h')}>
                  24h % <ArrowUpDown className="inline w-3 h-3 ml-0.5" />
                </th>
                <th className="py-3 px-3 text-right cursor-pointer hover:text-white" onClick={() => toggleSort('volume24h')}>
                  Volume 24h <ArrowUpDown className="inline w-3 h-3 ml-0.5" />
                </th>
                <th className="py-3 px-3 text-right hidden md:table-cell">24h High / Low</th>
                <th className="py-3 px-3 text-center hidden lg:table-cell">Trend</th>
                <th className="py-3 px-4 text-right">Alert</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-charcoal-700/50">
              {filtered.slice(0, 120).map((c) => (
                <tr key={c.id} className="hover:bg-charcoal-800/60 transition">
                  <td className="py-2.5 px-4">
                    <Link href={`/coin/${encodeURIComponent(c.id)}`} className="flex items-center gap-2.5">
                      <CoinAvatar symbol={c.symbol} logo={c.logo} size={28} />
                      <div>
                        <div className="font-semibold text-white">{c.symbol} <span className="text-[10px] text-slate-500 font-normal">/ USDT</span></div>
                        <div className="text-[11px] text-slate-500">{c.chain || 'Binance Alpha'}</div>
                      </div>
                    </Link>
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-white">{fmtPrice(c.price)}</td>
                  <td className={`py-2.5 px-3 text-right font-mono tabular-nums ${c.change1h >= 0 ? 'text-bull' : 'text-bear'}`}>
                    {fmtPct(c.change1h)}
                  </td>
                  <td className={`py-2.5 px-3 text-right font-mono tabular-nums font-semibold ${c.change24h >= 0 ? 'text-bull' : 'text-bear'}`}>
                    {fmtPct(c.change24h)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-300">{fmtCompactUsd(c.volume24h)}</td>
                  <td className="py-2.5 px-3 text-right font-mono text-[11px] text-slate-400 hidden md:table-cell">
                    {fmtPrice(c.high24h)} / {fmtPrice(c.low24h)}
                  </td>
                  <td className="py-2.5 px-3 hidden lg:table-cell">
                    <div className="flex justify-center">
                      <Sparkline data={c.sparkline} positive={c.change24h >= 0} width={72} height={22} />
                    </div>
                  </td>
                  <td className="py-2.5 px-4 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <a
                        href={binanceAlphaUrl(c.chain, c.contractAddress)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-brand hover:bg-charcoal-800 transition"
                        title="Open on Binance Alpha"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={() => setAlertCoin(c)}
                        className="p-1.5 rounded-lg bg-brand/15 text-brand hover:bg-brand/25 transition"
                        title={`Add alert for ${c.symbol}`}
                      >
                        <Bell className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <QuickAlertModal
        open={Boolean(alertCoin)}
        presetCoin={alertCoin}
        onClose={() => setAlertCoin(null)}
      />
    </div>
  );
}
