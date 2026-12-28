'use client';

import { useEffect, useState } from 'react';
import { Bell, Mail, MessageSquare, Save, Send, Volume2, Webhook } from 'lucide-react';
import { playAlertSound } from '@/lib/sound';
import type { AppSettings } from '@/lib/types';

export default function ChannelsPage() {
  const [s, setS] = useState<AppSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [statusMap, setStatusMap] = useState<Record<string, { ok: boolean; msg: string }>>({});

  useEffect(() => {
    fetch('/api/settings', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => setS(d.settings));
  }, []);

  if (!s) return <div className="card p-8 text-center text-sm text-slate-400">Loading channels...</div>;

  const set = <K extends keyof AppSettings>(k: K, v: AppSettings[K]) =>
    setS((prev) => (prev ? { ...prev, [k]: v } : prev));

  async function save() {
    if (!s) return;
    setSaving(true);
    try {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(s),
      });
      const data = await res.json();
      if (data.settings) {
        setS(data.settings);
        window.dispatchEvent(new CustomEvent('cv:settings-updated', { detail: data.settings }));
        window.dispatchEvent(new CustomEvent('cv:alerts-updated'));
      }
      setStatusMap((m) => ({ ...m, global: { ok: true, msg: 'All channel settings saved!' } }));
      setTimeout(() => setStatusMap((m) => { const n = { ...m }; delete n.global; return n; }), 2500);
    } finally {
      setSaving(false);
    }
  }

  async function testChannel(channel: 'telegram' | 'discord' | 'webhook' | 'email') {
    setStatusMap((m) => ({ ...m, [channel]: { ok: true, msg: 'Sending test...' } }));
    const res = await fetch('/api/channels/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ channel, ...s }),
    });
    const data = await res.json();
    setStatusMap((m) => ({
      ...m,
      [channel]: { ok: Boolean(res.ok && data.ok), msg: data.message || data.error || 'Done' },
    }));
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Channels &amp; Integrations</h1>
          <p className="text-sm text-slate-400">
            Configure multi-channel alert delivery with built-in test notifications.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {statusMap.global && <span className="text-xs text-bull">{statusMap.global.msg}</span>}
          <button type="button" onClick={save} disabled={saving} className="btn-primary">
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save All Channels'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Telegram */}
        <div className="card p-5 space-y-3.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-semibold text-white">
              <Send className="w-4 h-4 text-accent" /> Telegram Bot
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input type="checkbox" checked={s.telegramEnabled} onChange={(e) => set('telegramEnabled', e.target.checked)} className="accent-[#F0B90B]" />
              Enabled
            </label>
          </div>
          <input
            type="text"
            value={s.telegramBotToken}
            onChange={(e) => set('telegramBotToken', e.target.value)}
            placeholder="Bot Token (from @BotFather)"
            className="input-dark w-full font-mono text-xs"
          />
          <input
            type="text"
            value={s.telegramChatId}
            onChange={(e) => set('telegramChatId', e.target.value)}
            placeholder="Chat ID (e.g. 123456789)"
            className="input-dark w-full font-mono text-xs"
          />
          <div className="p-3 rounded-lg bg-charcoal-950 border border-charcoal-700 text-[11px] text-slate-300 space-y-0.5">
            <div className="font-semibold text-brand">{s.appName} Alert — Preview</div>
            <div><b>BTC</b> rose above $95,000 (now $95,120)</div>
            <div className="text-accent underline">Open BTC on Binance Alpha ↗</div>
          </div>
          <div className="flex items-center justify-between gap-2">
            <button type="button" onClick={() => testChannel('telegram')} className="btn-secondary !text-xs">
              <Send className="w-3.5 h-3.5" /> Test Notification
            </button>
            {statusMap.telegram && (
              <span className={`text-xs ${statusMap.telegram.ok ? 'text-bull' : 'text-bear'}`}>
                {statusMap.telegram.msg}
              </span>
            )}
          </div>
        </div>

        {/* Discord */}
        <div className="card p-5 space-y-3.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-semibold text-white">
              <MessageSquare className="w-4 h-4 text-accent" /> Discord Webhook
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input type="checkbox" checked={s.discordEnabled} onChange={(e) => set('discordEnabled', e.target.checked)} className="accent-[#F0B90B]" />
              Enabled
            </label>
          </div>
          <input
            type="url"
            value={s.discordWebhookUrl}
            onChange={(e) => set('discordWebhookUrl', e.target.value)}
            placeholder="https://discord.com/api/webhooks/..."
            className="input-dark w-full font-mono text-xs"
          />
          <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
            <input type="checkbox" checked={s.discordRichEmbed} onChange={(e) => set('discordRichEmbed', e.target.checked)} className="accent-[#F0B90B]" />
            Use Rich Embed formatting (colored border + price fields)
          </label>
          <div className="flex items-center justify-between gap-2 pt-2">
            <button type="button" onClick={() => testChannel('discord')} className="btn-secondary !text-xs">
              <Send className="w-3.5 h-3.5" /> Test Notification
            </button>
            {statusMap.discord && (
              <span className={`text-xs ${statusMap.discord.ok ? 'text-bull' : 'text-bear'}`}>
                {statusMap.discord.msg}
              </span>
            )}
          </div>
        </div>

        {/* Browser Push & Sound */}
        <div className="card p-5 space-y-3.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-semibold text-white">
              <Volume2 className="w-4 h-4 text-brand" /> Browser Push &amp; Sound Alerts
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input type="checkbox" checked={s.browserPushEnabled} onChange={(e) => set('browserPushEnabled', e.target.checked)} className="accent-[#F0B90B]" />
              Enabled
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Chime Sound</label>
              <select value={s.soundType} onChange={(e) => set('soundType', e.target.value as AppSettings['soundType'])} className="input-dark w-full">
                <option value="chime">Chime (Warm)</option>
                <option value="beep">Double Beep</option>
                <option value="sonar">Sonar Ping</option>
                <option value="bell">Terminal Bell</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Volume ({s.soundVolume}%)</label>
              <input
                type="range"
                min={0}
                max={100}
                value={s.soundVolume}
                onChange={(e) => set('soundVolume', Number(e.target.value))}
                className="w-full accent-[#F0B90B] mt-2"
              />
            </div>
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
            <input type="checkbox" checked={s.soundEnabled} onChange={(e) => set('soundEnabled', e.target.checked)} className="accent-[#F0B90B]" />
            Play Web Audio chime on new pop-up alert
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => playAlertSound(s.soundType, s.soundVolume)} className="btn-secondary !text-xs">
              <Volume2 className="w-3.5 h-3.5" /> Test Sound
            </button>
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('coindekho:test-popup'))}
              className="btn-secondary !text-xs"
            >
              <Bell className="w-3.5 h-3.5 text-brand" /> Test Pop-Up
            </button>
          </div>
        </div>

        {/* Custom Webhook */}
        <div className="card p-5 space-y-3.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-semibold text-white">
              <Webhook className="w-4 h-4 text-bull" /> Custom Webhook (POST JSON)
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input type="checkbox" checked={s.webhookEnabled} onChange={(e) => set('webhookEnabled', e.target.checked)} className="accent-[#F0B90B]" />
              Enabled
            </label>
          </div>
          <input
            type="url"
            value={s.webhookUrl}
            onChange={(e) => set('webhookUrl', e.target.value)}
            placeholder="https://your-server.com/webhook"
            className="input-dark w-full font-mono text-xs"
          />
          <input
            type="text"
            value={s.webhookSecret}
            onChange={(e) => set('webhookSecret', e.target.value)}
            placeholder="Optional X-Alert-Secret header"
            className="input-dark w-full font-mono text-xs"
          />
          <div className="flex items-center justify-between gap-2">
            <button type="button" onClick={() => testChannel('webhook')} className="btn-secondary !text-xs">
              <Send className="w-3.5 h-3.5" /> Test POST
            </button>
            {statusMap.webhook && (
              <span className={`text-xs ${statusMap.webhook.ok ? 'text-bull' : 'text-bear'}`}>
                {statusMap.webhook.msg}
              </span>
            )}
          </div>
        </div>

        {/* Email / SMTP */}
        <div className="card p-5 space-y-3.5 lg:col-span-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-semibold text-white">
              <Mail className="w-4 h-4 text-brand" /> Email / SMTP (Optional)
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input type="checkbox" checked={s.emailEnabled} onChange={(e) => set('emailEnabled', e.target.checked)} className="accent-[#F0B90B]" />
              Enabled
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <input type="text" value={s.smtpHost} onChange={(e) => set('smtpHost', e.target.value)} placeholder="SMTP Host" className="input-dark text-xs" />
            <input type="number" value={s.smtpPort} onChange={(e) => set('smtpPort', Number(e.target.value))} placeholder="Port (587)" className="input-dark text-xs font-mono" />
            <input type="text" value={s.smtpUser} onChange={(e) => set('smtpUser', e.target.value)} placeholder="SMTP User" className="input-dark text-xs" />
            <input type="password" value={s.smtpPass} onChange={(e) => set('smtpPass', e.target.value)} placeholder="Password" className="input-dark text-xs" />
            <input type="email" value={s.smtpTo} onChange={(e) => set('smtpTo', e.target.value)} placeholder="Recipient Email" className="input-dark text-xs" />
          </div>
          <div className="flex items-center justify-between gap-2">
            <button type="button" onClick={() => testChannel('email')} className="btn-secondary !text-xs">
              Validate SMTP Config
            </button>
            {statusMap.email && <span className="text-xs text-slate-300">{statusMap.email.msg}</span>}
          </div>
        </div>
      </div>
    </div>
  );
}
