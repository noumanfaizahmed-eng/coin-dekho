import { NextResponse } from 'next/server';
import { getAlerts, getMarketActivity, getSettings, getTriggeredTodayCount } from '@/lib/db';
import { binanceAlphaUrl } from '@/lib/format';
import { getEngineStatus, getLiveCoins } from '@/lib/market';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const [coins, rawActivity, rawAlerts, triggeredToday, settings] = await Promise.all([
      getLiveCoins(),
      getMarketActivity(20),
      getAlerts(),
      getTriggeredTodayCount(),
      getSettings(),
    ]);

    const coinMap = new Map(coins.map((c) => [c.id, c]));

    const activity = rawActivity.map((ev) => {
      const c = coinMap.get(ev.coinId);
      return {
        ...ev,
        logo: c?.logo || ev.logo || '',
        chain: c?.chain || '',
        contractAddress: c?.contractAddress || '',
        binanceUrl: binanceAlphaUrl(c?.chain, c?.contractAddress),
      };
    });

    const enrichedAlerts = rawAlerts.map((a) => {
      const c = coinMap.get(a.coinId);
      const currentPrice = c?.price || 0;
      const distancePct =
        currentPrice > 0 && a.threshold > 0 && (a.conditionType === 'price_above' || a.conditionType === 'price_below')
          ? Number((((a.threshold - currentPrice) / currentPrice) * 100).toFixed(2))
          : null;
      return {
        ...a,
        logo: c?.logo || '',
        chain: c?.chain || '',
        contractAddress: c?.contractAddress || '',
        binanceUrl: binanceAlphaUrl(c?.chain, c?.contractAddress),
        currentPrice,
        distancePct,
      };
    });

    const connectedChannels = [
      settings.telegramEnabled && settings.telegramBotToken && settings.telegramChatId,
      settings.discordEnabled && settings.discordWebhookUrl,
      settings.browserPushEnabled,
      settings.webhookEnabled && settings.webhookUrl,
      settings.emailEnabled && settings.smtpHost && settings.smtpTo,
    ].filter(Boolean).length;

    const gainersCount = coins.filter((c) => c.change24h > 0).length;
    const losersCount = coins.filter((c) => c.change24h < 0).length;
    const pulseScore = coins.length ? Math.round((gainersCount / coins.length) * 100) : 50;
    const pulseLabel =
      pulseScore >= 65 ? 'Bullish' : pulseScore >= 52 ? 'Greed' : pulseScore <= 35 ? 'Fear' : pulseScore <= 48 ? 'Bearish' : 'Neutral';

    return NextResponse.json({
      stats: {
        totalCoins: coins.length,
        activeAlerts: rawAlerts.filter((a) => a.enabled).length,
        triggeredToday,
        connectedChannels,
        totalVolume24h: coins.reduce((s, c) => s + c.volume24h, 0),
        totalMarketCap: coins.reduce((s, c) => s + c.marketCap, 0),
        gainersCount,
        losersCount,
        avgChange24h: coins.length
          ? Number((coins.reduce((s, c) => s + c.change24h, 0) / coins.length).toFixed(2))
          : 0,
        pulseScore,
        pulseLabel,
      },
      ticker: coins.slice(0, 10),
      topGainers: [...coins].sort((a, b) => b.change24h - a.change24h).slice(0, 6),
      topLosers: [...coins].sort((a, b) => a.change24h - b.change24h).slice(0, 6),
      topVolume: [...coins].sort((a, b) => b.volume24h - a.volume24h).slice(0, 8),
      activeAlerts: enrichedAlerts,
      activity,
      engine: getEngineStatus(),
      appName: settings.appName,
      updatedAt: Date.now(),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load dashboard' },
      { status: 502 }
    );
  }
}
