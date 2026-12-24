import { describe, expect, it } from 'vitest';
import type { BacktestExitReason, BacktestTrade, BacktestVariant } from '../models/backtest';
import {
  barIndexAtOrBefore,
  isShortAction,
  toUnixSeconds,
  tradeAtTime,
  tradeMarkers,
  tradeOverlay,
  tradesOfVariant,
  zoomRange,
  type IndexedTrade,
} from './backtestChart';

const DAY = 86_400;
const T0 = toUnixSeconds('2024-01-01T00:00:00Z')!;
const iso = (bar: number) => new Date((T0 + bar * DAY) * 1000).toISOString();
// 100 velas diarias desde T0
const BARS = Array.from({ length: 100 }, (_, index) => T0 + index * DAY);

function trade(overrides: Partial<BacktestTrade> & { exitReason: BacktestExitReason }): BacktestTrade {
  return {
    variant: 'TRIGGER_ONLY',
    signalAt: iso(10),
    stopLoss: 90,
    takeProfit: 120,
    activatedAt: null,
    entryAt: iso(11),
    entryPrice: 100,
    exitAt: iso(15),
    exitPrice: 120,
    barsHeld: 4,
    returnPct: 20,
    rMultiple: 2,
    maePct: 1,
    mfePct: 20,
    conditions: null,
    ...overrides,
  };
}

const NO_ENTRY = { entryAt: null, entryPrice: null, exitAt: null, exitPrice: null, returnPct: null, rMultiple: null, barsHeld: 0 };

const kinds = (trades: IndexedTrade[], action = 'BUY') => tradeMarkers(trades, action).map((marker) => marker.kind);

describe('toUnixSeconds', () => {
  it('convierte ISO a segundos y trata como vacios null y el cero de Go', () => {
    expect(toUnixSeconds('1970-01-01T00:01:00Z')).toBe(60);
    expect(toUnixSeconds(null)).toBeNull();
    expect(toUnixSeconds('0001-01-01T00:00:00Z')).toBeNull();
    expect(toUnixSeconds('no es fecha')).toBeNull();
  });
});

describe('tradesOfVariant', () => {
  it('filtra por variante y conserva el indice original como clave', () => {
    const trades = [
      trade({ exitReason: 'TP' }),
      trade({ exitReason: 'SL', variant: 'WITH_CONDITIONS' }),
      trade({ exitReason: 'SL' }),
    ];
    expect(tradesOfVariant(trades, 'TRIGGER_ONLY').map((item) => item.key)).toEqual([0, 2]);
    expect(tradesOfVariant(trades, 'WITH_CONDITIONS').map((item) => item.key)).toEqual([1]);
  });

  it('acepta trades null o vacios', () => {
    expect(tradesOfVariant(null, 'TRIGGER_ONLY')).toEqual([]);
    expect(tradesOfVariant([], 'WITH_CONDITIONS' as BacktestVariant)).toEqual([]);
  });
});

