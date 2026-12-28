import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type {
  AlertChannel,
  AlertCondition,
  AlertHistoryItem,
  AlertMode,
  AlertPriority,
  AppSettings,
  DiagnosticLog,
  PersonalAlert,
  RadarEvent,
  WatchlistItem,
} from './types';

declare global {
  // eslint-disable-next-line no-var
  var __cvSqliteDb: DatabaseSync | undefined;
  // eslint-disable-next-line no-var
  var __cvSqliteReady: boolean | undefined;
}

const DB_PATH = process.env.SQLITE_DB_PATH || path.join(process.cwd(), 'data', 'coinsvigil.db');

export const DEFAULT_SETTINGS: AppSettings = {
  appName: 'Coin Dekho',
  defaultCurrency: 'USDT',
  timezone: 'Asia/Karachi',
  dateFormat: 'YYYY-MM-DD HH:mm',
  theme: 'dark',
  pollingIntervalSec: 20,

  defaultCooldownMinutes: 15,
  defaultTimeframe: '1h',
  maxAlertsPerMinute: 10,
  autoDisableAfterTrigger: false,
  quietHoursEnabled: false,
  quietHoursStart: '23:00',
  quietHoursEnd: '07:00',

  exchangeAlphaEnabled: true,
  customApiBaseUrl: '',
  proxyUrl: '',
  wsReconnectMaxSec: 60,

  telegramEnabled: false,
  telegramBotToken: '',
  telegramChatId: '',

  discordEnabled: false,
  discordWebhookUrl: '',
  discordRichEmbed: true,

  browserPushEnabled: true,
  soundEnabled: true,
  soundVolume: 65,
  soundType: 'chime',

  webhookEnabled: false,
  webhookUrl: '',
  webhookSecret: '',

  emailEnabled: false,
  smtpHost: '',
  smtpPort: 587,
  smtpUser: '',
  smtpPass: '',
  smtpTo: '',

  pinLockEnabled: false,
  pinCode: '',
};

function getDb(): DatabaseSync {
  if (!global.__cvSqliteDb) {
    fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
    const db = new DatabaseSync(DB_PATH);
    db.exec('PRAGMA journal_mode = WAL;');
    db.exec('PRAGMA busy_timeout = 5000;');
    db.exec('PRAGMA foreign_keys = ON;');
    global.__cvSqliteDb = db;
  }
  if (!global.__cvSqliteReady) {
    initSchema(global.__cvSqliteDb);
    global.__cvSqliteReady = true;
  }
  return global.__cvSqliteDb;
}

function initSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS watchlist (
      coin_id TEXT PRIMARY KEY,
      symbol TEXT NOT NULL,
      name TEXT NOT NULL,
      chain TEXT NOT NULL DEFAULT '',
      logo TEXT NOT NULL DEFAULT '',
      entry_zone TEXT NOT NULL DEFAULT '',
      exit_zone TEXT NOT NULL DEFAULT '',
      note TEXT NOT NULL DEFAULT '',
      added_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS alerts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      coin_id TEXT NOT NULL,
      symbol TEXT NOT NULL,
      name TEXT NOT NULL,
      exchange TEXT NOT NULL DEFAULT 'Binance Alpha',
      condition_type TEXT NOT NULL,
      threshold REAL NOT NULL DEFAULT 0,
      timeframe TEXT NOT NULL DEFAULT '1h',
      mode TEXT NOT NULL DEFAULT 'recurring',
      cooldown_minutes INTEGER NOT NULL DEFAULT 15,
      note TEXT NOT NULL DEFAULT '',
      priority TEXT NOT NULL DEFAULT 'normal',
      channels_json TEXT NOT NULL DEFAULT '["browser","telegram"]',
      enabled INTEGER NOT NULL DEFAULT 1,
      trigger_count INTEGER NOT NULL DEFAULT 0,
      last_triggered_at INTEGER,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS alert_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      alert_id INTEGER,
      coin_id TEXT NOT NULL,
      symbol TEXT NOT NULL,
      name TEXT NOT NULL,
      exchange TEXT NOT NULL DEFAULT 'Binance Alpha',
      condition_type TEXT NOT NULL,
      message TEXT NOT NULL,
      trigger_price REAL NOT NULL DEFAULT 0,
      priority TEXT NOT NULL DEFAULT 'normal',
      channels_json TEXT NOT NULL DEFAULT '[]',
      delivery_status TEXT NOT NULL DEFAULT 'local',
      telegram_sent INTEGER NOT NULL DEFAULT 0,
      discord_sent INTEGER NOT NULL DEFAULT 0,
      webhook_sent INTEGER NOT NULL DEFAULT 0,
      email_sent INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      FOREIGN KEY(alert_id) REFERENCES alerts(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS market_activity (
      id TEXT PRIMARY KEY,
      coin_id TEXT NOT NULL,
      symbol TEXT NOT NULL,
      name TEXT NOT NULL,
      logo TEXT NOT NULL DEFAULT '',
      event_type TEXT NOT NULL,
      change_pct REAL NOT NULL DEFAULT 0,
      volume_ratio REAL NOT NULL DEFAULT 1,
      price REAL NOT NULL DEFAULT 0,
      detail TEXT NOT NULL,
      timeframe TEXT NOT NULL DEFAULT '5m',
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS known_tokens (
      coin_id TEXT PRIMARY KEY,
      symbol TEXT NOT NULL,
      name TEXT NOT NULL,
      chain TEXT NOT NULL DEFAULT '',
      contract_address TEXT NOT NULL DEFAULT '',
      logo TEXT NOT NULL DEFAULT '',
      first_seen_at INTEGER NOT NULL,
      last_seen_at INTEGER NOT NULL,
      is_delisted INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS system_diagnostics (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      level TEXT NOT NULL,
      source TEXT NOT NULL,
      status_code INTEGER,
      message TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
  `);
}

export async function ensureSchema(): Promise<void> {
  getDb();
}

function parseChannels(raw: unknown): AlertChannel[] {
  try {
    const arr = JSON.parse(String(raw || '[]'));
    if (Array.isArray(arr)) return arr as AlertChannel[];
  } catch {
    // ignore
  }
  return ['browser', 'telegram'];
}

function mapAlert(r: Record<string, unknown>): PersonalAlert {
  return {
    id: Number(r.id),
    coinId: String(r.coin_id),
    symbol: String(r.symbol),
    name: String(r.name),
    exchange: String(r.exchange || 'Binance Alpha'),
    conditionType: String(r.condition_type) as AlertCondition,
    threshold: Number(r.threshold || 0),
    timeframe: String(r.timeframe || '1h'),
    mode: (String(r.mode || 'recurring') === 'once' ? 'once' : 'recurring') as AlertMode,
    cooldownMinutes: Number(r.cooldown_minutes || 15),
    note: String(r.note || ''),
    priority: (['low', 'normal', 'critical'].includes(String(r.priority))
      ? String(r.priority)
      : 'normal') as AlertPriority,
    channels: parseChannels(r.channels_json),
    enabled: Boolean(r.enabled),
    triggerCount: Number(r.trigger_count || 0),
    lastTriggeredAt: r.last_triggered_at != null ? Number(r.last_triggered_at) : null,
    createdAt: Number(r.created_at),
    updatedAt: Number(r.updated_at || r.created_at),
  };
}

function mapHistory(r: Record<string, unknown>): AlertHistoryItem {
  return {
    id: Number(r.id),
    alertId: r.alert_id != null ? Number(r.alert_id) : null,
    coinId: String(r.coin_id),
    symbol: String(r.symbol),
    name: String(r.name),
    exchange: String(r.exchange || 'Binance Alpha'),
    conditionType: String(r.condition_type),
    message: String(r.message),
    triggerPrice: Number(r.trigger_price || 0),
    priority: (['low', 'normal', 'critical'].includes(String(r.priority))
      ? String(r.priority)
      : 'normal') as AlertPriority,
    channels: parseChannels(r.channels_json),
    deliveryStatus: (['sent', 'partial', 'failed', 'local'].includes(String(r.delivery_status))
      ? String(r.delivery_status)
      : 'local') as AlertHistoryItem['deliveryStatus'],
    telegramSent: Boolean(r.telegram_sent),
    discordSent: Boolean(r.discord_sent),
    webhookSent: Boolean(r.webhook_sent),
    emailSent: Boolean(r.email_sent),
    createdAt: Number(r.created_at),
  };
}

// ── Watchlist ──
export async function getWatchlist(): Promise<WatchlistItem[]> {
  const rows = getDb()
    .prepare('SELECT coin_id, symbol, name, chain, logo, entry_zone, exit_zone, note, added_at FROM watchlist ORDER BY added_at DESC')
    .all();
  return rows.map((r) => ({
    coinId: String(r.coin_id),
    symbol: String(r.symbol),
    name: String(r.name),
    chain: String(r.chain || ''),
    logo: String(r.logo || ''),
    entryZone: String(r.entry_zone || ''),
    exitZone: String(r.exit_zone || ''),
    note: String(r.note || ''),
    addedAt: Number(r.added_at),
  }));
}

export async function addWatchlistItem(item: {
  coinId: string;
  symbol: string;
  name: string;
  chain?: string;
  logo?: string;
  entryZone?: string;
  exitZone?: string;
  note?: string;
}): Promise<WatchlistItem[]> {
  getDb()
    .prepare(
      `INSERT INTO watchlist (coin_id, symbol, name, chain, logo, entry_zone, exit_zone, note, added_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(coin_id) DO UPDATE SET
         symbol = excluded.symbol,
         name = excluded.name,
         chain = excluded.chain,
         logo = excluded.logo,
         entry_zone = COALESCE(NULLIF(excluded.entry_zone, ''), watchlist.entry_zone),
         exit_zone = COALESCE(NULLIF(excluded.exit_zone, ''), watchlist.exit_zone),
         note = COALESCE(NULLIF(excluded.note, ''), watchlist.note)`
    )
    .run(
      item.coinId,
      item.symbol,
      item.name,
      item.chain || '',
      item.logo || '',
      item.entryZone || '',
      item.exitZone || '',
      item.note || '',
      Date.now()
    );
  return getWatchlist();
}

export async function updateWatchlistZones(
  coinId: string,
  patch: { entryZone?: string; exitZone?: string; note?: string }
): Promise<WatchlistItem[]> {
  const db = getDb();
  const existing = db.prepare('SELECT * FROM watchlist WHERE coin_id = ?').get(coinId);
  if (existing) {
    db.prepare('UPDATE watchlist SET entry_zone = ?, exit_zone = ?, note = ? WHERE coin_id = ?').run(
      patch.entryZone !== undefined ? patch.entryZone : String(existing.entry_zone || ''),
      patch.exitZone !== undefined ? patch.exitZone : String(existing.exit_zone || ''),
      patch.note !== undefined ? patch.note : String(existing.note || ''),
      coinId
    );
  }
  return getWatchlist();
}

export async function removeWatchlistItem(coinId: string): Promise<WatchlistItem[]> {
  getDb().prepare('DELETE FROM watchlist WHERE coin_id = ?').run(coinId);
  return getWatchlist();
}

// ── Personal Alerts ──
export async function getAlerts(): Promise<PersonalAlert[]> {
  const rows = getDb().prepare('SELECT * FROM alerts ORDER BY created_at DESC').all();
  return rows.map(mapAlert);
}

export async function getAlertById(id: number): Promise<PersonalAlert | null> {
  const row = getDb().prepare('SELECT * FROM alerts WHERE id = ?').get(id);
  return row ? mapAlert(row) : null;
}

export async function createAlert(input: {
  coinId: string;
  symbol: string;
  name: string;
  exchange?: string;
  conditionType: AlertCondition;
  threshold: number;
  timeframe?: string;
  mode?: AlertMode;
  cooldownMinutes?: number;
  note?: string;
  priority?: AlertPriority;
  channels?: AlertChannel[];
  enabled?: boolean;
}): Promise<PersonalAlert> {
  const now = Date.now();
  const channels = input.channels && input.channels.length ? input.channels : (['browser', 'telegram'] as AlertChannel[]);
  const res = getDb()
    .prepare(
      `INSERT INTO alerts (
        coin_id, symbol, name, exchange, condition_type, threshold, timeframe,
        mode, cooldown_minutes, note, priority, channels_json, enabled,
        trigger_count, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`
    )
    .run(
      input.coinId,
      input.symbol,
      input.name,
      input.exchange || 'Binance Alpha',
      input.conditionType,
      Number.isFinite(input.threshold) ? input.threshold : 0,
      input.timeframe || '1h',
      input.mode === 'once' ? 'once' : 'recurring',
      Math.max(1, Math.min(10080, Number(input.cooldownMinutes) || 15)),
      String(input.note || '').slice(0, 240),
      (['low', 'normal', 'critical'].includes(String(input.priority)) ? input.priority : 'normal') as AlertPriority,
      JSON.stringify(channels),
      input.enabled === false ? 0 : 1,
      now,
      now
    );
  const created = await getAlertById(Number(res.lastInsertRowid));
  if (!created) throw new Error('Failed to read created alert');
  return created;
}

export async function updateAlert(
  id: number,
  patch: Partial<{
    conditionType: AlertCondition;
    threshold: number;
    timeframe: string;
    mode: AlertMode;
    cooldownMinutes: number;
    note: string;
    priority: AlertPriority;
    channels: AlertChannel[];
    enabled: boolean;
  }>
): Promise<PersonalAlert | null> {
  const existing = await getAlertById(id);
  if (!existing) return null;
  const now = Date.now();
  getDb()
    .prepare(
      `UPDATE alerts SET
        condition_type = ?,
        threshold = ?,
        timeframe = ?,
        mode = ?,
        cooldown_minutes = ?,
        note = ?,
        priority = ?,
        channels_json = ?,
        enabled = ?,
        updated_at = ?
      WHERE id = ?`
    )
    .run(
      patch.conditionType ?? existing.conditionType,
      patch.threshold !== undefined ? patch.threshold : existing.threshold,
      patch.timeframe ?? existing.timeframe,
      patch.mode ?? existing.mode,
      patch.cooldownMinutes !== undefined ? Math.max(1, Math.min(10080, patch.cooldownMinutes)) : existing.cooldownMinutes,
      patch.note !== undefined ? String(patch.note).slice(0, 240) : existing.note,
      patch.priority ?? existing.priority,
      JSON.stringify(patch.channels ?? existing.channels),
      patch.enabled !== undefined ? (patch.enabled ? 1 : 0) : existing.enabled ? 1 : 0,
      now,
      id
    );
  return getAlertById(id);
}

export async function toggleAlert(id: number, enabled: boolean): Promise<PersonalAlert | null> {
  return updateAlert(id, { enabled });
}

export async function deleteAlert(id: number): Promise<boolean> {
  const res = getDb().prepare('DELETE FROM alerts WHERE id = ?').run(id);
  return Number(res.changes) > 0;
}

export async function markAlertTriggered(id: number, ts: number, disableAfter = false): Promise<void> {
  getDb()
    .prepare(
      `UPDATE alerts
       SET last_triggered_at = ?, trigger_count = trigger_count + 1, enabled = CASE WHEN ? THEN 0 ELSE enabled END, updated_at = ?
       WHERE id = ?`
    )
    .run(ts, disableAfter ? 1 : 0, ts, id);
}

// ── Alert History ──
export async function getAlertHistory(limit = 200): Promise<AlertHistoryItem[]> {
  const rows = getDb()
    .prepare('SELECT * FROM alert_history ORDER BY created_at DESC LIMIT ?')
    .all(Math.min(1000, Math.max(1, limit)));
  return rows.map(mapHistory);
}

export async function getTriggeredTodayCount(): Promise<number> {
  const since = Date.now() - 24 * 60 * 60_000;
  const row = getDb()
    .prepare('SELECT COUNT(*) as cnt FROM alert_history WHERE created_at >= ?')
    .get(since);
  return Number(row?.cnt || 0);
}

export async function recordAlertHistory(entry: {
  alertId: number | null;
  coinId: string;
  symbol: string;
  name: string;
  exchange?: string;
  conditionType: string;
  message: string;
  triggerPrice: number;
  priority?: AlertPriority;
  channels?: AlertChannel[];
  deliveryStatus?: AlertHistoryItem['deliveryStatus'];
  telegramSent?: boolean;
  discordSent?: boolean;
  webhookSent?: boolean;
  emailSent?: boolean;
}): Promise<AlertHistoryItem> {
  const now = Date.now();
  const res = getDb()
    .prepare(
      `INSERT INTO alert_history (
        alert_id, coin_id, symbol, name, exchange, condition_type, message,
        trigger_price, priority, channels_json, delivery_status,
        telegram_sent, discord_sent, webhook_sent, email_sent, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      entry.alertId,
      entry.coinId,
      entry.symbol,
      entry.name,
      entry.exchange || 'Binance Alpha',
      entry.conditionType,
      entry.message,
      entry.triggerPrice,
      entry.priority || 'normal',
      JSON.stringify(entry.channels || ['browser']),
      entry.deliveryStatus || 'local',
      entry.telegramSent ? 1 : 0,
      entry.discordSent ? 1 : 0,
      entry.webhookSent ? 1 : 0,
      entry.emailSent ? 1 : 0,
      now
    );
  const row = getDb().prepare('SELECT * FROM alert_history WHERE id = ?').get(Number(res.lastInsertRowid));
  return mapHistory(row!);
}

export async function clearAlertHistory(): Promise<void> {
  getDb().prepare('DELETE FROM alert_history').run();
}

// ── Settings ──
export async function getSettings(): Promise<AppSettings> {
  const rows = getDb().prepare('SELECT key, value FROM settings').all();
  const map = new Map<string, string>(rows.map((r) => [String(r.key), String(r.value)]));
  const bool = (k: keyof AppSettings, def: boolean) =>
    map.has(k) ? map.get(k) === 'true' : def;
  const num = (k: keyof AppSettings, def: number) => {
    const v = Number(map.get(k));
    return map.has(k) && Number.isFinite(v) ? v : def;
  };
  const str = (k: keyof AppSettings, def: string) => map.get(k) ?? def;

  return {
    appName: str('appName', DEFAULT_SETTINGS.appName),
    defaultCurrency: str('defaultCurrency', DEFAULT_SETTINGS.defaultCurrency),
    timezone: str('timezone', DEFAULT_SETTINGS.timezone),
    dateFormat: str('dateFormat', DEFAULT_SETTINGS.dateFormat),
    theme: str('theme', DEFAULT_SETTINGS.theme) === 'light' ? 'light' : 'dark',
    pollingIntervalSec: Math.max(5, Math.min(300, num('pollingIntervalSec', DEFAULT_SETTINGS.pollingIntervalSec))),

    defaultCooldownMinutes: Math.max(1, Math.min(10080, num('defaultCooldownMinutes', DEFAULT_SETTINGS.defaultCooldownMinutes))),
    defaultTimeframe: str('defaultTimeframe', DEFAULT_SETTINGS.defaultTimeframe),
    maxAlertsPerMinute: Math.max(1, Math.min(120, num('maxAlertsPerMinute', DEFAULT_SETTINGS.maxAlertsPerMinute))),
    autoDisableAfterTrigger: bool('autoDisableAfterTrigger', DEFAULT_SETTINGS.autoDisableAfterTrigger),
    quietHoursEnabled: bool('quietHoursEnabled', DEFAULT_SETTINGS.quietHoursEnabled),
    quietHoursStart: str('quietHoursStart', DEFAULT_SETTINGS.quietHoursStart),
    quietHoursEnd: str('quietHoursEnd', DEFAULT_SETTINGS.quietHoursEnd),

    exchangeAlphaEnabled: bool('exchangeAlphaEnabled', DEFAULT_SETTINGS.exchangeAlphaEnabled),
    customApiBaseUrl: str('customApiBaseUrl', DEFAULT_SETTINGS.customApiBaseUrl),
    proxyUrl: str('proxyUrl', DEFAULT_SETTINGS.proxyUrl),
    wsReconnectMaxSec: Math.max(5, Math.min(300, num('wsReconnectMaxSec', DEFAULT_SETTINGS.wsReconnectMaxSec))),

    telegramEnabled: bool('telegramEnabled', DEFAULT_SETTINGS.telegramEnabled),
    telegramBotToken: str('telegramBotToken', DEFAULT_SETTINGS.telegramBotToken),
    telegramChatId: str('telegramChatId', DEFAULT_SETTINGS.telegramChatId),

    discordEnabled: bool('discordEnabled', DEFAULT_SETTINGS.discordEnabled),
    discordWebhookUrl: str('discordWebhookUrl', DEFAULT_SETTINGS.discordWebhookUrl),
    discordRichEmbed: bool('discordRichEmbed', DEFAULT_SETTINGS.discordRichEmbed),

    browserPushEnabled: bool('browserPushEnabled', DEFAULT_SETTINGS.browserPushEnabled),
    soundEnabled: bool('soundEnabled', DEFAULT_SETTINGS.soundEnabled),
    soundVolume: Math.max(0, Math.min(100, num('soundVolume', DEFAULT_SETTINGS.soundVolume))),
    soundType: (['chime', 'beep', 'sonar', 'bell'].includes(str('soundType', DEFAULT_SETTINGS.soundType))
      ? str('soundType', DEFAULT_SETTINGS.soundType)
      : 'chime') as AppSettings['soundType'],

    webhookEnabled: bool('webhookEnabled', DEFAULT_SETTINGS.webhookEnabled),
    webhookUrl: str('webhookUrl', DEFAULT_SETTINGS.webhookUrl),
    webhookSecret: str('webhookSecret', DEFAULT_SETTINGS.webhookSecret),

    emailEnabled: bool('emailEnabled', DEFAULT_SETTINGS.emailEnabled),
    smtpHost: str('smtpHost', DEFAULT_SETTINGS.smtpHost),
    smtpPort: num('smtpPort', DEFAULT_SETTINGS.smtpPort),
    smtpUser: str('smtpUser', DEFAULT_SETTINGS.smtpUser),
    smtpPass: str('smtpPass', DEFAULT_SETTINGS.smtpPass),
    smtpTo: str('smtpTo', DEFAULT_SETTINGS.smtpTo),

    pinLockEnabled: bool('pinLockEnabled', DEFAULT_SETTINGS.pinLockEnabled),
    pinCode: str('pinCode', DEFAULT_SETTINGS.pinCode),
  };
}

export async function saveSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
  const db = getDb();
  const stmt = db.prepare(
    `INSERT INTO settings (key, value, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
  );
  const now = Date.now();
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined || !(k in DEFAULT_SETTINGS)) continue;
    stmt.run(k, String(v), now);
  }
  return getSettings();
}

// ── Market Activity Events ──
export async function saveMarketActivity(events: RadarEvent[]): Promise<void> {
  if (!events.length) return;
  const db = getDb();
  const stmt = db.prepare(
    `INSERT OR IGNORE INTO market_activity (
      id, coin_id, symbol, name, logo, event_type, change_pct, volume_ratio, price, detail, timeframe, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const ev of events.slice(0, 30)) {
    stmt.run(
      ev.id,
      ev.coinId,
      ev.symbol,
      ev.name,
      ev.logo || '',
      ev.eventType,
      ev.changePct,
      ev.volumeRatio,
      ev.price,
      ev.detail,
      ev.timeframe,
      ev.timestamp
    );
  }
  db.exec(`
    DELETE FROM market_activity
    WHERE id NOT IN (
      SELECT id FROM market_activity ORDER BY created_at DESC LIMIT 400
    )
  `);
}

export async function getMarketActivity(limit = 60): Promise<RadarEvent[]> {
  const rows = getDb()
    .prepare('SELECT * FROM market_activity ORDER BY created_at DESC LIMIT ?')
    .all(Math.min(300, Math.max(1, limit)));
  return rows.map((r) => ({
    id: String(r.id),
    coinId: String(r.coin_id),
    symbol: String(r.symbol),
    name: String(r.name),
    logo: String(r.logo || ''),
    eventType: String(r.event_type) as RadarEvent['eventType'],
    changePct: Number(r.change_pct || 0),
    volumeRatio: Number(r.volume_ratio || 1),
    price: Number(r.price || 0),
    detail: String(r.detail),
    timeframe: String(r.timeframe || '5m'),
    timestamp: Number(r.created_at),
  }));
}

// ── Known Tokens (for New Listings / Delistings Detection) ──
export function syncKnownTokens(
  coins: Array<{ id: string; symbol: string; name: string; chain: string; contractAddress: string; logo: string }>
): { newListings: typeof coins; delisted: Array<{ id: string; symbol: string; name: string; chain: string; contractAddress: string; logo: string }> } {
  const db = getDb();
  const now = Date.now();
  const existingRows = db.prepare('SELECT * FROM known_tokens').all();
  const isInitialSeed = existingRows.length === 0;
  const existingMap = new Map(existingRows.map((r) => [String(r.coin_id), r]));
  const currentIds = new Set(coins.map((c) => c.id));

  const newListings: typeof coins = [];
  const delisted: typeof coins = [];

  const upsert = db.prepare(
    `INSERT INTO known_tokens (coin_id, symbol, name, chain, contract_address, logo, first_seen_at, last_seen_at, is_delisted)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)
     ON CONFLICT(coin_id) DO UPDATE SET
       symbol = excluded.symbol,
       name = excluded.name,
       chain = excluded.chain,
       contract_address = excluded.contract_address,
       logo = excluded.logo,
       last_seen_at = excluded.last_seen_at,
       is_delisted = 0`
  );

  for (const c of coins) {
    const prev = existingMap.get(c.id);
    if (!prev && !isInitialSeed) {
      newListings.push(c);
    }
    upsert.run(c.id, c.symbol, c.name, c.chain || '', c.contractAddress || '', c.logo || '', now, now);
  }

  if (!isInitialSeed && coins.length >= 20) {
    const markDelisted = db.prepare('UPDATE known_tokens SET is_delisted = 1 WHERE coin_id = ?');
    for (const [id, prev] of existingMap.entries()) {
      if (!currentIds.has(id) && !prev.is_delisted) {
        markDelisted.run(id);
        delisted.push({
          id,
          symbol: String(prev.symbol),
          name: String(prev.name),
          chain: String(prev.chain || ''),
          contractAddress: String(prev.contract_address || ''),
          logo: String(prev.logo || ''),
        });
      }
    }
  }

  return { newListings, delisted };
}

// ── System Diagnostics ──
export function logDiagnostic(
  level: DiagnosticLog['level'],
  source: string,
  message: string,
  statusCode: number | null = null
): void {
  const db = getDb();
  db.prepare(
    'INSERT INTO system_diagnostics (level, source, status_code, message, created_at) VALUES (?, ?, ?, ?, ?)'
  ).run(level, source, statusCode, message.slice(0, 500), Date.now());
  db.exec(`
    DELETE FROM system_diagnostics
    WHERE id NOT IN (SELECT id FROM system_diagnostics ORDER BY created_at DESC LIMIT 200)
  `);
}

export async function getDiagnostics(limit = 50): Promise<DiagnosticLog[]> {
  const rows = getDb()
    .prepare('SELECT * FROM system_diagnostics ORDER BY created_at DESC LIMIT ?')
    .all(Math.min(200, Math.max(1, limit)));
  return rows.map((r) => ({
    id: Number(r.id),
    level: (['info', 'warn', 'error'].includes(String(r.level)) ? String(r.level) : 'info') as DiagnosticLog['level'],
    source: String(r.source),
    statusCode: r.status_code != null ? Number(r.status_code) : null,
    message: String(r.message),
    createdAt: Number(r.created_at),
  }));
}

export async function clearDiagnostics(): Promise<void> {
  getDb().prepare('DELETE FROM system_diagnostics').run();
}

// ── Backup / Export / Import / Reset ──
export async function exportFullBackup() {
  return {
    exportedAt: new Date().toISOString(),
    version: '2.0',
    settings: await getSettings(),
    alerts: await getAlerts(),
    watchlist: await getWatchlist(),
    history: await getAlertHistory(500),
  };
}

export async function importFullBackup(payload: {
  settings?: Partial<AppSettings>;
  alerts?: Array<Partial<PersonalAlert>>;
  watchlist?: Array<Partial<WatchlistItem>>;
}): Promise<{ alertsImported: number; watchlistImported: number; settingsUpdated: boolean }> {
  let settingsUpdated = false;
  let alertsImported = 0;
  let watchlistImported = 0;

  if (payload.settings && typeof payload.settings === 'object') {
    await saveSettings(payload.settings);
    settingsUpdated = true;
  }
  if (Array.isArray(payload.alerts)) {
    for (const a of payload.alerts) {
      if (!a.coinId || !a.conditionType) continue;
      await createAlert({
        coinId: String(a.coinId),
        symbol: String(a.symbol || a.coinId),
        name: String(a.name || a.symbol || a.coinId),
        exchange: String(a.exchange || 'Binance Alpha'),
        conditionType: a.conditionType as AlertCondition,
        threshold: Number(a.threshold || 0),
        timeframe: String(a.timeframe || '1h'),
        mode: a.mode === 'once' ? 'once' : 'recurring',
        cooldownMinutes: Number(a.cooldownMinutes || 15),
        note: String(a.note || ''),
        priority: (a.priority as AlertPriority) || 'normal',
        channels: Array.isArray(a.channels) ? (a.channels as AlertChannel[]) : ['browser', 'telegram'],
        enabled: a.enabled !== false,
      });
      alertsImported++;
    }
  }
  if (Array.isArray(payload.watchlist)) {
    for (const w of payload.watchlist) {
      if (!w.coinId) continue;
      await addWatchlistItem({
        coinId: String(w.coinId),
        symbol: String(w.symbol || w.coinId),
        name: String(w.name || w.symbol || w.coinId),
        chain: String(w.chain || ''),
        logo: String(w.logo || ''),
        entryZone: String(w.entryZone || ''),
        exitZone: String(w.exitZone || ''),
        note: String(w.note || ''),
      });
      watchlistImported++;
    }
  }
  return { alertsImported, watchlistImported, settingsUpdated };
}

export async function resetDatabase(): Promise<void> {
  const db = getDb();
  db.exec(`
    DELETE FROM alert_history;
    DELETE FROM alerts;
    DELETE FROM watchlist;
    DELETE FROM market_activity;
    DELETE FROM system_diagnostics;
    DELETE FROM settings;
  `);
}
