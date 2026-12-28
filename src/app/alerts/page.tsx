'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Edit3, ExternalLink, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { CoinAvatar } from '@/components/CoinAvatar';
import { ALL_CONDITIONS_MAP, QuickAlertModal } from '@/components/QuickAlertModal';
import { binanceAlphaUrl, fmtRelTime } from '@/lib/format';
import type { PersonalAlert } from '@/lib/types';

interface EnrichedAlert extends PersonalAlert {
  currentPrice?: number;
  distancePct?: number | null;
}

export default function AlertRulesPage() {
  const [alerts, setAlerts] = useState<EnrichedAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [editAlert, setEditAlert] = useState<PersonalAlert | null>(null);
  const [filterMode, setFilterMode] = useState<'all' | 'enabled' | 'disabled'>('all');

  async function load(evaluate = false) {
    setLoading(true);
    try {
      const res = await fetch(`/api/alerts${evaluate ? '?evaluate=1' : ''}`, { cache: 'no-store' });
      const data = await res.json();
      setAlerts(data.alerts || []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load(true);
    const onRefresh = () => load(false);
    window.addEventListener('cv:alerts-updated', onRefresh);
    return () => window.removeEventListener('cv:alerts-updated', onRefresh);
  }, []);

  async function toggleAlert(a: PersonalAlert) {
    await fetch('/api/alerts', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: a.id, enabled: !a.enabled }),
    });
    window.dispatchEvent(new CustomEvent('cv:alerts-updated'));
    load(false);
  }

  async function deleteAlert(id: number) {
    await fetch(`/api/alerts?id=${id}`, { method: 'DELETE' });
    window.dispatchEvent(new CustomEvent('cv:alerts-updated'));
    load(false);
  }

  const filtered = alerts.filter((a) =>
    filterMode === 'all' ? true : filterMode === 'enabled' ? a.enabled : !a.enabled
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Alert Rules &amp; Builder</h1>
          <p className="text-sm text-slate-400">
            Price thresholds, % moves, volume spikes, whale orders, new listings/delistings, RSI, EMA &amp; MACD crossovers.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => load(true)} className="btn-secondary">
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Evaluate Now
          </button>
          <button type="button" onClick={() => setCreateOpen(true)} className="btn-primary">
            <Plus className="w-4 h-4" />
            New Alert Rule
          </button>
        </div>
      </div>

      {/* Filter pills */}
      <div className="flex items-center gap-2">
        {(['all', 'enabled', 'disabled'] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setFilterMode(m)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize border transition ${
              filterMode === m
                ? 'bg-brand/15 border-brand text-brand'
                : 'bg-charcoal-900 border-charcoal-700 text-slate-400 hover:text-white'
            }`}
          >
            {m} ({m === 'all' ? alerts.length : alerts.filter((a) => (m === 'enabled' ? a.enabled : !a.enabled)).length})
          </button>
        ))}
      </div>

      {/* Rules Table */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-wider text-slate-500 border-b border-charcoal-700">
                <th className="py-3 px-4">Coin</th>
                <th className="py-3 px-3">Condition</th>
                <th className="py-3 px-3 text-right">Target</th>
                <th className="py-3 px-3 text-right">Distance</th>
                <th className="py-3 px-3">Mode / Priority</th>
                <th className="py-3 px-3">Channels</th>
                <th className="py-3 px-3 text-center">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-charcoal-700/50">
              {filtered.map((a) => (
                <tr key={a.id} className="hover:bg-charcoal-800/60 transition">
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2.5">
                      <CoinAvatar symbol={a.symbol} logo={a.logo} size={28} />
                      <div>
                        <Link href={a.coinId === 'ALL' ? '/markets' : `/coin/${encodeURIComponent(a.coinId)}`} className="font-semibold text-white hover:text-brand">
                          {a.symbol}
                        </Link>
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                          <span>{a.exchange}</span>
                          {a.coinId !== 'ALL' && (
                            <a href={a.binanceUrl || binanceAlphaUrl(a.chain, a.contractAddress)} target="_blank" rel="noopener noreferrer" className="text-brand hover:underline inline-flex items-center gap-0.5">
                              Binance <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          )}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-3">
                    <div className="text-xs font-medium text-white">
                      {ALL_CONDITIONS_MAP[a.conditionType]?.label || a.conditionType}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {a.timeframe} · cd {a.cooldownMinutes}m
                      {a.note ? ` · ${a.note}` : ''}
                    </div>
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-xs text-white tabular-nums">
                    {a.threshold > 0 ? a.threshold : 'Auto'}
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-xs tabular-nums">
                    {a.distancePct != null ? (
                      <span className={a.distancePct >= 0 ? 'text-bull' : 'text-bear'}>
                        {a.distancePct >= 0 ? '+' : ''}
                        {a.distancePct}%
                      </span>
                    ) : (
                      <span className="text-slate-500">—</span>
                    )}
                  </td>
                  <td className="py-3 px-3">
                    <div className="flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded bg-charcoal-800 text-[10px] text-slate-300 capitalize">{a.mode}</span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold capitalize ${
                          a.priority === 'critical'
                            ? 'bg-bear/15 text-bear'
                            : a.priority === 'low'
                              ? 'bg-accent/15 text-accent'
                              : 'bg-brand/15 text-brand'
                        }`}
                      >
                        {a.priority}
                      </span>
                    </div>
                    {a.lastTriggeredAt && (
                      <div className="text-[10px] text-slate-500 mt-0.5">
                        Fired {a.triggerCount}× ({fmtRelTime(a.lastTriggeredAt)})
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-3">
                    <div className="flex flex-wrap gap-1">
                      {(a.channels || []).map((ch) => (
                        <span key={ch} className="px-1.5 py-0.5 rounded bg-charcoal-950 border border-charcoal-700 text-[10px] text-slate-300 capitalize">
                          {ch}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="py-3 px-3 text-center">
                    <button
                      type="button"
                      onClick={() => toggleAlert(a)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition ${
                        a.enabled ? 'bg-bull/15 text-bull hover:bg-bull/25' : 'bg-charcoal-800 text-slate-400'
                      }`}
                    >
                      {a.enabled ? 'Enabled' : 'Disabled'}
                    </button>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button type="button" onClick={() => setEditAlert(a)} className="p-1.5 text-slate-400 hover:text-brand rounded-lg hover:bg-charcoal-800" aria-label="Edit">
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button type="button" onClick={() => deleteAlert(a.id)} className="p-1.5 text-slate-400 hover:text-bear rounded-lg hover:bg-bear/10" aria-label="Delete">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {!loading && filtered.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-sm text-slate-400">
                    No alert rules match this filter. Click <strong>New Alert Rule</strong> to create one.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <QuickAlertModal open={createOpen} onClose={() => setCreateOpen(false)} onSaved={() => load(true)} />
      <QuickAlertModal open={Boolean(editAlert)} editAlert={editAlert} onClose={() => setEditAlert(null)} onSaved={() => load(false)} />
    </div>
  );
}
