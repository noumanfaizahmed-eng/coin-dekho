'use client';

import { useEffect, useState } from 'react';
import { Bell, X } from 'lucide-react';
import { fmtPrice } from '@/lib/format';
import type { AlertChannel, AlertCondition, AlertMode, AlertPriority, Coin, PersonalAlert } from '@/lib/types';

export const CONDITION_GROUPS: Array<{ label: string; items: Array<{ value: AlertCondition; label: string; needsThreshold: boolean; placeholder: string }> }> = [
  {
    label: 'Price Threshold',
    items: [
      { value: 'price_above', label: 'Crosses Above ($)', needsThreshold: true, placeholder: 'Target price e.g. 0.25' },
      { value: 'price_below', label: 'Crosses Below ($)', needsThreshold: true, placeholder: 'Target price e.g. 0.10' },
      { value: 'pct_up', label: 'Rises By (%)', needsThreshold: true, placeholder: 'e.g. 5' },
      { value: 'pct_down', label: 'Drops By (%)', needsThreshold: true, placeholder: 'e.g. 5' },
    ],
  },
  {
    label: 'Volume & Whale',
    items: [
      { value: 'volume_spike', label: 'Volume Spike (× baseline)', needsThreshold: true, placeholder: 'e.g. 3' },
      { value: 'whale_order', label: 'Whale / Large Turnover ($ 24h)', needsThreshold: true, placeholder: 'e.g. 500000' },
    ],
  },
  {
    label: 'Listings & Delistings',
    items: [
      { value: 'new_listing', label: 'New Listing (Binance Alpha)', needsThreshold: false, placeholder: '0' },
      { value: 'delisting', label: 'Delisting / Offline', needsThreshold: false, placeholder: '0' },
    ],
  },
  {
    label: 'Technical Indicators',
    items: [
      { value: 'rsi_above', label: 'RSI (14) Overbought ≥', needsThreshold: true, placeholder: 'e.g. 70' },
      { value: 'rsi_below', label: 'RSI (14) Oversold ≤', needsThreshold: true, placeholder: 'e.g. 30' },
      { value: 'ema_cross_up', label: 'EMA Cross Up (9/21 or 50/200)', needsThreshold: false, placeholder: '9 or 50' },
      { value: 'ema_cross_down', label: 'EMA Cross Down (9/21 or 50/200)', needsThreshold: false, placeholder: '9 or 50' },
      { value: 'macd_cross_up', label: 'MACD Bullish Signal Cross', needsThreshold: false, placeholder: '0' },
      { value: 'macd_cross_down', label: 'MACD Bearish Signal Cross', needsThreshold: false, placeholder: '0' },
    ],
  },
];

export const ALL_CONDITIONS_MAP: Record<AlertCondition, { label: string; needsThreshold: boolean }> =
  CONDITION_GROUPS.flatMap((g) => g.items).reduce(
    (acc, item) => {
      acc[item.value] = { label: item.label, needsThreshold: item.needsThreshold };
      return acc;
    },
    {} as Record<AlertCondition, { label: string; needsThreshold: boolean }>
  );

const CHANNEL_OPTS: Array<{ id: AlertChannel; label: string }> = [
  { id: 'browser', label: 'Browser / Sound' },
  { id: 'telegram', label: 'Telegram' },
  { id: 'discord', label: 'Discord' },
  { id: 'webhook', label: 'Webhook' },
  { id: 'email', label: 'Email' },
];