describe('tradeMarkers', () => {
  it('TP: flecha de senal, entrada y salida verde al precio de salida', () => {
    const markers = tradeMarkers([{ key: 0, trade: trade({ exitReason: 'TP' }) }], 'BUY');
    expect(markers).toEqual([
      { id: '0:signal', key: 0, kind: 'signal', time: BARS[10], shape: 'arrowUp', position: 'belowBar', tone: 'signal' },
      { id: '0:entry', key: 0, kind: 'entry', time: BARS[11], shape: 'circle', position: 'atPriceMiddle', price: 100, tone: 'entry' },
      { id: '0:exit', key: 0, kind: 'exit', time: BARS[15], shape: 'square', position: 'atPriceMiddle', price: 120, tone: 'tp' },
    ]);
  });

  it('SELL: flecha hacia abajo sobre la vela', () => {
    const [signal] = tradeMarkers([{ key: 0, trade: trade({ exitReason: 'TP' }) }], 'SELL');
    expect(signal).toMatchObject({ shape: 'arrowDown', position: 'aboveBar' });
    expect(isShortAction('sell')).toBe(true);
    expect(isShortAction('BUY')).toBe(false);
  });

  it.each([
    ['SL', 'sl'],
    ['EXPIRED', 'expired'],
  ] as const)('%s: salida con tono %s', (exitReason, tone) => {
    const exit = tradeMarkers([{ key: 3, trade: trade({ exitReason, exitPrice: 95 }) }], 'BUY').find((m) => m.kind === 'exit');
    expect(exit).toMatchObject({ id: '3:exit', tone, price: 95, time: BARS[15] });
  });

  it('CANCELED sin entrada: senal y salida naranja sin precio', () => {
    const markers = tradeMarkers([{ key: 1, trade: trade({ exitReason: 'CANCELED', ...NO_ENTRY, exitAt: iso(13) }) }], 'BUY');
    expect(markers.map((marker) => marker.kind)).toEqual(['signal', 'exit']);
    expect(markers[1]).toMatchObject({ tone: 'canceled', time: BARS[13], position: 'aboveBar' });
    expect(markers[1]!.price).toBeUndefined();
  });

  it('CANCELED sin exitAt: la salida se marca en la senal', () => {
    const markers = tradeMarkers([{ key: 1, trade: trade({ exitReason: 'CANCELED', ...NO_ENTRY }) }], 'SELL');
    expect(markers[1]).toMatchObject({ kind: 'exit', time: BARS[10], position: 'belowBar' });
  });

  it.each(['NOT_ACTIVATED', 'INVALID_ENTRY'] as const)('%s: solo un punto neutro chico en la senal', (exitReason) => {
    const markers = tradeMarkers([{ key: 2, trade: trade({ exitReason, ...NO_ENTRY, variant: 'WITH_CONDITIONS' }) }], 'BUY');
    expect(markers).toEqual([
      { id: '2:noTrade', key: 2, kind: 'noTrade', time: BARS[10], shape: 'circle', position: 'belowBar', size: 0.5, tone: 'neutral' },
    ]);
  });

  it('END_OF_DATA: senal y entrada, sin salida', () => {
    expect(kinds([{ key: 0, trade: trade({ exitReason: 'END_OF_DATA', exitAt: null, exitPrice: null, returnPct: null, rMultiple: null }) }])).toEqual([
      'signal',
      'entry',
    ]);
  });

  it('sin precio de entrada no marca la entrada', () => {
    expect(kinds([{ key: 0, trade: trade({ exitReason: 'TP', entryPrice: null }) }])).toEqual(['signal', 'exit']);
  });

  it('ignora trades sin fecha de senal', () => {
    expect(tradeMarkers([{ key: 0, trade: trade({ exitReason: 'TP', signalAt: '0001-01-01T00:00:00Z' }) }], 'BUY')).toEqual([]);
  });

  it('ordena los marcadores de todos los trades por tiempo', () => {
    const later = trade({ exitReason: 'SL', signalAt: iso(30), entryAt: iso(31), exitAt: iso(32) });
    const earlier = trade({ exitReason: 'TP' });
    const times = tradeMarkers([{ key: 0, trade: later }, { key: 1, trade: earlier }], 'BUY').map((marker) => marker.time);
    expect(times).toEqual([...times].sort((a, b) => a - b));
    expect(times[0]).toBe(BARS[10]);
  });
});

