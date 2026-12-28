'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  Bell,
  ChevronLeft,
  ChevronRight,
  Globe,
  History,
  LayoutDashboard,
  Layers,
  Lock,
  Menu,
  Plus,
  Radar,
  Radio,
  Settings,
  Star,
  X,
} from 'lucide-react';
import { AlertPopupHost } from '@/components/AlertPopupHost';
import { QuickAlertModal } from '@/components/QuickAlertModal';

const NAV_ITEMS = [
  { href: '/', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/alerts', label: 'Alert Rules', icon: Bell },
  { href: '/markets', label: 'Markets / Screener', icon: Globe },
  { href: '/history', label: 'Triggered Logs', icon: History },
  { href: '/watchlist', label: 'Watchlist', icon: Star },
  { href: '/channels', label: 'Channels', icon: Radio },
  { href: '/radar', label: 'Market Radar', icon: Radar },
  { href: '/consolidation', label: 'Consolidation', icon: Layers },
  { href: '/scanner', label: 'Tech Scanner', icon: BarChart3 },
  { href: '/settings', label: 'Settings', icon: Settings },
];

export function SidebarShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [appName, setAppName] = useState('Coin Dekho');
  const [connStatus, setConnStatus] = useState<'connected' | 'degraded' | 'reconnecting'>('reconnecting');
  const [activeAlerts, setActiveAlerts] = useState(0);
  const [pulseScore, setPulseScore] = useState<number | null>(null);
  const [pulseLabel, setPulseLabel] = useState('Live');

  // Optional PIN lock
  const [pinRequired, setPinRequired] = useState(false);
  const [pinExpected, setPinExpected] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');

  const isActive = (href: string) =>
    href === '/' ? pathname === '/' : pathname.startsWith(href);

  const loadMeta = async () => {
    try {
      const [sRes, dRes] = await Promise.all([
        fetch('/api/settings', { cache: 'no-store' }),
        fetch('/api/dashboard', { cache: 'no-store' }),
      ]);
      if (sRes.ok) {
        const sJson = await sRes.json();
        const s = sJson.settings;
        if (s?.appName) setAppName(s.appName);
        if (s?.theme) document.documentElement.setAttribute('data-theme', s.theme);
        if (s?.pinLockEnabled && s?.pinCode && sessionStorage.getItem('cv_unlocked') !== '1') {
          setPinExpected(String(s.pinCode));
          setPinRequired(true);
        }
      }
      if (dRes.ok) {
        const dJson = await dRes.json();
        setActiveAlerts(dJson.stats?.activeAlerts ?? 0);
        setPulseScore(dJson.stats?.pulseScore ?? null);
        setPulseLabel(dJson.stats?.pulseLabel ?? 'Neutral');
        if (dJson.engine?.status) setConnStatus(dJson.engine.status);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadMeta();
    const es = new EventSource('/api/stream');
    es.addEventListener('status', (ev) => {
      try {
        const st = JSON.parse(ev.data);
        if (st?.status) setConnStatus(st.status);
      } catch {
        // ignore
      }
    });
    es.onerror = () => setConnStatus('reconnecting');

    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setModalOpen(true);
      }
    };
    const onRefresh = () => loadMeta();
    const onSettings = (e: Event) => {
      const s = (e as CustomEvent).detail;
      if (s?.appName) setAppName(s.appName);
      if (s?.theme) document.documentElement.setAttribute('data-theme', s.theme);
    };
    const onOpenModal = () => setModalOpen(true);

    window.addEventListener('keydown', onKey);
    window.addEventListener('cv:alerts-updated', onRefresh);
    window.addEventListener('cv:settings-updated', onSettings);
    window.addEventListener('cv:open-new-alert', onOpenModal);
    return () => {
      es.close();
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('cv:alerts-updated', onRefresh);
      window.removeEventListener('cv:settings-updated', onSettings);
      window.removeEventListener('cv:open-new-alert', onOpenModal);
    };
  }, []);

  const handleUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (pinInput === pinExpected) {
      sessionStorage.setItem('cv_unlocked', '1');
      setPinRequired(false);
      setPinError('');
    } else {
      setPinError('Incorrect PIN');
    }
  };

  const navContent = (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-2.5 px-4 h-16 border-b border-charcoal-700/80 shrink-0">
        <div className="w-8 h-8 rounded-lg bg-brand/15 border border-brand/40 flex items-center justify-center text-brand shrink-0">
          <Activity className="w-4 h-4" />
        </div>
        {!collapsed && (
          <div className="leading-tight min-w-0">
            <div className="text-sm font-bold tracking-tight text-white truncate">{appName}</div>
            <div className="text-[10px] text-slate-400 uppercase tracking-wider">Crypto Terminal</div>
          </div>
        )}
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="ml-auto lg:hidden p-1.5 text-slate-400 hover:text-white"
          aria-label="Close navigation"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 px-2.5 py-3 space-y-0.5 overflow-y-auto" aria-label="Main navigation">
        {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
          const active = isActive(href);
          return (
            <Link
              key={href}
              href={href}
              title={collapsed ? label : undefined}
              onClick={() => setMobileOpen(false)}
              className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition ${
                active
                  ? 'bg-brand/15 text-brand border border-brand/30'
                  : 'text-slate-300 hover:text-white hover:bg-charcoal-800 border border-transparent'
              } ${collapsed ? 'justify-center px-2' : ''}`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              {!collapsed && <span className="truncate">{label}</span>}
            </Link>
          );
        })}
      </nav>

      <div className="px-3 py-3 border-t border-charcoal-700/80 space-y-2 shrink-0">
        {!collapsed && (
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent('coindekho:test-popup'))}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-1.5 rounded-lg bg-charcoal-800 hover:bg-charcoal-700 border border-charcoal-700 text-xs font-medium text-slate-200 transition"
          >
            <Bell className="w-3.5 h-3.5 text-brand" />
            Test Pop-Up
          </button>
        )}
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          className="hidden lg:flex w-full items-center justify-center gap-1.5 py-1.5 text-[11px] text-slate-400 hover:text-white rounded-lg hover:bg-charcoal-800 transition"
        >
          {collapsed ? <ChevronRight className="w-4 h-4" /> : <><ChevronLeft className="w-3.5 h-3.5" /> Collapse</>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-charcoal-950">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex lg:flex-col lg:fixed lg:inset-y-0 bg-charcoal-900 border-r border-charcoal-700/80 z-30 transition-all ${
          collapsed ? 'lg:w-16' : 'lg:w-60'
        }`}
      >
        {navContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/60" onClick={() => setMobileOpen(false)} />
          <aside className="relative w-64 max-w-[82vw] bg-charcoal-900 border-r border-charcoal-700 h-full z-10">
            {navContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className={`flex-1 flex flex-col min-w-0 transition-all ${collapsed ? 'lg:pl-16' : 'lg:pl-60'}`}>
        {/* Sticky Top Status Bar */}
        <header className="sticky top-0 z-20 h-14 px-3 sm:px-6 bg-charcoal-900/95 backdrop-blur border-b border-charcoal-700/80 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-1.5 -ml-1 rounded-lg text-slate-300 hover:text-white hover:bg-charcoal-800"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-charcoal-800 border border-charcoal-700 text-[11px] font-medium shrink-0">
              <span
                className={`w-2 h-2 rounded-full ${
                  connStatus === 'connected'
                    ? 'bg-bull animate-pulse'
                    : connStatus === 'degraded'
                      ? 'bg-brand'
                      : 'bg-bear'
                }`}
              />
              <span className="capitalize text-slate-200 hidden sm:inline">
                {connStatus === 'connected' ? 'Live Feed' : connStatus}
              </span>
            </div>

            <Link
              href="/alerts"
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-charcoal-800 border border-charcoal-700 text-[11px] text-slate-300 hover:text-white transition"
            >
              <Bell className="w-3 h-3 text-brand" />
              <span className="font-mono font-semibold text-white">{activeAlerts}</span> Active Alerts
            </Link>

            {pulseScore !== null && (
              <div className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-charcoal-800 border border-charcoal-700 text-[11px]">
                <span className="text-slate-400">Pulse:</span>
                <span className={`font-semibold font-mono ${pulseScore >= 52 ? 'text-bull' : pulseScore <= 48 ? 'text-bear' : 'text-brand'}`}>
                  {pulseScore} ({pulseLabel})
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="btn-primary !py-1.5 !px-3 !text-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Alert</span>
              <kbd className="hidden md:inline ml-1 px-1 py-0.5 rounded bg-black/20 text-[10px] font-mono">⌘K</kbd>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>

      <QuickAlertModal open={modalOpen} onClose={() => setModalOpen(false)} />
      <AlertPopupHost />

      {/* Optional PIN Lock Screen */}
      {pinRequired && (
        <div className="fixed inset-0 z-[100] bg-charcoal-950/98 backdrop-blur flex items-center justify-center p-4">
          <form onSubmit={handleUnlock} className="card p-6 w-full max-w-xs space-y-4 text-center">
            <div className="w-12 h-12 mx-auto rounded-xl bg-brand/15 border border-brand/30 flex items-center justify-center text-brand">
              <Lock className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">{appName} Locked</h2>
              <p className="text-xs text-slate-400 mt-1">Enter your security PIN to continue</p>
            </div>
            <input
              type="password"
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              placeholder="PIN"
              className="input-dark w-full text-center font-mono tracking-widest"
              autoFocus
            />
            {pinError && <div className="text-xs text-bear">{pinError}</div>}
            <button type="submit" className="btn-primary w-full">
              Unlock
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
