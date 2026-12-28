'use client';

import { useEffect, useMemo, useState } from 'react';
import { Download, ExternalLink, RefreshCw, Search, Trash2 } from 'lucide-react';
import { CoinAvatar } from '@/components/CoinAvatar';
import { binanceAlphaUrl, fmtPrice, fmtRelTime } from '@/lib/format';
import type { AlertHistoryItem } from '@/lib/types';

export default function TriggeredHistoryPage() {
  const [history, setHistory] = useState<AlertHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'sent' | 'partial' | 'failed' | 'local'>('all');

  async function load() {
    setLoading(true);
    try {
      const res = await fetch('/api/alerts/history', { cache: 'no-store' });
      const data = await res.json();
      setHistory(data.history || []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return history
      .filter((h) => (statusFilter === 'all' ? true : h.deliveryStatus === statusFilter))
      .filter(
        (h) =>
          !q ||
          h.symbol.toLowerCase().includes(q) ||
          h.message.toLowerCase().includes(q) ||
          h.conditionType.toLowerCase().includes(q)
      );
  }, [history, search, statusFilter]);

  function exportJson() {
    const blob = new Blob([JSON.stringify(filtered, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `alert-history-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  }

  function exportCsv() {
    const cols = ['id', 'createdAt', 'symbol', 'conditionType', 'triggerPrice', 'deliveryStatus', 'message'];
    const rows = [cols.join(',')];
    for (const h of filtered) {
      rows.push(
        [
          h.id,
          new Date(h.createdAt).toISOString(),
          h.symbol,
          h.conditionType,
          h.triggerPrice,
          h.deliveryStatus,
          `"${String(h.message).replace(/"/g, '""')}"`,
        ].join(',')
      );
    }
    const blob = new Blob([rows.join('\n')], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `alert-history-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  }

  async function clearAll() {
    if (!confirm('Clear all triggered alert logs?')) return;
    await fetch('/api/alerts/history', { method: 'DELETE' });
    load();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Triggered Logs / History</h1>
          <p className="text-sm text-slate-400">
            Searchable record of every fired alert with channel delivery status and CSV/JSON export.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={exportCsv} className="btn-secondary">
            <Download className="w-4 h-4" /> CSV
          </button>
          <button type="button" onClick={exportJson} className="btn-secondary">
            <Download className="w-4 h-4" /> JSON
          </button>
          <button type="button" onClick={load} className="btn-secondary">
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          {history.length > 0 && (
            <button type="button" onClick={clearAll} className="btn-danger">
              <Trash2 className="w-4 h-4" /> Clear
            </button>
          )}
        </div>
      </div>

      <div className="card p-3.5 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by coin, type, or message..."
            className="input-dark !pl-9 w-full"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
          className="input-dark"
        >
          <option value="all">All Statuses</option>
          <option value="sent">Sent</option>
          <option value="partial">Partial</option>
          <option value="failed">Failed</option>
          <option value="local">Local / Browser</option>
        </select>
      </div>

      <div className="card overflow-hidden">
        <div className="divide-y divide-charcoal-700/50">
          {filtered.map((h) => (
            <div key={h.id} className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-charcoal-800/40 transition">
              <div className="flex items-start gap-3 min-w-0">
                <CoinAvatar symbol={h.symbol} logo={h.logo} size={32} />
                <div className="min-w-0">
                  <div className="text-sm font-medium text-white">{h.message}</div>
                  <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 font-mono">
                    <span>{fmtPrice(h.triggerPrice)}</span>
                    <span>· {h.conditionType}</span>
                    <span>· {fmtRelTime(h.createdAt)}</span>
                    <a
                      href={h.binanceUrl || binanceAlphaUrl(h.chain, h.contractAddress)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-brand font-sans inline-flex items-center gap-0.5 hover:underline"
                    >
                      Open on Binance <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-semibold capitalize ${
                    h.deliveryStatus === 'sent'
                      ? 'bg-bull/15 text-bull'
                      : h.deliveryStatus === 'failed'
                        ? 'bg-bear/15 text-bear'
                        : h.deliveryStatus === 'partial'
                          ? 'bg-brand/15 text-brand'
                          : 'bg-charcoal-800 text-slate-300'
                  }`}
                >
                  {h.deliveryStatus}
                </span>
              </div>
            </div>
          ))}
          {!loading && filtered.length === 0 && (
            <div className="py-12 text-center text-sm text-slate-400">
              No triggered alerts found. When alert rules fire, every event is logged here permanently in SQLite.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
