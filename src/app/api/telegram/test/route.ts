import { NextRequest, NextResponse } from 'next/server';
import { sendTelegramMessage } from '@/lib/telegram';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const result = await sendTelegramMessage(
      '<b>Coin Dekho Connected</b>\nYour Telegram alerts are active and working properly.',
      {
        botToken: body.botToken ? String(body.botToken) : undefined,
        chatId: body.chatId ? String(body.chatId) : undefined,
      }
    );
    if (!result.ok) {
      return NextResponse.json({ ok: false, error: result.error }, { status: 400 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Failed to send test message' },
      { status: 500 }
    );
  }
}
