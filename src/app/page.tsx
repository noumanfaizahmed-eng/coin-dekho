'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  Bell,
  Edit3,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { CoinAvatar } from '@/components/CoinAvatar';
import { ALL_CONDITIONS_MAP, QuickAlertModal } from '@/components/QuickAlertModal';
import { Sparkline } from '@/components/Sparkline';
import { fmtCompactUsd, fmtPct, fmtPrice, fmtRelTime } from '@/lib/format';
import type { Coin, PersonalAlert, RadarEvent } from '@/lib/types';

interface EnrichedAlert extends PersonalAlert {
  currentPrice?: number;
  distancePct?: number | null;
}

interface DashboardData {
  stats: {
    totalCoins: number;
    activeAlerts: number;
    triggeredToday: number;
    connectedChannels: number;
    totalVolume24h: number;
    gainersCount: number;
    losersCount: number;
    avgChange24h: number;
    pulseScore: number;
    pulseLabel: string;
  };
  ticker: Coin[];
  topGainers: Coin[];
  topLosers: Coin[];
  topVolume: Coin[];
  activeAlerts: EnrichedAlert[];
  activity: RadarEvent[];
}

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editAlert, setEditAlert] = useState<PersonalAlert | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  async function load() {
    try {
      setError('');
      const res = await fetch('/api/dashboard', { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    const t = setInterval(load, 25_000);
    const onRefresh = () => load();
    window.addEventListener('cv:alerts-updated', onRefresh);
    return () => {
      clearInterval(t);
      window.removeEventListener('cv:alerts-updated', onRefresh);
    };
  }, []);

  async function toggleAlert(a: PersonalAlert) {
    await fetch('/api/alerts', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: a.id, enabled: !a.enabled }),
    });
    window.dispatchEvent(new CustomEvent('cv:alerts-updated'));
    load();
  }

  async function deleteAlert(id: number) {
    await fetch(`/api/alerts?id=${id}`, { method: 'DELETE' });
    window.dispatchEvent(new CustomEvent('cv:alerts-updated'));
    load();
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Overview Dashboard</h1>
          <p className="text-sm text-slate-400">
            Real-time alerts, market pulse, live sparklines, and triggered history.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={load} className="btn-secondary">
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button type="button" onClick={() => setCreateOpen(true)} className="btn-primary">
            <Plus className="w-4 h-4" />
            Create Alert
          </button>
        </div>
      </div>

      {error && <div className="card p-4 border-bear/40 bg-bear/10 text-bear text-sm">{error}</div>}

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="card p-4">
          <div className="text-xs text-slate-400 font-medium">Active Alerts</div>
          <div className="mt-1.5 text-2xl font-bold text-brand tabular-nums font-mono">
            {data ? data.stats.activeAlerts : '—'}
          </div>
          <div className="mt-1 text-xs text-slate-500">Running 24/7 in SQLite</div>
        </div>
        <div className="card p-4">
          <div className="text-xs text-slate-400 font-medium">Triggered Today (24h)</div>
          <div className="mt-1.5 text-2xl font-bold text-white tabular-nums font-mono">
            {data ? data.stats.triggeredToday : '—'}
          </div>
          <div className="mt-1 text-xs text-slate-500">Alerts fired last 24h</div>
        </div>
        <div className="card p-4">
          <div className="text-xs text-slate-400 font-medium">Monitored Pairs</div>
          <div className="mt-1.5 text-2xl font-bold text-white tabular-nums font-mono">
            {data ? data.stats.totalCoins : '—'}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {data ? `${data.stats.gainersCount}↑ / ${data.stats.losersCount}↓` : 'Live feed'}
          </div>
        </div>
        <div className="card p-4">
          <div className="text-xs text-slate-400 font-medium">Connected Channels</div>
          <div className="mt-1.5 text-2xl font-bold text-bull tabular-nums font-mono">
            {data ? data.stats.connectedChannels : '—'}
          </div>
          <Link href="/channels" className="mt-1 inline-block text-xs text-brand hover:underline">
            Manage channels →
          </Link>
        </div>
      </div>

      {/* Live Market Ticker Strip with Sparklines */}
      <div className="flex gap-3 overflow-x-auto pb-1">
        {(data?.ticker || []).map((c) => {
          const up = c.change24h >= 0;
          return (
            <Link
              key={c.id}
              href={`/coin/${encodeURIComponent(c.id)}`}
              className="card px-3.5 py-2.5 min-w-[185px] shrink-0 hover:border-brand/50 transition flex flex-col gap-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <CoinAvatar symbol={c.symbol} logo={c.logo} size={22} />
                  <span className="text-xs font-bold text-white truncate">{c.symbol}</span>
                </div>
                <span className={`text-[11px] font-mono font-semibold ${up ? 'text-bull' : 'text-bear'}`}>
                  {fmtPct(c.change24h)}
                </span>
              </div>
              <div className="flex items-end justify-between gap-2">
                <div>
                  <div className="text-xs font-mono font-semibold text-white">{fmtPrice(c.price)}</div>
                  <div className="text-[10px] text-slate-500">{fmtCompactUsd(c.volume24h)}</div>
                </div>
                <Sparkline data={c.sparkline} positive={up} width={64} height={24} />
              </div>
            </Link>
          );
        })}
      </div>

      {/* Active Alerts Table + Recent Triggered Feed */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="card p-5 xl:col-span-2 overflow-hidden">
          <div className="flex items-center justify-between mb-3.5">
            <h2 className="text-base font-semibold text-white inline-flex items-center gap-2">
              <Bell className="w-4 h-4 text-brand" />
              Active Alerts
            </h2>
            <Link href="/alerts" className="text-xs text-brand hover:underline">
              Manage all →
            </Link>
          </div>
          <div className="overflow-x-auto -mx-2 px-2">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-[11px] uppercase tracking-wider text-slate-500 border-b border-charcoal-700">
                  <th className="py-2 pr-3">Coin</th>
                  <th className="py-2 px-2">Condition</th>
                  <th className="py-2 px-2 text-right">Target</th>
                  <th className="py-2 px-2 text-right">Distance</th>
                  <th className="py-2 px-2 text-center">Status</th>
                  <th className="py-2 pl-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-charcoal-700/50">
                {(data?.activeAlerts || []).slice(0, 8).map((a) => (
                  <tr key={a.id} className="hover:bg-charcoal-800/60 transition">
                    <td className="py-2.5 pr-3">
                      <Link href={`/coin/${encodeURIComponent(a.coinId)}`} className="flex items-center gap-2">
                        <CoinAvatar symbol={a.symbol} logo={a.logo} size={24} />
                        <div>
                          <div className="font-semibold text-white text-xs">{a.symbol}</div>
                          <div className="text-[10px] text-slate-500">{a.exchange}</div>
                        </div>
                      </Link>
                    </td>
                    <td className="py-2.5 px-2 text-xs text-slate-300">
                      {ALL_CONDITIONS_MAP[a.conditionType]?.label || a.conditionType}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono text-xs text-white tabular-nums">
                      {a.threshold > 0 ? a.threshold : 'Auto'}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono text-xs tabular-nums">
                      {a.distancePct !== null && a.distancePct !== undefined ? (
                        <span className={a.distancePct >= 0 ? 'text-bull' : 'text-bear'}>
                          {a.distancePct >= 0 ? '+' : ''}
                          {a.distancePct}%
                        </span>
                      ) : (
                        <span className="text-slate-500">—</span>
                      )}
                    </td>
                    <td className="py-2.5 px-2 text-center">
                      <button
                        type="button"
                        onClick={() => toggleAlert(a)}
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold transition ${
                          a.enabled ? 'bg-bull/15 text-bull' : 'bg-charcoal-800 text-slate-400'
                        }`}
                      >
                        {a.enabled ? 'ON' : 'OFF'}
                      </button>
                    </td>
                    <td className="py-2.5 pl-2 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setEditAlert(a)}
                          className="p-1 text-slate-400 hover:text-brand rounded"
                          aria-label="Edit alert"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteAlert(a.id)}
                          className="p-1 text-slate-400 hover:text-bear rounded"
                          aria-label="Delete alert"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {!loading && !(data?.activeAlerts || []).length && (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-xs text-slate-400">
                      No alerts yet. Click <strong>Create Alert</strong> or press <kbd className="px-1.5 py-0.5 rounded bg-charcoal-800 font-mono">⌘K</kbd>.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card p-5">
          <div className="flex items-center justify-between mb-3.5">
            <h2 className="text-base font-semibold text-white inline-flex items-center gap-2">
              <Activity className="w-4 h-4 text-brand" />
              Recent Activity Feed
            </h2>
            <Link href="/history" className="text-xs text-brand hover:underline">
              Full log →
            </Link>
          </div>
          <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
            {(data?.activity || []).slice(0, 12).map((ev) => (
              <div key={ev.id} className="p-2.5 rounded-lg bg-charcoal-950 border border-charcoal-700/70">
                <div className="flex items-start gap-2.5">
                  <CoinAvatar symbol={ev.symbol} logo={ev.logo} size={26} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <Link href={`/coin/${encodeURIComponent(ev.coinId)}`} className="text-xs font-semibold text-white hover:text-brand truncate">
                        {ev.symbol}
                      </Link>
                      <span className="text-[10px] text-slate-500 font-mono shrink-0">{fmtRelTime(ev.timestamp)}</span>
                    </div>
                    <p className="text-xs text-slate-300 mt-0.5">{ev.detail}</p>
                    {ev.binanceUrl && (
                      <a
                        href={ev.binanceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-1 inline-block text-[10px] font-medium text-brand hover:underline"
                      >
                        Open on Binance ↗
                      </a>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Top Gainers & Top Losers */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="card p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-semibold text-white inline-flex items-center gap-2">
              <ArrowUpRight className="w-4 h-4 text-bull" />
              Top Gainers (24h)
            </h2>
            <Link href="/markets" className="text-xs text-brand hover:underline">
              Screener →
            </Link>
          </div>
          <div className="divide-y divide-charcoal-700/50">
            {(data?.topGainers || []).map((c) => (
              <Link key={c.id} href={`/coin/${encodeURIComponent(c.id)}`} className="flex items-center justify-between py-2 hover:bg-charcoal-800/50 -mx-2 px-2 rounded-lg transition">
                <div className="flex items-center gap-2.5 min-w-0">
                  <CoinAvatar symbol={c.symbol} logo={c.logo} size={28} />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-white truncate">{c.symbol}</div>
                    <div className="text-[11px] text-slate-500 truncate">{c.name}</div>
                  </div>
                </div>
                <div className="text-right font-mono tabular-nums">
                  <div className="text-xs text-white">{fmtPrice(c.price)}</div>
                  <div className="text-xs font-semibold text-bull">{fmtPct(c.change24h)}</div>
                </div>
              </Link>
            ))}
          </div>
        </div>

        <div className="card p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-semibold text-white inline-flex items-center gap-2">
              <ArrowDownRight className="w-4 h-4 text-bear" />
              Top Losers (24h)
            </h2>
            <Link href="/markets" className="text-xs text-brand hover:underline">
              Screener →
            </Link>
          </div>
          <div className="divide-y divide-charcoal-700/50">
            {(data?.topLosers || []).map((c) => (
              <Link key={c.id} href={`/coin/${encodeURIComponent(c.id)}`} className="flex items-center justify-between py-2 hover:bg-charcoal-800/50 -mx-2 px-2 rounded-lg transition">
                <div className="flex items-center gap-2.5 min-w-0">
                  <CoinAvatar symbol={c.symbol} logo={c.logo} size={28} />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-white truncate">{c.symbol}</div>
                    <div className="text-[11px] text-slate-500 truncate">{c.name}</div>
                  </div>
                </div>
                <div className="text-right font-mono tabular-nums">
                  <div className="text-xs text-white">{fmtPrice(c.price)}</div>
                  <div className="text-xs font-semibold text-bear">{fmtPct(c.change24h)}</div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </div>

      <QuickAlertModal open={createOpen} onClose={() => setCreateOpen(false)} onSaved={load} />
      <QuickAlertModal open={Boolean(editAlert)} editAlert={editAlert} onClose={() => setEditAlert(null)} onSaved={load} />
    </div>
  );
}
