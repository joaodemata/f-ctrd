import type { BacktestTrade, BacktestVariant } from '../models/backtest';

// Paso puro de los trades de una corrida a lo que dibuja BacktestCandleChart: marcadores y la zona de la operacion
// seleccionada. Sin colores ni DOM (el componente traduce `tone` a los colores del tema), asi se puede probar aparte.
// Los tiempos son segundos UNIX UTC, igual que las velas de /list/backtest_run_bars

// Trade con su posicion en run.trades: la clave estable para seleccionarlo desde la tabla o el grafico
export interface IndexedTrade {
  key: number;
  trade: BacktestTrade;
}

export type TradeMarkerKind = 'signal' | 'entry' | 'exit' | 'noTrade';
export type TradeMarkerTone = 'signal' | 'entry' | 'tp' | 'sl' | 'expired' | 'canceled' | 'neutral';

export interface TradeMarker {
  id: string; // `${key}:${kind}`, llega como hoveredObjectId al pasar el mouse
  key: number;
  kind: TradeMarkerKind;
  time: number;
  shape: 'arrowUp' | 'arrowDown' | 'circle' | 'square';
  position: 'aboveBar' | 'belowBar' | 'inBar' | 'atPriceMiddle';
  price?: number; // solo con atPriceMiddle
  size?: number;
  tone: TradeMarkerTone;
}

// Zona de la operacion seleccionada: SL y TP de start a end, banda sombreada en ese tramo y la activacion
export interface TradeOverlay {
  start: number; // entrada, o senal si no hubo operacion
  end: number;
  stopLoss: number;
  takeProfit: number;
  activatedAt: number | null; // solo WITH_CONDITIONS
}

const NO_TRADE_EXITS: readonly string[] = ['NOT_ACTIVATED', 'INVALID_ENTRY'];

const EXIT_TONES: Readonly<Record<string, TradeMarkerTone>> = {
  TP: 'tp',
  SL: 'sl',
  EXPIRED: 'expired',
  CANCELED: 'canceled',
};

// Margen en velas a cada lado de la operacion al hacer zoom sobre ella
const MIN_ZOOM_MARGIN_BARS = 20;

// ISO-8601 -> segundos UNIX; null si falta o es el time.Time cero de Go
export function toUnixSeconds(value: string | null | undefined): number | null {
  if (!value || value.startsWith('0001-01-01')) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? Math.floor(ms / 1000) : null;
}

// SELL abre en corto; el resto de las acciones simulables (BUY) en largo
export function isShortAction(tagAction: string): boolean {
  return tagAction.toUpperCase() === 'SELL';
}

export function tradesOfVariant(trades: readonly BacktestTrade[] | null | undefined, variant: BacktestVariant): IndexedTrade[] {
  return (trades ?? []).flatMap((trade, key) => (trade.variant === variant ? [{ key, trade }] : []));
}

// Marcadores de los trades de una variante, ordenados por tiempo (lo exige lightweight-charts)
export function tradeMarkers(trades: readonly IndexedTrade[], tagAction: string): TradeMarker[] {
  const short = isShortAction(tagAction);
  const markers: TradeMarker[] = [];
  for (const { key, trade } of trades) {
    const signalAt = toUnixSeconds(trade.signalAt);
    if (signalAt === null) continue;

    // Sin operacion por condiciones o gap: solo un punto neutro en la senal
    if (NO_TRADE_EXITS.includes(trade.exitReason)) {
      markers.push({
        id: `${key}:noTrade`,
        key,
        kind: 'noTrade',
        time: signalAt,
        shape: 'circle',
        position: short ? 'aboveBar' : 'belowBar',
        size: 0.5,
        tone: 'neutral',
      });
      continue;
    }

    markers.push({
      id: `${key}:signal`,
      key,
      kind: 'signal',
      time: signalAt,
      shape: short ? 'arrowDown' : 'arrowUp',
      position: short ? 'aboveBar' : 'belowBar',
      tone: 'signal',
    });

    const entryAt = toUnixSeconds(trade.entryAt);
    if (entryAt !== null && trade.entryPrice !== null) {
      markers.push({
        id: `${key}:entry`,
        key,
        kind: 'entry',
        time: entryAt,
        shape: 'circle',
        position: 'atPriceMiddle',
        price: trade.entryPrice,
        tone: 'entry',
      });
    }

    // END_OF_DATA no tiene salida; CANCELED puede no traer exitAt y se marca en la senal
    const exitTone = EXIT_TONES[trade.exitReason];
    if (exitTone) {
      const exitAt = toUnixSeconds(trade.exitAt) ?? (trade.exitReason === 'CANCELED' ? signalAt : null);
      if (exitAt !== null) {
        markers.push(
          trade.exitPrice !== null
            ? { id: `${key}:exit`, key, kind: 'exit', time: exitAt, shape: 'square', position: 'atPriceMiddle', price: trade.exitPrice, tone: exitTone }
            : { id: `${key}:exit`, key, kind: 'exit', time: exitAt, shape: 'square', position: short ? 'belowBar' : 'aboveBar', tone: exitTone },
        );
      }
    }
  }
  return markers.sort((a, b) => a.time - b.time);
}