describe('tradeOverlay', () => {
  it('con operacion: de la entrada a la salida, sin activacion en TRIGGER_ONLY', () => {
    expect(tradeOverlay(trade({ exitReason: 'TP', activatedAt: iso(10) }), BARS, 20)).toEqual({
      start: BARS[11],
      end: BARS[15],
      stopLoss: 90,
      takeProfit: 120,
      activatedAt: null,
    });
  });

  it('WITH_CONDITIONS: incluye la activacion', () => {
    const overlay = tradeOverlay(trade({ exitReason: 'SL', variant: 'WITH_CONDITIONS', activatedAt: iso(12), entryAt: iso(13) }), BARS, 20);
    expect(overlay).toMatchObject({ start: BARS[13], activatedAt: BARS[12] });
  });

  it('END_OF_DATA: termina en la ultima vela', () => {
    const overlay = tradeOverlay(trade({ exitReason: 'END_OF_DATA', exitAt: null, exitPrice: null }), BARS, 20);
    expect(overlay).toMatchObject({ start: BARS[11], end: BARS[99] });
  });

  it('CANCELED con salida y sin entrada: de la senal a la salida', () => {
    const overlay = tradeOverlay(trade({ exitReason: 'CANCELED', ...NO_ENTRY, exitAt: iso(14) }), BARS, 20);
    expect(overlay).toMatchObject({ start: BARS[10], end: BARS[14] });
  });

  it.each(['NOT_ACTIVATED', 'INVALID_ENTRY'] as const)('%s: de la senal al final de la ventana del trigger', (exitReason) => {
    expect(tradeOverlay(trade({ exitReason, ...NO_ENTRY }), BARS, 20)).toMatchObject({ start: BARS[10], end: BARS[30] });
  });

  it('la ventana no pasa de la ultima vela', () => {
    expect(tradeOverlay(trade({ exitReason: 'NOT_ACTIVATED', ...NO_ENTRY, signalAt: iso(95) }), BARS, 20)).toMatchObject({
      end: BARS[99],
    });
  });

  it('sin velas ni salida termina en el inicio', () => {
    expect(tradeOverlay(trade({ exitReason: 'NOT_ACTIVATED', ...NO_ENTRY }), [], 20)).toMatchObject({ start: BARS[10], end: BARS[10] });
  });

  it('sin senal no hay zona', () => {
    expect(tradeOverlay(trade({ exitReason: 'TP', signalAt: '' }), BARS, 20)).toBeNull();
  });
});

describe('tradeAtTime', () => {
  const trades: IndexedTrade[] = [
    { key: 0, trade: trade({ exitReason: 'TP' }) }, // velas 10 a 15
    { key: 4, trade: trade({ exitReason: 'SL', signalAt: iso(40), entryAt: iso(41), exitAt: iso(45) }) },
  ];

  it('encuentra el trade cuya zona contiene la vela, desde la senal', () => {
    expect(tradeAtTime(trades, BARS[10]!, BARS, 20)?.key).toBe(0);
    expect(tradeAtTime(trades, BARS[15]!, BARS, 20)?.key).toBe(0);
    expect(tradeAtTime(trades, BARS[43]!, BARS, 20)?.key).toBe(4);
    expect(tradeAtTime(trades, BARS[20]!, BARS, 20)).toBeNull();
  });
});

describe('barIndexAtOrBefore y zoomRange', () => {
  it('busca la vela en o antes del instante', () => {
    expect(barIndexAtOrBefore(BARS, BARS[5]!)).toBe(5);
    expect(barIndexAtOrBefore(BARS, BARS[5]! + 3600)).toBe(5);
    expect(barIndexAtOrBefore(BARS, T0 - 1)).toBe(-1);
    expect(barIndexAtOrBefore([], T0)).toBe(-1);
  });

  it('encuadra con al menos 20 velas de margen, o la mitad del largo', () => {
    const short = tradeOverlay(trade({ exitReason: 'TP' }), BARS, 20)!;
    expect(zoomRange(short, BARS)).toEqual({ from: 11 - 20, to: 15 + 20 });
    const long = tradeOverlay(trade({ exitReason: 'TP', exitAt: iso(91) }), BARS, 20)!;
    expect(zoomRange(long, BARS)).toEqual({ from: 11 - 40, to: 91 + 40 });
  });
});
