import { NextResponse } from 'next/server';
import { clearDiagnostics, getDiagnostics } from '@/lib/db';
import { getEngineStatus } from '@/lib/market';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const logs = await getDiagnostics(60);
    const engine = getEngineStatus();
    const mem = process.memoryUsage();
    return NextResponse.json({
      engine,
      uptimeSec: Math.floor(process.uptime()),
      memoryMb: {
        rss: Math.round(mem.rss / 1024 / 1024),
        heapUsed: Math.round(mem.heapUsed / 1024 / 1024),
        heapTotal: Math.round(mem.heapTotal / 1024 / 1024),
      },
      nodeVersion: process.version,
      logs,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load diagnostics' },
      { status: 500 }
    );
  }
}

export async function DELETE() {
  await clearDiagnostics();
  return NextResponse.json({ ok: true });
}
