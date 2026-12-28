import type { Metadata } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import './globals.css';
import { SidebarShell } from '@/components/SidebarShell';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' });
const mono = JetBrains_Mono({ subsets: ['latin'], variable: '--font-mono' });

export const metadata: Metadata = {
  title: 'Coin Dekho — Simple Live Crypto Market Monitor',
  description: 'Lightweight cryptocurrency monitoring dashboard with Market Radar, Personal Alerts, Consolidation & Technical Scanners, Watchlist, and Telegram Alerts.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${mono.variable} dark`}>
      <body className="font-sans bg-charcoal-950 text-slate-100 min-h-screen">
        <SidebarShell>{children}</SidebarShell>
      </body>
    </html>
  );
}