export function QuickAlertModal({
  open,
  onClose,
  onSaved,
  presetCoin,
  editAlert,
}: {
  open: boolean;
  onClose: () => void;
  onSaved?: () => void;
  presetCoin?: { id: string; symbol: string; name: string; price?: number } | null;
  editAlert?: PersonalAlert | null;
}) {
  const [coins, setCoins] = useState<Coin[]>([]);
  const [coinId, setCoinId] = useState('');
  const [conditionType, setConditionType] = useState<AlertCondition>('price_above');
  const [threshold, setThreshold] = useState('');
  const [timeframe, setTimeframe] = useState('1h');
  const [mode, setMode] = useState<AlertMode>('recurring');
  const [cooldownMinutes, setCooldownMinutes] = useState(15);
  const [priority, setPriority] = useState<AlertPriority>('normal');
  const [note, setNote] = useState('');
  const [channels, setChannels] = useState<AlertChannel[]>(['browser', 'telegram']);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    fetch('/api/coins', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => setCoins(d.coins || []))
      .catch(() => {});

    if (editAlert) {
      setCoinId(editAlert.coinId);
      setConditionType(editAlert.conditionType);
      setThreshold(editAlert.threshold ? String(editAlert.threshold) : '');
      setTimeframe(editAlert.timeframe || '1h');
      setMode(editAlert.mode || 'recurring');
      setCooldownMinutes(editAlert.cooldownMinutes || 15);
      setPriority(editAlert.priority || 'normal');
      setNote(editAlert.note || '');
      setChannels(editAlert.channels?.length ? editAlert.channels : ['browser', 'telegram']);
    } else if (presetCoin) {
      setCoinId(presetCoin.id);
      setConditionType('price_above');
      setThreshold(presetCoin.price ? String(Number((presetCoin.price * 1.05).toPrecision(5))) : '');
      setTimeframe('1h');
      setMode('recurring');
      setCooldownMinutes(15);
      setPriority('normal');
      setNote('');
      setChannels(['browser', 'telegram']);
    } else {
      setCoinId('');
      setConditionType('price_above');
      setThreshold('');
      setTimeframe('1h');
      setMode('recurring');
      setCooldownMinutes(15);
      setPriority('normal');
      setNote('');
      setChannels(['browser', 'telegram']);
    }
    setError('');
  }, [open, editAlert, presetCoin]);

  if (!open) return null;

  const isGlobalListing = conditionType === 'new_listing' || conditionType === 'delisting';
  const condMeta = ALL_CONDITIONS_MAP[conditionType];
  const toggleChannel = (ch: AlertChannel) => {
    setChannels((prev) => (prev.includes(ch) ? prev.filter((x) => x !== ch) : [...prev, ch]));
  };

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const finalCoinId = isGlobalListing ? coinId || 'ALL' : coinId;
      const found = coins.find((c) => c.id === finalCoinId);
      if (!finalCoinId) throw new Error('Please select a coin.');

      const payload = {
        coinId: finalCoinId,
        symbol: found?.symbol || presetCoin?.symbol || (finalCoinId === 'ALL' ? 'ALL' : finalCoinId),
        name: found?.name || presetCoin?.name || (finalCoinId === 'ALL' ? 'All Alpha Tokens' : finalCoinId),
        exchange: 'Binance Alpha',
        conditionType,
        threshold: condMeta?.needsThreshold ? Number(threshold) : Number(threshold || 0),
        timeframe,
        mode,
        cooldownMinutes,
        priority,
        note,
        channels: channels.length ? channels : ['browser'],
      };

      const res = await fetch('/api/alerts', {
        method: editAlert ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editAlert ? { id: editAlert.id, ...payload } : payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save alert');
      onSaved?.();
      window.dispatchEvent(new CustomEvent('cv:alerts-updated'));
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error saving alert');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl bg-charcoal-900 border border-charcoal-700 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-charcoal-700/80">
          <div className="flex items-center gap-2 text-white font-semibold">
            <Bell className="w-4 h-4 text-brand" />
            {editAlert ? `Edit Alert (${editAlert.symbol})` : 'Create New Alert'}
          </div>
          <button type="button" onClick={onClose} className="p-1 text-slate-400 hover:text-white rounded">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[82vh] overflow-y-auto">
          {error && <div className="p-2.5 rounded-lg bg-bear/15 border border-bear/40 text-xs text-bear">{error}</div>}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Coin / Pair</label>
              <select
                value={isGlobalListing && !coinId ? 'ALL' : coinId}
                onChange={(e) => {
                  setCoinId(e.target.value);
                  const c = coins.find((x) => x.id === e.target.value);
                  if (c && !threshold && (conditionType === 'price_above' || conditionType === 'price_below')) {
                    setThreshold(String(Number((c.price * (conditionType === 'price_above' ? 1.05 : 0.95)).toPrecision(5))));
                  }
                }}
                disabled={Boolean(editAlert)}
                className="input-dark w-full disabled:opacity-60"
                required={!isGlobalListing}
              >
                {isGlobalListing && <option value="ALL">ALL Binance Alpha Tokens</option>}
                {!isGlobalListing && <option value="">Select coin...</option>}
                {coins.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.symbol} — {fmtPrice(c.price)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Condition</label>
              <select
                value={conditionType}
                onChange={(e) => setConditionType(e.target.value as AlertCondition)}
                className="input-dark w-full"
              >
                {CONDITION_GROUPS.map((g) => (
                  <optgroup key={g.label} label={g.label}>
                    {g.items.map((it) => (
                      <option key={it.value} value={it.value}>
                        {it.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">
                {conditionType === 'ema_cross_up' || conditionType === 'ema_cross_down'
                  ? 'EMA Pair (9 or 50)'
                  : 'Target / Threshold'}
              </label>
              <input
                type="number"
                step="any"
                min="0"
                value={threshold}
                onChange={(e) => setThreshold(e.target.value)}
                placeholder={condMeta?.needsThreshold ? 'Value' : 'Optional'}
                className="input-dark w-full font-mono"
                required={Boolean(condMeta?.needsThreshold)}
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Timeframe</label>
              <select value={timeframe} onChange={(e) => setTimeframe(e.target.value)} className="input-dark w-full">
                <option value="5m">5m</option>
                <option value="15m">15m</option>
                <option value="1h">1h</option>
                <option value="4h">4h</option>
                <option value="24h">24h</option>
              </select>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Cooldown (min)</label>
              <select
                value={cooldownMinutes}
                onChange={(e) => setCooldownMinutes(Number(e.target.value))}
                className="input-dark w-full"
              >
                <option value={5}>5 min</option>
                <option value={15}>15 min</option>
                <option value={60}>1 hour</option>
                <option value={240}>4 hours</option>
                <option value={1440}>1 day</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Trigger Mode</label>
              <div className="grid grid-cols-2 gap-1.5">
                {(['once', 'recurring'] as AlertMode[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMode(m)}
                    className={`py-2 rounded-lg text-xs font-medium border transition ${
                      mode === m
                        ? 'bg-brand/15 border-brand text-brand'
                        : 'bg-charcoal-950 border-charcoal-700 text-slate-400 hover:text-white'
                    }`}
                  >
                    {m === 'once' ? 'One-time' : 'Recurring'}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Priority</label>
              <div className="grid grid-cols-3 gap-1.5">
                {(['low', 'normal', 'critical'] as AlertPriority[]).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPriority(p)}
                    className={`py-2 rounded-lg text-xs font-medium border capitalize transition ${
                      priority === p
                        ? p === 'critical'
                          ? 'bg-bear/15 border-bear text-bear'
                          : p === 'low'
                            ? 'bg-accent/15 border-accent text-accent'
                            : 'bg-brand/15 border-brand text-brand'
                        : 'bg-charcoal-950 border-charcoal-700 text-slate-400 hover:text-white'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1">Notification Channels</label>
            <div className="flex flex-wrap gap-1.5">
              {CHANNEL_OPTS.map((ch) => {
                const active = channels.includes(ch.id);
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => toggleChannel(ch.id)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition ${
                      active
                        ? 'bg-bull/15 border-bull/50 text-bull'
                        : 'bg-charcoal-950 border-charcoal-700 text-slate-400 hover:text-white'
                    }`}
                  >
                    {active ? '✓ ' : ''}
                    {ch.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1">Custom Note / Label (optional)</label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Breakout above resistance — scale in"
              className="input-dark w-full"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-charcoal-700/70">
            <button type="button" onClick={onClose} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              <Bell className="w-4 h-4" />
              {saving ? 'Saving...' : editAlert ? 'Update Alert' : 'Create Alert'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
