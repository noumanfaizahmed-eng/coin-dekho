import { getSettings } from './db';

const recentDedupe = new Map<string, number>();

export async function sendTelegramMessage(
  text: string,
  options?: { botToken?: string; chatId?: string; dedupeKey?: string; cooldownMs?: number }
): Promise<{ ok: boolean; skipped?: boolean; error?: string }> {
  const settings = await getSettings();
  const token = (options?.botToken ?? settings.telegramBotToken).trim();
  const chatId = (options?.chatId ?? settings.telegramChatId).trim();

  if (!token || !chatId) {
    return { ok: false, error: 'Telegram bot token or chat ID not configured' };
  }

  // Deduplication check so duplicate alerts are never sent
  if (options?.dedupeKey) {
    const now = Date.now();
    const last = recentDedupe.get(options.dedupeKey) || 0;
    const cd = options.cooldownMs ?? settings.defaultCooldownMinutes * 60_000;
    if (now - last < cd) {
      return { ok: true, skipped: true };
    }
    recentDedupe.set(options.dedupeKey, now);
  }

  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.description || `Telegram HTTP ${res.status}` };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}
