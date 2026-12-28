'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Bell, Plus, RefreshCw, Save, Trash2 } from 'lucide-react';
import { CoinAvatar } from '@/components/CoinAvatar';
import { QuickAlertModal } from '@/components/QuickAlertModal';
import { fmtPct, fmtPrice } from '@/lib/format';
import type { Coin, WatchlistItem } from '@/lib/types';

export default function WatchlistPage() {
  const [items, setItems] = useState<WatchlistItem[]>([]);
  const [coins, setCoins] = useState<Coin[]>([]);
  const [selectedCoinId, setSelectedCoinId] = useState('');
  const [alertCoin, setAlertCoin] = useState<{ id: string; symbol: string; name: string; price?: number } | null>(null);
  const [editing, setEditing] = useState<Record<string, { entryZone: string; exitZone: string; note: string }>>({});
  const [msg, setMsg] = useState('');

  async function load() {
    const [wRes, cRes] = await Promise.all([
      fetch('/api/watchlist', { cache: 'no-store' }),
      fetch('/api/coins', { cache: 'no-store' }),
    ]);
    const wJson = await wRes.json();
    const cJson = await cRes.json();
    const list: WatchlistItem[] = wJson.items || [];
    setItems(list);
    setCoins(cJson.coins || []);
    const map: Record<string, { entryZone: string; exitZone: string; note: string }> = {};
    list.forEach((it) => {
      map[it.coinId] = { entryZone: it.entryZone || '', exitZone: it.exitZone || '', note: it.note || '' };
    });
    setEditing(map);
  }

  useEffect(() => {
    load();
  }, []);

  async function addCoin() {
    const c = coins.find((x) => x.id === selectedCoinId);
    if (!c) return;
    await fetch('/api/watchlist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ coinId: c.id, symbol: c.symbol, name: c.name, chain: c.chain, logo: c.logo }),
    });
    setSelectedCoinId('');
    load();
  }

  async function saveZone(coinId: string) {
    const val = editing[coinId];
    if (!val) return;
    await fetch('/api/watchlist', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ coinId, ...val }),
    });
    setMsg('Target zones saved');
    setTimeout(() => setMsg(''), 2000);
  }

  async function removeCoin(coinId: string) {
    await fetch(`/api/watchlist?coinId=${encodeURIComponent(coinId)}`, { method: 'DELETE' });
    load();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Watchlist &amp; Target Zones</h1>
          <p className="text-sm text-slate-400">
            Pin favorite coins with entry/exit target zones and one-click alert creation.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {msg && <span className="text-xs text-bull">{msg}</span>}
          <button type="button" onClick={load} className="btn-secondary">
            <RefreshCw className="w-4 h-4" /> Refresh
          </button>
        </div>
      </div>

      {/* Add Coin Bar */}
      <div className="card p-4 flex flex-wrap items-center gap-3">
        <select value={selectedCoinId} onChange={(e) => setSelectedCoinId(e.target.value)} className="input-dark flex-1 min-w-[220px]">
          <option value="">Select coin to pin...</option>
          {coins.map((c) => (
            <option key={c.id} value={c.id}>
              {c.symbol} — {c.name} ({fmtPrice(c.price)})
            </option>
          ))}
        </select>
        <button type="button" onClick={addCoin} disabled={!selectedCoinId} className="btn-primary">
          <Plus className="w-4 h-4" /> Pin Coin
        </button>
      </div>

      {/* Watchlist Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {items.map((it) => {
          const zone = editing[it.coinId] || { entryZone: '', exitZone: '', note: '' };
          return (
            <div key={it.coinId} className="card p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <Link href={`/coin/${encodeURIComponent(it.coinId)}`} className="flex items-center gap-2.5 min-w-0">
                  <CoinAvatar symbol={it.symbol} logo={it.coin?.logo || it.logo} size={34} />
                  <div className="min-w-0">
                    <div className="font-bold text-white truncate">{it.symbol}</div>
                    <div className="text-xs text-slate-500 truncate">{it.name}</div>
                  </div>
                </Link>
                <div className="text-right font-mono tabular-nums">
                  <div className="text-sm font-semibold text-white">{it.coin ? fmtPrice(it.coin.price) : '—'}</div>
                  <div className={`text-xs font-semibold ${(it.coin?.change24h ?? 0) >= 0 ? 'text-bull' : 'text-bear'}`}>
                    {it.coin ? fmtPct(it.coin.change24h) : '—'}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] text-slate-500 mb-0.5">Entry Zone</label>
                  <input
                    type="text"
                    value={zone.entryZone}
                    onChange={(e) => setEditing((prev) => ({ ...prev, [it.coinId]: { ...zone, entryZone: e.target.value } }))}
                    placeholder="e.g. $0.12 - $0.14"
                    className="input-dark w-full !py-1.5 !text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-500 mb-0.5">Exit Target</label>
                  <input
                    type="text"
                    value={zone.exitZone}
                    onChange={(e) => setEditing((prev) => ({ ...prev, [it.coinId]: { ...zone, exitZone: e.target.value } }))}
                    placeholder="e.g. $0.25"
                    className="input-dark w-full !py-1.5 !text-xs font-mono"
                  />
                </div>
              </div>

              <input
                type="text"
                value={zone.note}
                onChange={(e) => setEditing((prev) => ({ ...prev, [it.coinId]: { ...zone, note: e.target.value } }))}
                placeholder="Notes..."
                className="input-dark w-full !py-1.5 !text-xs"
              />

              <div className="flex items-center justify-between pt-2 border-t border-charcoal-700/60">
                <div className="flex items-center gap-1.5">
                  <button type="button" onClick={() => saveZone(it.coinId)} className="btn-secondary !py-1 !px-2.5 !text-xs">
                    <Save className="w-3.5 h-3.5" /> Save
                  </button>
                  <button
                    type="button"
                    onClick={() => setAlertCoin({ id: it.coinId, symbol: it.symbol, name: it.name, price: it.coin?.price })}
                    className="btn-primary !py-1 !px-2.5 !text-xs"
                  >
                    <Bell className="w-3.5 h-3.5" /> Alert
                  </button>
                </div>
                <button type="button" onClick={() => removeCoin(it.coinId)} className="p-1.5 text-slate-400 hover:text-bear rounded">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          );
        })}
        {items.length === 0 && (
          <div className="card p-10 text-center text-sm text-slate-400 md:col-span-2 xl:col-span-3">
            Your watchlist is empty. Pin a coin above to track target entry/exit zones.
          </div>
        )}
      </div>

      <QuickAlertModal open={Boolean(alertCoin)} presetCoin={alertCoin} onClose={() => setAlertCoin(null)} />
    </div>
  );
}
