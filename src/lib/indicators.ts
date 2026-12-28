import type { ConsolidationInfo, Kline, MacdPoint, TechnicalSummary } from './types';

export function calcEMA(values: number[], period: number): (number | null)[] {
  const out: (number | null)[] = new Array(values.length).fill(null);
  if (values.length < period) return out;
  const k = 2 / (period + 1);
  let sum = 0;
  for (let i = 0; i < period; i++) sum += values[i];
  let ema = sum / period;
  out[period - 1] = ema;
  for (let i = period; i < values.length; i++) {
    ema = values[i] * k + ema * (1 - k);
    out[i] = ema;
  }
  return out;
}

export function calcRSI(closes: number[], period = 14): (number | null)[] {
  const out: (number | null)[] = new Array(closes.length).fill(null);
  if (closes.length <= period) return out;
  let gainSum = 0;
  let lossSum = 0;
  for (let i = 1; i <= period; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gainSum += diff;
    else lossSum -= diff;
  }
  let avgGain = gainSum / period;
  let avgLoss = lossSum / period;
  out[period] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);

  for (let i = period + 1; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    avgGain = (avgGain * (period - 1) + Math.max(0, diff)) / period;
    avgLoss = (avgLoss * (period - 1) + Math.max(0, -diff)) / period;
    out[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  }
  return out;
}

/** Money Flow Index (volume-weighted RSI) */
export function calcMFI(klines: Kline[], period = 14): (number | null)[] {
  const out: (number | null)[] = new Array(klines.length).fill(null);
  if (klines.length <= period) return out;
  const tp = klines.map((k) => (k.high + k.low + k.close) / 3);
  const rawMf = klines.map((k, i) => tp[i] * k.volume);

  for (let i = period; i < klines.length; i++) {
    let posFlow = 0;
    let negFlow = 0;
    for (let j = i - period + 1; j <= i; j++) {
      if (tp[j] > tp[j - 1]) posFlow += rawMf[j];
      else if (tp[j] < tp[j - 1]) negFlow += rawMf[j];
    }
    if (negFlow === 0) out[i] = posFlow > 0 ? 100 : 50;
    else {
      const ratio = posFlow / negFlow;
      out[i] = 100 - 100 / (1 + ratio);
    }
  }
  return out;
}

export function calcMACD(closes: number[], fast = 12, slow = 26, signalPeriod = 9): MacdPoint {
  if (closes.length < slow + signalPeriod) {
    return { macd: null, signal: null, histogram: null };
  }
  const emaFast = calcEMA(closes, fast);
  const emaSlow = calcEMA(closes, slow);
  const macdLine: number[] = [];
  for (let i = 0; i < closes.length; i++) {
    const f = emaFast[i];
    const s = emaSlow[i];
    if (f !== null && s !== null) macdLine.push(f - s);
  }
  if (macdLine.length < signalPeriod) {
    return { macd: null, signal: null, histogram: null };
  }
  const sigArr = calcEMA(macdLine, signalPeriod);
  const macd = macdLine[macdLine.length - 1];
  const signal = sigArr[sigArr.length - 1];
  return {
    macd: Number(macd.toPrecision(5)),
    signal: signal !== null ? Number(signal.toPrecision(5)) : null,
    histogram: signal !== null ? Number((macd - signal).toPrecision(5)) : null,
  };
}

export function calcVolumeSpike(klines: Kline[], lookback = 20): { ratio: number; isSpike: boolean } {
  if (klines.length < 4) return { ratio: 1, isSpike: false };
  const last = klines[klines.length - 1].volume;
  const start = Math.max(0, klines.length - 1 - lookback);
  const prevSlice = klines.slice(start, klines.length - 1);
  if (!prevSlice.length) return { ratio: 1, isSpike: false };
  const avg = prevSlice.reduce((sum, k) => sum + k.volume, 0) / prevSlice.length;
  if (avg <= 0) return { ratio: 1, isSpike: false };
  const ratio = Number((last / avg).toFixed(2));
  return { ratio, isSpike: ratio >= 2.2 };
}