// Indice de la ultima vela que abre en o antes de `time` (busqueda binaria); -1 si es anterior a todas
export function barIndexAtOrBefore(barTimes: readonly number[], time: number): number {
  let low = 0;
  let high = barTimes.length - 1;
  let found = -1;
  while (low <= high) {
    const middle = (low + high) >> 1;
    if (barTimes[middle]! <= time) {
      found = middle;
      low = middle + 1;
    } else {
      high = middle - 1;
    }
  }
  return found;
}

// Zona de un trade. Sin salida (END_OF_DATA o sin operacion), termina en la ultima vela si hubo entrada o al final de la
// ventana del trigger (maxCandlestickQty velas desde la senal) si no
export function tradeOverlay(trade: BacktestTrade, barTimes: readonly number[], maxCandlestickQty: number): TradeOverlay | null {
  const signalAt = toUnixSeconds(trade.signalAt);
  if (signalAt === null) return null;
  const entryAt = toUnixSeconds(trade.entryAt);
  const start = entryAt ?? signalAt;
  let end = toUnixSeconds(trade.exitAt);
  if (end === null) {
    const lastBar = barTimes[barTimes.length - 1];
    if (entryAt !== null || lastBar === undefined) {
      end = lastBar ?? start;
    } else {
      const signalIndex = Math.max(0, barIndexAtOrBefore(barTimes, signalAt));
      end = barTimes[Math.min(barTimes.length - 1, signalIndex + Math.max(0, maxCandlestickQty))]!;
    }
  }
  return {
    start,
    end: Math.max(start, end),
    stopLoss: trade.stopLoss,
    takeProfit: trade.takeProfit,
    activatedAt: trade.variant === 'WITH_CONDITIONS' ? toUnixSeconds(trade.activatedAt) : null,
  };
}

// Trade cuya zona (de la senal al final) contiene `time`; el mas reciente si se superponen
export function tradeAtTime(
  trades: readonly IndexedTrade[],
  time: number,
  barTimes: readonly number[],
  maxCandlestickQty: number,
): IndexedTrade | null {
  let match: IndexedTrade | null = null;
  for (const item of trades) {
    const overlay = tradeOverlay(item.trade, barTimes, maxCandlestickQty);
    const signalAt = toUnixSeconds(item.trade.signalAt);
    if (!overlay || signalAt === null) continue;
    if (time >= Math.min(signalAt, overlay.start) && time <= overlay.end) match = item;
  }
  return match;
}

// Rango logico (indices de vela) para encuadrar una zona con margen: la mitad de su largo, minimo 20 velas por lado
export function zoomRange(overlay: TradeOverlay, barTimes: readonly number[]): { from: number; to: number } {
  const from = Math.max(0, barIndexAtOrBefore(barTimes, overlay.start));
  const to = Math.max(from, barIndexAtOrBefore(barTimes, overlay.end));
  const margin = Math.max(MIN_ZOOM_MARGIN_BARS, Math.ceil((to - from) / 2));
  return { from: from - margin, to: to + margin };
}
