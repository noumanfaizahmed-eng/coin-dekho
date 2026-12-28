'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, ExternalLink, X } from 'lucide-react';
import { CoinAvatar } from '@/components/CoinAvatar';
import { binanceAlphaUrl, fmtPrice } from '@/lib/format';
import { playAlertSound } from '@/lib/sound';
import type { AlertHistoryItem, AppSettings, Coin, RadarEvent } from '@/lib/types';

interface PopupNotification {
  id: string;
  symbol: string;
  title: string;
  message: string;
  logo?: string;
  price?: number;
  binanceUrl: string;
  priority?: 'low' | 'normal' | 'critical';
  createdAt: number;
}

const MAX_VISIBLE = 3;
const AUTO_DISMISS_MS = 10_000;

function openBinance(url: string) {
  window.open(url, '_blank', 'noopener,noreferrer');
}

function showBrowserNotification(item: PopupNotification, enabled: boolean) {
  if (!enabled || typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;
  try {
    const icon =
      item.logo && /^https?:\/\//.test(item.logo)
        ? `${window.location.origin}/api/logo?url=${encodeURIComponent(item.logo)}`
        : undefined;
    const notif = new Notification(`${item.symbol} — ${item.title}`, {
      body: item.message,
      icon,
      tag: item.id,
    });
    notif.onclick = () => {
      window.focus();
      openBinance(item.binanceUrl);
      notif.close();
    };
  } catch {
    // ignore
  }
}

export function AlertPopupHost() {
  const [popups, setPopups] = useState<PopupNotification[]>([]);
  const seenRef = useRef<Set<string>>(new Set());
  const settingsRef = useRef<Partial<AppSettings>>({
    browserPushEnabled: true,
    soundEnabled: true,
    soundType: 'chime',
    soundVolume: 65,
  });

  const pushPopup = useCallback((item: PopupNotification) => {
    setPopups((prev) => [item, ...prev.filter((p) => p.id !== item.id)].slice(0, MAX_VISIBLE));
    showBrowserNotification(item, settingsRef.current.browserPushEnabled !== false);
    if (settingsRef.current.soundEnabled !== false) {
      playAlertSound(settingsRef.current.soundType || 'chime', settingsRef.current.soundVolume ?? 65);
    }
    window.setTimeout(() => {
      setPopups((prev) => prev.filter((p) => p.id !== item.id));
    }, AUTO_DISMISS_MS);
  }, []);

  const dismiss = useCallback((id: string) => {
    setPopups((prev) => prev.filter((p) => p.id !== id));
  }, []);

  useEffect(() => {
    fetch('/api/settings', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        if (d?.settings) settingsRef.current = d.settings;
      })
      .catch(() => {});

    const onSettingsChanged = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (detail) settingsRef.current = { ...settingsRef.current, ...detail };
    };
    window.addEventListener('cv:settings-updated', onSettingsChanged);

    // Real-time SSE connection
    const es = new EventSource('/api/stream');
    es.addEventListener('alert', (ev) => {
      try {
        const h: AlertHistoryItem = JSON.parse(ev.data);
        const key = `alert:${h.id}`;
        if (seenRef.current.has(key)) return;
        seenRef.current.add(key);
        pushPopup({
          id: key,
          symbol: h.symbol,
          title: 'Alert Triggered',
          message: h.message,
          logo: h.logo,
          price: h.triggerPrice,
          binanceUrl: h.binanceUrl || binanceAlphaUrl(h.chain, h.contractAddress),
          priority: h.priority,
          createdAt: h.createdAt,
        });
        window.dispatchEvent(new CustomEvent('cv:alerts-updated'));
      } catch {
        // ignore
      }
    });

    es.addEventListener('radar', (ev) => {
      try {
        const r: RadarEvent = JSON.parse(ev.data);
        const key = `radar:${r.id}`;
        if (seenRef.current.has(key)) return;
        seenRef.current.add(key);
        if (r.eventType === 'new_listing' || r.eventType === 'delisting' || r.eventType === 'whale_order') {
          pushPopup({
            id: key,
            symbol: r.symbol,
            title:
              r.eventType === 'new_listing'
                ? 'New Listing'
                : r.eventType === 'delisting'
                  ? 'Delisting Alert'
                  : 'Whale Activity',
            message: r.detail,
            logo: r.logo,
            price: r.price,
            binanceUrl: r.binanceUrl || binanceAlphaUrl(r.chain, r.contractAddress),
            priority: r.eventType === 'delisting' ? 'critical' : 'normal',
            createdAt: r.timestamp,
          });
        }
      } catch {
        // ignore
      }
    });

    const handleTest = async () => {
      try {
        if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
          await Notification.requestPermission().catch(() => {});
        }
        const res = await fetch('/api/coins', { cache: 'no-store' });
        const json = res.ok ? await res.json() : { coins: [] };
        const topCoin: Coin | undefined = (json.coins || [])[0];
        if (topCoin) {
          pushPopup({
            id: `test:${Date.now()}`,
            symbol: topCoin.symbol,
            title: 'Sample Pop-Up Alert',
            message: `${topCoin.symbol} is live at ${fmtPrice(topCoin.price)}. Click to open on Binance Alpha.`,
            logo: topCoin.logo,
            price: topCoin.price,
            binanceUrl: binanceAlphaUrl(topCoin.chain, topCoin.contractAddress),
            priority: 'normal',
            createdAt: Date.now(),
          });
        }
      } catch {
        // ignore
      }
    };
    window.addEventListener('coindekho:test-popup', handleTest);

    return () => {
      es.close();
      window.removeEventListener('cv:settings-updated', onSettingsChanged);
      window.removeEventListener('coindekho:test-popup', handleTest);
    };
  }, [pushPopup]);

  if (popups.length === 0) return null;

  return (
    <div
      className="fixed bottom-4 right-4 z-50 flex flex-col gap-2.5 w-[calc(100vw-2rem)] max-w-sm pointer-events-none"
      aria-live="polite"
    >
      {popups.map((item) => (
        <div
          key={item.id}
          role="button"
          tabIndex={0}
          onClick={() => {
            openBinance(item.binanceUrl);
            dismiss(item.id);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              openBinance(item.binanceUrl);
              dismiss(item.id);
            }
          }}
          className={`pointer-events-auto cursor-pointer rounded-xl bg-charcoal-900 border shadow-2xl shadow-black/60 p-3.5 transition group ${
            item.priority === 'critical' ? 'border-bear/70 hover:border-bear' : 'border-brand/50 hover:border-brand'
          }`}
        >
          <div className="flex items-start gap-3">
            <CoinAvatar symbol={item.symbol} logo={item.logo} size={38} />
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Bell className={`w-3.5 h-3.5 shrink-0 ${item.priority === 'critical' ? 'text-bear' : 'text-brand'}`} />
                  <span className={`text-xs font-semibold truncate ${item.priority === 'critical' ? 'text-bear' : 'text-brand'}`}>
                    {item.title}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    dismiss(item.id);
                  }}
                  className="p-0.5 text-slate-400 hover:text-white rounded"
                  aria-label="Dismiss notification"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="mt-0.5 text-sm font-semibold text-white truncate">{item.symbol}</div>
              <p className="mt-0.5 text-xs text-slate-300 leading-snug">{item.message}</p>
              <div className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-brand group-hover:underline">
                Open {item.symbol} on Binance Alpha
                <ExternalLink className="w-3 h-3" />
              </div>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
