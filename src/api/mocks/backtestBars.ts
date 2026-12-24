import type { ApiResult } from '../types';
import type { BacktestBar, BacktestRun, BacktestRunBarsData } from '../../models/backtest';
import { TIMEFRAME_MINUTES } from '../../models/catalog';

// Velas simuladas de una corrida mientras C-TRD no tenga GET /list/backtest_run_bars (VITE_MOCK_BACKTEST_BARS=true).
// Pasan por los precios de entrada y salida de los trades para que los marcadores caigan sobre las velas; el resto es un
// paseo aleatorio con semilla fija (la misma corrida da siempre las mismas velas). Solo para desarrollo

const MAX_BARS = 20_000;

interface Anchor {
  time: number;
  price: number;
}

const toSeconds = (value: string | null): number | null => {
  if (!value || value.startsWith('0001-01-01')) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? Math.floor(ms / 1000) : null;
};

// PRNG mulberry32: determinista a partir de la semilla
function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function seedOf(text: string): number {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index++) hash = Math.imul(hash ^ text.charCodeAt(index), 16777619);
  return hash;
}

function anchorsOf(run: BacktestRun): Anchor[] {
  const anchors: Anchor[] = [];
  for (const trade of run.trades ?? []) {
    const signal = toSeconds(trade.signalAt);
    const entry = toSeconds(trade.entryAt);
    const exit = toSeconds(trade.exitAt);
    if (signal !== null) anchors.push({ time: signal, price: trade.entryPrice ?? (trade.stopLoss + trade.takeProfit) / 2 });
    if (entry !== null && trade.entryPrice !== null) anchors.push({ time: entry, price: trade.entryPrice });
    if (exit !== null && trade.exitPrice !== null) anchors.push({ time: exit, price: trade.exitPrice });
  }
  return anchors.sort((a, b) => a.time - b.time);
}

function barTimes(run: BacktestRun, anchors: readonly Anchor[]): number[] {
  const step = (TIMEFRAME_MINUTES[run.tagCandlestickTimeframe] ?? 1440) * 60;
  const first = toSeconds(run.datasetFirstBarAt) ?? anchors[0]?.time;
  const last = toSeconds(run.datasetLastBarAt) ?? anchors[anchors.length - 1]?.time;
  if (first === undefined || last === undefined) return [];
  const times = new Set<number>(anchors.map((anchor) => anchor.time));
  for (let time = Math.max(first, last - step * MAX_BARS); time <= last; time += step) times.add(time);
  return [...times].sort((a, b) => a - b);
}

export function mockBacktestRunBars(run: BacktestRun): ApiResult<BacktestRunBarsData> {
  const anchors = anchorsOf(run);
  const times = barTimes(run, anchors);
  const next = random(seedOf(run.id));
  const base = anchors[0]?.price ?? 100;
  const bars: BacktestBar[] = [];
  let anchorIndex = 0;
  let previousClose = base;
  for (const time of times) {
    while (anchorIndex < anchors.length - 1 && anchors[anchorIndex + 1]!.time <= time) anchorIndex++;
    const from = anchors[anchorIndex];
    const to = anchors[anchorIndex + 1];
    // Interpolacion lineal entre anclas mas ruido proporcional al precio
    let target = from?.price ?? base;
    if (from && to && time > from.time && to.time > from.time) {
      target = from.price + ((to.price - from.price) * (time - from.time)) / (to.time - from.time);
    }
    const exact = anchors.find((anchor) => anchor.time === time);
    const close = exact ? exact.price : target * (1 + (next() - 0.5) * 0.01);
    const open = previousClose;
    const wick = Math.abs(close) * 0.004;
    bars.push({
      time,
      open,
      high: Math.max(open, close) + next() * wick,
      low: Math.min(open, close) - next() * wick,
      close,
      volume: Math.round(1_000 + next() * 9_000),
    });
    previousClose = close;
  }
  return {
    ok: true,
    data: { bars },
    meta: { httpStatus: 200, message: 'mock', tracking: '', date: new Date().toISOString() },
  };
}