export function computeTechnicals(klines: Kline[]): TechnicalSummary {
  const closes = klines.map((k) => k.close);
  const lastClose = closes[closes.length - 1] || 0;
  const rsiArr = calcRSI(closes, 14);
  const mfiArr = calcMFI(klines, 14);
  const e20Arr = calcEMA(closes, 20);
  const e50Arr = calcEMA(closes, 50);
  const e200Arr = calcEMA(closes, 200);
  const macd = calcMACD(closes, 12, 26, 9);
  const vol = calcVolumeSpike(klines, 20);

  const rsiRaw = rsiArr[rsiArr.length - 1];
  const mfiRaw = mfiArr[mfiArr.length - 1];
  const ema20 = e20Arr[e20Arr.length - 1];
  const ema50 = e50Arr[e50Arr.length - 1];
  const ema200 = e200Arr[e200Arr.length - 1];

  const rsi = rsiRaw !== null ? Number(rsiRaw.toFixed(1)) : null;
  const mfi = mfiRaw !== null ? Number(mfiRaw.toFixed(1)) : null;
  const aboveEma20 = ema20 !== null && lastClose > ema20;
  const aboveEma50 = ema50 !== null && lastClose > ema50;
  const aboveEma200 = ema200 !== null && lastClose > ema200;

  let trend: TechnicalSummary['trend'] = 'neutral';
  if (aboveEma20 && (ema50 === null || lastClose > ema50)) trend = 'bullish';
  else if (!aboveEma20 && (ema50 === null || lastClose < ema50)) trend = 'bearish';

  let signalLabel = 'Neutral';
  if ((rsi !== null && rsi >= 70) || (mfi !== null && mfi >= 80)) signalLabel = 'Overbought';
  else if ((rsi !== null && rsi <= 30) || (mfi !== null && mfi <= 20)) signalLabel = 'Oversold';
  else if (trend === 'bullish' && (macd.histogram === null || macd.histogram >= 0)) signalLabel = 'Bullish';
  else if (trend === 'bearish' && (macd.histogram === null || macd.histogram <= 0)) signalLabel = 'Bearish';

  return {
    rsi,
    mfi,
    macd,
    ema20,
    ema50,
    ema200,
    volumeSpikeRatio: vol.ratio,
    isVolumeSpike: vol.isSpike,
    trend,
    signalLabel,
    aboveEma20,
    aboveEma50,
    aboveEma200,
  };
}

function tfMinutes(tf: string): number {
  const map: Record<string, number> = { '15m': 15, '1h': 60, '4h': 240, '1d': 1440 };
  return map[tf] || 60;
}

export function detectConsolidation(klines: Kline[], timeframe = '1h'): ConsolidationInfo {
  if (klines.length < 18) {
    const last = klines[klines.length - 1]?.close || 0;
    return {
      status: 'trending',
      rangePct: 0,
      support: last,
      resistance: last,
      durationBars: 0,
      durationLabel: '—',
      volumeRatio: 1,
      distanceToBreakoutPct: 0,
    };
  }

  // Analyze the 20-bar base prior to the latest candle for breakout confirmation
  const baseWindow = klines.slice(Math.max(0, klines.length - 25), klines.length - 1);
  const support = Math.min(...baseWindow.map((k) => k.low));
  const resistance = Math.max(...baseWindow.map((k) => k.high));
  const mid = (support + resistance) / 2;
  const rangePct = mid > 0 ? Number((((resistance - support) / mid) * 100).toFixed(2)) : 0;

  // Measure contiguous duration where bars stayed inside a tight range (<= 1.25x base height)
  let durationBars = 0;
  for (let i = klines.length - 2; i >= 0; i--) {
    const k = klines[i];
    if (k.high <= resistance * 1.01 && k.low >= support * 0.99) durationBars++;
    else break;
  }

  const mins = durationBars * tfMinutes(timeframe);
  const durationLabel = mins >= 1440
    ? `${(mins / 1440).toFixed(1)}d`
    : mins >= 60
      ? `${Math.round(mins / 60)}h`
      : `${mins}m`;

  const last = klines[klines.length - 1];
  const { ratio: volumeRatio } = calcVolumeSpike(klines, 20);
  const isTight = rangePct <= (timeframe === '1d' ? 18 : timeframe === '4h' ? 14 : 10);

  let status: ConsolidationInfo['status'] = 'trending';
  if (isTight && last.close > resistance * 1.003 && volumeRatio >= 1.3) status = 'breakout';
  else if (isTight && last.close < support * 0.997 && volumeRatio >= 1.3) status = 'breakdown';
  else if (isTight && durationBars >= 8) status = 'consolidating';

  const distanceToBreakoutPct = last.close > 0
    ? Number((((resistance - last.close) / last.close) * 100).toFixed(2))
    : 0;

  return {
    status,
    rangePct,
    support,
    resistance,
    durationBars,
    durationLabel,
    volumeRatio,
    distanceToBreakoutPct,
  };
}
