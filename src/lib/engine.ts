import { getSettings, logDiagnostic } from './db';
import { getEngineStatus, getLiveCoins } from './market';

declare global {
  // eslint-disable-next-line no-var
  var __cvEngineStarted: boolean | undefined;
  // eslint-disable-next-line no-var
  var __cvEngineTimer: ReturnType<typeof setTimeout> | undefined;
}

async function tick(): Promise<void> {
  const status = getEngineStatus();
  let delayMs = 20_000;

  try {
    const settings = await getSettings();
    delayMs = Math.max(5, settings.pollingIntervalSec || 20) * 1000;
    await getLiveCoins(true);
    status.nextPollMs = delayMs;
  } catch (err) {
    const attempts = Math.min(status.reconnectAttempts, 6);
    delayMs = Math.min(60_000, 5_000 * Math.pow(2, attempts));
    status.nextPollMs = delayMs;
    logDiagnostic('warn', 'engine', `Retry scheduled in ${Math.round(delayMs / 1000)}s: ${err instanceof Error ? err.message : 'unknown'}`);
  } finally {
    global.__cvEngineTimer = setTimeout(() => {
      void tick();
    }, delayMs);
  }
}

export function startBackgroundEngine(): void {
  if (global.__cvEngineStarted) return;
  global.__cvEngineStarted = true;
  logDiagnostic('info', 'engine', '24/7 background alert engine started');
  // Slight initial delay so server boot completes cleanly
  global.__cvEngineTimer = setTimeout(() => {
    void tick();
  }, 1500);
}
