export function fmtPrice(value: number | null | undefined): string {
  const n = Number(value);
  if (!Number.isFinite(n) || n === 0) return '$0.00';
  if (n >= 1000) return `$${n.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
  if (n >= 1) return `$${n.toFixed(4).replace(/\.?0+$/, '')}`;
  if (n >= 0.01) return `$${n.toFixed(5).replace(/\.?0+$/, '')}`;
  if (n >= 0.0001) return `$${n.toFixed(7).replace(/\.?0+$/, '')}`;
  return `$${n.toPrecision(4)}`;
}

export function fmtCompactUsd(value: number | null | undefined): string {
  const n = Number(value);
  if (!Number.isFinite(n) || n === 0) return '$0';
  const abs = Math.abs(n);
  if (abs >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `$${(n / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `$${(n / 1e3).toFixed(1)}K`;
  return `$${n.toFixed(0)}`;
}

export function fmtPct(value: number | null | undefined): string {
  const n = Number(value);
  if (!Number.isFinite(n)) return '0.00%';
  return `${n >= 0 ? '+' : ''}${n.toFixed(2)}%`;
}

export function fmtRelTime(ts: number): string {
  const sec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (sec < 60) return `${sec}s ago`;
  if (sec < 3600) return `${Math.floor(sec / 60)}m ago`;
  if (sec < 86400) return `${Math.floor(sec / 3600)}h ago`;
  return `${Math.floor(sec / 86400)}d ago`;
}

export function avatarColor(symbol: string): string {
  const colors = ['#3B82F6', '#10B981', '#F59E0B', '#06B6D4', '#EC4899', '#8B5CF6', '#14B8A6'];
  let h = 0;
  for (let i = 0; i < symbol.length; i++) h = (h * 31 + symbol.charCodeAt(i)) >>> 0;
  return colors[h % colors.length];
}

export function binanceAlphaUrl(chain?: string, contractAddress?: string): string {
  const ch = (chain || '').trim().toLowerCase();
  const ca = (contractAddress || '').trim();
  if (ch && ca) {
    return `https://www.binance.com/en/alpha/${encodeURIComponent(ch)}/${encodeURIComponent(ca)}`;
  }
  return 'https://www.binance.com/en/alpha';
}
