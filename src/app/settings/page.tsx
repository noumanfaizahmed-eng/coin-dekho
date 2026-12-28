'use client';

import { useEffect, useState } from 'react';
import { Activity, Database, Download, Moon, RefreshCw, Save, Shield, Sun, Trash2, Upload } from 'lucide-react';
import { fmtRelTime } from '@/lib/format';
import type { AppSettings, DiagnosticLog, EngineStatus } from '@/lib/types';

type Tab = 'general' | 'engine' | 'data' | 'security';

interface DiagnosticsResponse {
  engine: EngineStatus;
  uptimeSec: number;
  memoryMb: { rss: number; heapUsed: number; heapTotal: number };
  nodeVersion: string;
  logs: DiagnosticLog[];
}

export default function FullSettingsPage() {
  const [tab, setTab] = useState<Tab>('general');
  const [s, setS] = useState<AppSettings | null>(null);
  const [diag, setDiag] = useState<DiagnosticsResponse | null>(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');

  async function loadDiagnostics() {
    const res = await fetch('/api/diagnostics', { cache: 'no-store' });
    if (res.ok) setDiag(await res.json());
  }

  useEffect(() => {
    fetch('/api/settings', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => setS(d.settings));
    loadDiagnostics();
  }, []);

  if (!s) return <div className="card p-8 text-center text-sm text-slate-400">Loading settings...</div>;

  const set = <K extends keyof AppSettings>(k: K, v: AppSettings[K]) =>
    setS((prev) => (prev ? { ...prev, [k]: v } : prev));

  async function save() {
    if (!s) return;
    setSaving(true);
    setMsg('');
    try {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(s),
      });
      const data = await res.json();
      if (data.settings) {
        setS(data.settings);
        document.documentElement.setAttribute('data-theme', data.settings.theme);
        window.dispatchEvent(new CustomEvent('cv:settings-updated', { detail: data.settings }));
      }
      setMsg('Settings saved to SQLite!');
      setTimeout(() => setMsg(''), 2500);
    } finally {
      setSaving(false);
    }
  }

  async function handleImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const json = JSON.parse(text);
      const res = await fetch('/api/backup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(json),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Import failed');
      setMsg(`Imported ${data.alertsImported} alerts & ${data.watchlistImported} watchlist coins.`);
      window.dispatchEvent(new CustomEvent('cv:alerts-updated'));
      const sRes = await fetch('/api/settings', { cache: 'no-store' });
      const sData = await sRes.json();
      if (sData.settings) setS(sData.settings);
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Invalid backup JSON');
    }
  }

  async function handleResetDb() {
    if (!confirm('Reset the entire SQLite database (alerts, watchlist, history, settings)?')) return;
    await fetch('/api/backup', { method: 'DELETE' });
    setMsg('Database reset complete. Reloading...');
    setTimeout(() => window.location.reload(), 800);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Settings Control Panel</h1>
          <p className="text-sm text-slate-400">
            Configure theme, alert engine defaults, API proxies, backups, security PIN, and live health diagnostics.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {msg && <span className="text-xs text-bull">{msg}</span>}
          <button type="button" onClick={save} disabled={saving} className="btn-primary">
            <Save className="w-4 h-4" /> {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-charcoal-700 pb-3">
        {[
          { id: 'general' as Tab, label: 'General & Theme', icon: Sun },
          { id: 'engine' as Tab, label: 'Alert Engine Defaults', icon: Activity },
          { id: 'data' as Tab, label: 'Data & Exchanges', icon: Database },
          { id: 'security' as Tab, label: 'Security & Diagnostics', icon: Shield },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition border ${
              tab === id
                ? 'bg-brand/15 border-brand text-brand'
                : 'bg-charcoal-900 border-charcoal-700 text-slate-400 hover:text-white'
            }`}
          >
            <Icon className="w-3.5 h-3.5" /> {label}
          </button>
        ))}
      </div>

      {/* General Tab */}
      {tab === 'general' && (
        <div className="card p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs text-slate-400 mb-1">App Name</label>
              <input type="text" value={s.appName} onChange={(e) => set('appName', e.target.value)} className="input-dark w-full" />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Default Quote Currency</label>
              <select value={s.defaultCurrency} onChange={(e) => set('defaultCurrency', e.target.value)} className="input-dark w-full">
                <option value="USDT">USDT</option>
                <option value="USD">USD</option>
                <option value="BNB">BNB</option>
                <option value="BTC">BTC</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Timezone</label>
              <input type="text" value={s.timezone} onChange={(e) => set('timezone', e.target.value)} placeholder="Asia/Karachi" className="input-dark w-full font-mono" />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Polling Fallback Interval (sec)</label>
              <input type="number" min={5} max={300} value={s.pollingIntervalSec} onChange={(e) => set('pollingIntervalSec', Number(e.target.value))} className="input-dark w-full font-mono" />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Date / Time Format</label>
              <input type="text" value={s.dateFormat} onChange={(e) => set('dateFormat', e.target.value)} className="input-dark w-full font-mono" />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Theme Mode</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => { set('theme', 'dark'); document.documentElement.setAttribute('data-theme', 'dark'); }}
                  className={`py-2 rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-1.5 ${
                    s.theme === 'dark' ? 'bg-brand/15 border-brand text-brand' : 'bg-charcoal-950 border-charcoal-700 text-slate-400'
                  }`}
                >
                  <Moon className="w-3.5 h-3.5" /> Dark
                </button>
                <button
                  type="button"
                  onClick={() => { set('theme', 'light'); document.documentElement.setAttribute('data-theme', 'light'); }}
                  className={`py-2 rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-1.5 ${
                    s.theme === 'light' ? 'bg-brand/15 border-brand text-brand' : 'bg-charcoal-950 border-charcoal-700 text-slate-400'
                  }`}
                >
                  <Sun className="w-3.5 h-3.5" /> Light
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Alert Engine Tab */}
      {tab === 'engine' && (
        <div className="card p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Global Cooldown (min)</label>
              <input type="number" min={1} max={1440} value={s.defaultCooldownMinutes} onChange={(e) => set('defaultCooldownMinutes', Number(e.target.value))} className="input-dark w-full font-mono" />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Max Alerts / Minute (anti-spam)</label>
              <input type="number" min={1} max={120} value={s.maxAlertsPerMinute} onChange={(e) => set('maxAlertsPerMinute', Number(e.target.value))} className="input-dark w-full font-mono" />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Default Timeframe</label>
              <select value={s.defaultTimeframe} onChange={(e) => set('defaultTimeframe', e.target.value)} className="input-dark w-full">
                <option value="5m">5m</option>
                <option value="15m">15m</option>
                <option value="1h">1h</option>
                <option value="4h">4h</option>
                <option value="24h">24h</option>
              </select>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-sm text-slate-200 cursor-pointer">
            <input type="checkbox" checked={s.autoDisableAfterTrigger} onChange={(e) => set('autoDisableAfterTrigger', e.target.checked)} className="accent-[#F0B90B]" />
            Auto-disable alerts after they trigger once (overrides Recurring mode)
          </label>

          <div className="pt-3 border-t border-charcoal-700/70 space-y-3">
            <label className="inline-flex items-center gap-2 text-sm font-medium text-white cursor-pointer">
              <input type="checkbox" checked={s.quietHoursEnabled} onChange={(e) => set('quietHoursEnabled', e.target.checked)} className="accent-[#F0B90B]" />
              Enable Quiet Hours / Do Not Disturb (suppress external notifications)
            </label>
            <div className="grid grid-cols-2 max-w-xs gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Start (HH:mm)</label>
                <input type="time" value={s.quietHoursStart} onChange={(e) => set('quietHoursStart', e.target.value)} className="input-dark w-full font-mono" />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">End (HH:mm)</label>
                <input type="time" value={s.quietHoursEnd} onChange={(e) => set('quietHoursEnd', e.target.value)} className="input-dark w-full font-mono" />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Data & Exchanges Tab */}
      {tab === 'data' && (
        <div className="card p-5 space-y-4">
          <label className="inline-flex items-center gap-2 text-sm font-medium text-white cursor-pointer">
            <input type="checkbox" checked={s.exchangeAlphaEnabled} onChange={(e) => set('exchangeAlphaEnabled', e.target.checked)} className="accent-[#F0B90B]" />
            Enable Binance Alpha Live Feed
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Custom API Base URL (optional proxy for HTTP 451 geo-blocks)</label>
              <input type="url" value={s.customApiBaseUrl} onChange={(e) => set('customApiBaseUrl', e.target.value)} placeholder="https://www.binance.com" className="input-dark w-full font-mono text-xs" />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Max Reconnect Backoff (sec)</label>
              <input type="number" min={5} max={300} value={s.wsReconnectMaxSec} onChange={(e) => set('wsReconnectMaxSec', Number(e.target.value))} className="input-dark w-full font-mono" />
            </div>
          </div>
        </div>
      )}

      {/* Security & Diagnostics Tab */}
      {tab === 'security' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="card p-5 space-y-3">
              <h2 className="text-sm font-semibold text-white">Optional PIN Lock</h2>
              <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input type="checkbox" checked={s.pinLockEnabled} onChange={(e) => set('pinLockEnabled', e.target.checked)} className="accent-[#F0B90B]" />
                Require PIN to unlock dashboard
              </label>
              <input
                type="password"
                value={s.pinCode}
                onChange={(e) => set('pinCode', e.target.value)}
                placeholder="Enter PIN (e.g. 1234)"
                className="input-dark w-full font-mono"
              />
            </div>

            <div className="card p-5 space-y-3">
              <h2 className="text-sm font-semibold text-white">Backup, Restore &amp; Reset (SQLite)</h2>
              <div className="flex flex-wrap gap-2">
                <a href="/api/backup" className="btn-secondary !text-xs">
                  <Download className="w-3.5 h-3.5" /> Export JSON Backup
                </a>
                <label className="btn-secondary !text-xs cursor-pointer">
                  <Upload className="w-3.5 h-3.5" /> Import JSON Backup
                  <input type="file" accept=".json" onChange={handleImport} className="hidden" />
                </label>
                <button type="button" onClick={handleResetDb} className="btn-danger !text-xs">
                  <Trash2 className="w-3.5 h-3.5" /> Reset Database
                </button>
              </div>
            </div>
          </div>

          {/* Live System Health Diagnostics */}
          <div className="card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-white">System Health Diagnostics</h2>
              <button type="button" onClick={loadDiagnostics} className="btn-secondary !py-1 !px-2.5 !text-xs">
                <RefreshCw className="w-3.5 h-3.5" /> Refresh
              </button>
            </div>
            {diag && (
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div className="p-3 rounded-lg bg-charcoal-950 border border-charcoal-700">
                  <div className="text-slate-500">Engine Status</div>
                  <div className={`font-semibold mt-0.5 capitalize ${diag.engine.status === 'connected' ? 'text-bull' : 'text-brand'}`}>
                    {diag.engine.status}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-charcoal-950 border border-charcoal-700">
                  <div className="text-slate-500">Last API Ping</div>
                  <div className="font-semibold font-mono text-white mt-0.5">
                    {diag.engine.lastPingMs !== null ? `${diag.engine.lastPingMs} ms` : '—'}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-charcoal-950 border border-charcoal-700">
                  <div className="text-slate-500">Uptime</div>
                  <div className="font-semibold font-mono text-white mt-0.5">
                    {Math.floor(diag.uptimeSec / 60)}m {diag.uptimeSec % 60}s
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-charcoal-950 border border-charcoal-700">
                  <div className="text-slate-500">Memory (RSS / Heap)</div>
                  <div className="font-semibold font-mono text-white mt-0.5">
                    {diag.memoryMb.rss} / {diag.memoryMb.heapUsed} MB
                  </div>
                </div>
              </div>
            )}

            <div className="max-h-56 overflow-y-auto divide-y divide-charcoal-700/50 rounded-lg border border-charcoal-700 bg-charcoal-950">
              {(diag?.logs || []).map((log) => (
                <div key={log.id} className="px-3 py-2 text-xs flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <span className={`font-mono uppercase text-[10px] mr-2 ${log.level === 'error' ? 'text-bear' : log.level === 'warn' ? 'text-brand' : 'text-bull'}`}>
                      [{log.level}]
                    </span>
                    <span className="text-slate-400 mr-2 font-mono">{log.source}</span>
                    <span className="text-slate-200">{log.message}</span>
                  </div>
                  <span className="text-[10px] text-slate-500 font-mono shrink-0">{fmtRelTime(log.createdAt)}</span>
                </div>
              ))}
              {!(diag?.logs || []).length && (
                <div className="p-4 text-center text-xs text-slate-500">No diagnostic events logged yet.</div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
