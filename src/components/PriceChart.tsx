'use client';

import { useEffect, useRef } from 'react';
import {
  CandlestickSeries,
  ColorType,
  HistogramSeries,
  LineSeries,
  createChart,
  type Time,
} from 'lightweight-charts';
import { calcEMA } from '@/lib/indicators';
import type { Kline } from '@/lib/types';

export function PriceChart({
  klines,
  height = 360,
  showEmas = true,
  support,
  resistance,
}: {
  klines: Kline[];
  height?: number;
  showEmas?: boolean;
  support?: number;
  resistance?: number;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !klines.length) return;

    const chart = createChart(el, {
      width: el.clientWidth,
      height,
      layout: {
        background: { type: ColorType.Solid, color: '#0C0F14' },
        textColor: '#94A3B8',
        fontFamily: 'JetBrains Mono, ui-monospace, monospace',
        fontSize: 11,
      },
      grid: {
        vertLines: { color: 'rgba(255,255,255,0.04)' },
        horzLines: { color: 'rgba(255,255,255,0.04)' },
      },
      crosshair: {
        vertLine: { color: 'rgba(59,130,246,0.5)' },
        horzLine: { color: 'rgba(59,130,246,0.5)' },
      },
      rightPriceScale: { borderColor: '#212733' },
      timeScale: { borderColor: '#212733', timeVisible: true, secondsVisible: false },
    });

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: '#10B981',
      downColor: '#EF4444',
      borderVisible: false,
      wickUpColor: '#10B981',
      wickDownColor: '#EF4444',
    });

    const candleData = klines.map((k) => ({
      time: k.time as Time,
      open: k.open,
      high: k.high,
      low: k.low,
      close: k.close,
    }));
    candleSeries.setData(candleData);

    const volSeries = chart.addSeries(HistogramSeries, {
      priceFormat: { type: 'volume' },
      priceScaleId: '',
    });
    volSeries.priceScale().applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
    volSeries.setData(
      klines.map((k) => ({
        time: k.time as Time,
        value: k.volume,
        color: k.close >= k.open ? 'rgba(16,185,129,0.22)' : 'rgba(239,68,68,0.22)',
      }))
    );

    if (showEmas) {
      const closes = klines.map((k) => k.close);
      const e20 = calcEMA(closes, 20);
      const e50 = calcEMA(closes, 50);

      const s20 = chart.addSeries(LineSeries, { color: '#3B82F6', lineWidth: 1, title: 'EMA 20' });
      s20.setData(
        klines
          .map((k, i) => (e20[i] !== null ? { time: k.time as Time, value: e20[i] as number } : null))
          .filter(Boolean) as { time: Time; value: number }[]
      );

      const s50 = chart.addSeries(LineSeries, { color: '#F59E0B', lineWidth: 1, title: 'EMA 50' });
      s50.setData(
        klines
          .map((k, i) => (e50[i] !== null ? { time: k.time as Time, value: e50[i] as number } : null))
          .filter(Boolean) as { time: Time; value: number }[]
      );
    }

    if (support && support > 0) {
      candleSeries.createPriceLine({
        price: support,
        color: '#10B981',
        lineWidth: 1,
        lineStyle: 2,
        axisLabelVisible: true,
        title: 'SUP',
      });
    }
    if (resistance && resistance > 0) {
      candleSeries.createPriceLine({
        price: resistance,
        color: '#EF4444',
        lineWidth: 1,
        lineStyle: 2,
        axisLabelVisible: true,
        title: 'RES',
      });
    }

    chart.timeScale().fitContent();

    const ro = new ResizeObserver(() => {
      if (el) chart.applyOptions({ width: el.clientWidth });
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      chart.remove();
    };
  }, [klines, height, showEmas, support, resistance]);

  if (!klines.length) {
    return (
      <div
        className="flex items-center justify-center rounded-lg bg-charcoal-950 border border-charcoal-700/60 text-sm text-slate-400"
        style={{ height }}
      >
        Loading chart data...
      </div>
    );
  }

  return <div ref={containerRef} className="w-full rounded-lg overflow-hidden" style={{ height }} />;
}
