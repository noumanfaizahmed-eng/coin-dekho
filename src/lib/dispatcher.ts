import { getSettings } from './db';
import { binanceAlphaUrl, fmtPrice } from './format';
import { sendTelegramMessage } from './telegram';
import type { AlertChannel, AlertPriority, AppSettings } from './types';

export interface DispatchPayload {
  title: string;
  symbol: string;
  coinName: string;
  message: string;
  price: number;
  change24h?: number;
  priority?: AlertPriority;
  chain?: string;
  contractAddress?: string;
  logo?: string;
  note?: string;
  dedupeKey?: string;
  cooldownMs?: number;
}

export interface ChannelResult {
  ok: boolean;
  error?: string;
}

export interface DispatchResults {
  telegram?: ChannelResult;
  discord?: ChannelResult;
  webhook?: ChannelResult;
  email?: ChannelResult;
  deliveryStatus: 'sent' | 'partial' | 'failed' | 'local';
}

export function isQuietHoursActive(settings: AppSettings): boolean {
  if (!settings.quietHoursEnabled) return false;
  try {
    const fmt = new Intl.DateTimeFormat('en-GB', {
      timeZone: settings.timezone || 'UTC',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    const nowHm = fmt.format(new Date()); // "HH:mm"
    const start = settings.quietHoursStart || '23:00';
    const end = settings.quietHoursEnd || '07:00';
    if (start === end) return false;
    if (start < end) return nowHm >= start && nowHm < end;
    return nowHm >= start || nowHm < end;
  } catch {
    return false;
  }
}

export async function sendDiscordNotification(
  webhookUrl: string,
  payload: DispatchPayload,
  richEmbed = true
): Promise<ChannelResult> {
  if (!webhookUrl || !/^https:\/\/(discord\.com|discordapp\.com)\/api\/webhooks\//.test(webhookUrl)) {
    return { ok: false, error: 'Invalid Discord webhook URL' };
  }
  const alphaUrl = binanceAlphaUrl(payload.chain, payload.contractAddress);
  const color =
    payload.priority === 'critical' ? 0xf6465d : payload.priority === 'low' ? 0x3b82f6 : 0xf0b90b;

  const body = richEmbed
    ? {
        embeds: [
          {
            title: `${payload.symbol} — ${payload.title}`,
            url: alphaUrl,
            description: `${payload.message}${payload.note ? `\n\n**Note:** ${payload.note}` : ''}`,
            color,
            fields: [
              { name: 'Price', value: fmtPrice(payload.price), inline: true },
              ...(payload.change24h !== undefined
                ? [{ name: '24h Change', value: `${payload.change24h >= 0 ? '+' : ''}${payload.change24h.toFixed(2)}%`, inline: true }]
                : []),
              { name: 'Open', value: `[Binance Alpha ↗](${alphaUrl})`, inline: true },
            ],
            timestamp: new Date().toISOString(),
          },
        ],
      }
    : {
        content: `**${payload.title}** | **${payload.symbol}**: ${payload.message} (${fmtPrice(payload.price)}) — ${alphaUrl}`,
      };

  try {
    const res = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) return { ok: false, error: `Discord HTTP ${res.status}` };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Discord fetch failed' };
  }
}

export async function sendCustomWebhook(
  webhookUrl: string,
  payload: DispatchPayload,
  secret = ''
): Promise<ChannelResult> {
  if (!webhookUrl || !/^https?:\/\//.test(webhookUrl)) {
    return { ok: false, error: 'Invalid webhook URL' };
  }
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (secret) headers['X-Alert-Secret'] = secret;

  try {
    const res = await fetch(webhookUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        event: 'alert_triggered',
        timestamp: new Date().toISOString(),
        symbol: payload.symbol,
        name: payload.coinName,
        title: payload.title,
        message: payload.message,
        price: payload.price,
        change24h: payload.change24h,
        priority: payload.priority || 'normal',
        note: payload.note || '',
        binanceUrl: binanceAlphaUrl(payload.chain, payload.contractAddress),
      }),
    });
    if (!res.ok) return { ok: false, error: `Webhook HTTP ${res.status}` };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Webhook request failed' };
  }
}

export async function dispatchAlertChannels(
  channels: AlertChannel[],
  payload: DispatchPayload,
  settingsInput?: AppSettings
): Promise<DispatchResults> {
  const settings = settingsInput || (await getSettings());
  const results: DispatchResults = { deliveryStatus: 'local' };
  const externalAttempted: boolean[] = [];

  if (channels.includes('telegram') && settings.telegramEnabled && settings.telegramBotToken && settings.telegramChatId) {
    const alphaUrl = binanceAlphaUrl(payload.chain, payload.contractAddress);
    const tgText =
      `<b>${payload.title}</b>\n` +
      `<b>${payload.symbol}</b> (${payload.coinName})\n` +
      `${payload.message}\n` +
      (payload.note ? `<i>Note: ${payload.note}</i>\n` : '') +
      `Price: <code>${fmtPrice(payload.price)}</code>` +
      (payload.change24h !== undefined ? ` | 24h: ${payload.change24h >= 0 ? '+' : ''}${payload.change24h.toFixed(2)}%` : '') +
      `\n<a href="${alphaUrl}">Open ${payload.symbol} on Binance Alpha ↗</a>`;

    const res = await sendTelegramMessage(tgText, {
      dedupeKey: payload.dedupeKey,
      cooldownMs: payload.cooldownMs,
    });
    results.telegram = { ok: res.ok && !res.skipped, error: res.error };
    if (!res.skipped) externalAttempted.push(res.ok);
  }

  if (channels.includes('discord') && settings.discordEnabled && settings.discordWebhookUrl) {
    const res = await sendDiscordNotification(settings.discordWebhookUrl, payload, settings.discordRichEmbed);
    results.discord = res;
    externalAttempted.push(res.ok);
  }

  if (channels.includes('webhook') && settings.webhookEnabled && settings.webhookUrl) {
    const res = await sendCustomWebhook(settings.webhookUrl, payload, settings.webhookSecret);
    results.webhook = res;
    externalAttempted.push(res.ok);
  }

  if (channels.includes('email') && settings.emailEnabled && settings.smtpHost && settings.smtpTo) {
    // Lightweight zero-dependency notice until an SMTP relay or mailer is configured
    results.email = {
      ok: false,
      error: 'SMTP saved — install nodemailer or route via Custom Webhook on VPS for live email delivery',
    };
  }

  if (externalAttempted.length === 0) {
    results.deliveryStatus = 'local';
  } else if (externalAttempted.every(Boolean)) {
    results.deliveryStatus = 'sent';
  } else if (externalAttempted.some(Boolean)) {
    results.deliveryStatus = 'partial';
  } else {
    results.deliveryStatus = 'failed';
  }

  return results;
}
