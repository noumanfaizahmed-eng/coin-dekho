'use client';

import { useState } from 'react';
import { avatarColor } from '@/lib/format';

export function CoinAvatar({
  symbol,
  logo,
  size = 32,
}: {
  symbol: string;
  logo?: string;
  size?: number;
}) {
  const [broken, setBroken] = useState(false);
  const letter = (symbol || '?').slice(0, 1).toUpperCase();
  const bg = avatarColor(symbol || 'C');

  if (logo && /^https?:\/\//.test(logo) && !broken) {
    const proxied = `/api/logo?url=${encodeURIComponent(logo)}`;
    return (
      <img
        src={proxied}
        alt={symbol}
        width={size}
        height={size}
        loading="lazy"
        onError={() => setBroken(true)}
        className="rounded-full object-cover bg-charcoal-800 shrink-0"
        style={{ width: size, height: size }}
      />
    );
  }

  return (
    <span
      className="rounded-full inline-flex items-center justify-center font-bold text-slate-950 shrink-0 select-none"
      style={{ width: size, height: size, backgroundColor: bg, fontSize: Math.max(11, Math.round(size * 0.42)) }}
    >
      {letter}
    </span>
  );
}
