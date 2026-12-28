export interface Coin {
  id: string; // e.g., ALPHA_158
  symbol: string;
  name: string;
  exchange: string; // 'Binance Alpha'
  chain: string;
  contractAddress: string;
  quoteAsset: string; // 'USDT' | 'BNB' | 'USDC'
  logo: string;
  price: number;
  change24h: number;
  change1m: number;
  change5m: number;
  change15m: number;
  change1h: number;
  change7d?: number;
  volume24h: number;
  liquidity: number;
  marketCap: number;
  high24h: number;
  low24h: number;
  holders: number;
  volumeRatio: number;
  sparkline?: number[];
  updatedAt: number;
}

export interface Kline {
  time: number; // unix seconds for TradingView Lightweight Charts
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface MacdPoint {
  macd: number | null;
  signal: number | null;
  histogram: number | null;
}

export interface TechnicalSummary {
  rsi: number | null;
  mfi: number | null;
  macd: MacdPoint;
  ema20: number | null;
  ema50: number | null;
  ema200: number | null;
  volumeSpikeRatio: number;
  isVolumeSpike: boolean;
  trend: 'bullish' | 'bearish' | 'neutral';
  signalLabel: string;
  aboveEma20: boolean;
  aboveEma50: boolean;
  aboveEma200: boolean;
}

export interface ConsolidationInfo {
  status: 'consolidating' | 'breakout' | 'breakdown' | 'trending';
  rangePct: number;
  support: number;
  resistance: number;
  durationBars: number;
  durationLabel: string;
  volumeRatio: number;
  distanceToBreakoutPct: number;
}

export interface ScannedCoin extends Coin {
  technicals: TechnicalSummary;
  consolidation: ConsolidationInfo;
  timeframe: string;
}

export interface RadarEvent {
  id: string;
  coinId: string;
  symbol: string;
  name: string;
  logo: string;
  chain?: string;
  contractAddress?: string;
  binanceUrl?: string;
  eventType:
    | 'price_surge'
    | 'price_drop'
    | 'volume_spike'
    | 'unusual_activity'
    | 'new_listing'
    | 'delisting'
    | 'whale_order';
  changePct: number;
  volumeRatio: number;
  price: number;
  detail: string;
  timeframe: string;
  timestamp: number;
}

export type AlertCondition =
  | 'price_above'
  | 'price_below'
  | 'pct_up'
  | 'pct_down'
  | 'volume_spike'
  | 'new_listing'
  | 'delisting'
  | 'whale_order'
  | 'rsi_above'
  | 'rsi_below'
  | 'ema_cross_up'
  | 'ema_cross_down'
  | 'macd_cross_up'
  | 'macd_cross_down';

export type AlertMode = 'once' | 'recurring';
export type AlertPriority = 'low' | 'normal' | 'critical';
export type AlertChannel = 'telegram' | 'discord' | 'browser' | 'webhook' | 'email';

export interface PersonalAlert {
  id: number;
  coinId: string;
  symbol: string;
  name: string;
  exchange: string;
  logo?: string;
  chain?: string;
  contractAddress?: string;
  binanceUrl?: string;
  conditionType: AlertCondition;
  threshold: number;
  timeframe: string;
  mode: AlertMode;
  cooldownMinutes: number;
  note: string;
  priority: AlertPriority;
  channels: AlertChannel[];
  enabled: boolean;
  triggerCount: number;
  lastTriggeredAt: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface AlertHistoryItem {
  id: number;
  alertId: number | null;
  coinId: string;
  symbol: string;
  name: string;
  exchange: string;
  logo?: string;
  chain?: string;
  contractAddress?: string;
  binanceUrl?: string;
  conditionType: string;
  message: string;
  triggerPrice: number;
  priority: AlertPriority;
  channels: AlertChannel[];
  deliveryStatus: 'sent' | 'partial' | 'failed' | 'local';
  telegramSent: boolean;
  discordSent: boolean;
  webhookSent: boolean;
  emailSent: boolean;
  createdAt: number;
}

export interface WatchlistItem {
  coinId: string;
  symbol: string;
  name: string;
  chain: string;
  logo: string;
  entryZone: string;
  exitZone: string;
  note: string;
  addedAt: number;
  coin?: Coin;
}

export interface DiagnosticLog {
  id: number;
  level: 'info' | 'warn' | 'error';
  source: string;
  statusCode: number | null;
  message: string;
  createdAt: number;
}

export interface EngineStatus {
  status: 'connected' | 'degraded' | 'reconnecting';
  lastSyncAt: number | null;
  lastPingMs: number | null;
  reconnectAttempts: number;
  activeSince: number;
  trackedCoins: number;
  lastError: string | null;
  nextPollMs: number;
}

export interface AppSettings {
  // General
  appName: string;
  defaultCurrency: string;
  timezone: string;
  dateFormat: string;
  theme: 'dark' | 'light';
  pollingIntervalSec: number;

  // Alert Engine Defaults
  defaultCooldownMinutes: number;
  defaultTimeframe: string;
  maxAlertsPerMinute: number;
  autoDisableAfterTrigger: boolean;
  quietHoursEnabled: boolean;
  quietHoursStart: string; // "23:00"
  quietHoursEnd: string; // "07:00"

  // Data & Exchanges
  exchangeAlphaEnabled: boolean;
  customApiBaseUrl: string;
  proxyUrl: string;
  wsReconnectMaxSec: number;

  // Channels & Integrations
  telegramEnabled: boolean;
  telegramBotToken: string;
  telegramChatId: string;

  discordEnabled: boolean;
  discordWebhookUrl: string;
  discordRichEmbed: boolean;

  browserPushEnabled: boolean;
  soundEnabled: boolean;
  soundVolume: number; // 0..100
  soundType: 'chime' | 'beep' | 'sonar' | 'bell';

  webhookEnabled: boolean;
  webhookUrl: string;
  webhookSecret: string;

  emailEnabled: boolean;
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  smtpPass: string;
  smtpTo: string;

  // Security
  pinLockEnabled: boolean;
  pinCode: string;
}
