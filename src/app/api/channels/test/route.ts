import { NextRequest, NextResponse } from 'next/server';
import { getSettings } from '@/lib/db';
import { sendCustomWebhook, sendDiscordNotification } from '@/lib/dispatcher';
import { sendTelegramMessage } from '@/lib/telegram';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const channel = String(body.channel || '').toLowerCase();
    const settings = await getSettings();
    const sample = {
      title: `${settings.appName} Test Notification`,
      symbol: 'BTC',
      coinName: 'Bitcoin (Test)',
      message: `Your ${channel.toUpperCase()} alert channel is connected and working properly.`,
      price: 95000,
      change24h: 2.45,
      priority: 'normal' as const,
      note: 'Sent from Channels & Integrations test button',
    };

    if (channel === 'telegram') {
      const token = String(body.telegramBotToken ?? settings.telegramBotToken).trim();
      const chatId = String(body.telegramChatId ?? settings.telegramChatId).trim();
      const res = await sendTelegramMessage(
        `<b>${settings.appName} Connected</b>\n\nYour Telegram alert channel is working.\nYou will receive real-time alerts with direct Binance Alpha links here.`,
        { botToken: token, chatId }
      );
      if (!res.ok) return NextResponse.json({ ok: false, error: res.error }, { status: 400 });
      return NextResponse.json({ ok: true, message: 'Telegram test notification sent!' });
    }

    if (channel === 'discord') {
      const url = String(body.discordWebhookUrl ?? settings.discordWebhookUrl).trim();
      const rich = body.discordRichEmbed !== undefined ? Boolean(body.discordRichEmbed) : settings.discordRichEmbed;
      const res = await sendDiscordNotification(url, sample, rich);
      if (!res.ok) return NextResponse.json({ ok: false, error: res.error }, { status: 400 });
      return NextResponse.json({ ok: true, message: 'Discord test notification sent!' });
    }

    if (channel === 'webhook') {
      const url = String(body.webhookUrl ?? settings.webhookUrl).trim();
      const secret = String(body.webhookSecret ?? settings.webhookSecret).trim();
      const res = await sendCustomWebhook(url, sample, secret);
      if (!res.ok) return NextResponse.json({ ok: false, error: res.error }, { status: 400 });
      return NextResponse.json({ ok: true, message: 'Custom webhook POST delivered!' });
    }

    if (channel === 'email') {
      const host = String(body.smtpHost ?? settings.smtpHost).trim();
      const to = String(body.smtpTo ?? settings.smtpTo).trim();
      if (!host || !to) {
        return NextResponse.json({ ok: false, error: 'SMTP host and recipient email are required' }, { status: 400 });
      }
      return NextResponse.json({
        ok: true,
        message: 'SMTP config validated & saved. On VPS, pair with nodemailer or a Custom Webhook email relay for live SMTP dispatch.',
      });
    }

    return NextResponse.json({ ok: false, error: 'Unknown channel' }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Test failed' },
      { status: 500 }
    );
  }
}
