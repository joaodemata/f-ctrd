import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  LineStyle,
  createChart,
  createSeriesMarkers,
  type IChartApi,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  type MouseEventParams,
  type SeriesMarker,
  type Time,
  type UTCTimestamp,
} from 'lightweight-charts';
import { BACKTEST_EXIT_REASONS, type BacktestBar } from '../models/backtest';
import { TIMEFRAME_MINUTES } from '../models/catalog';
import {
  tradeAtTime,
  tradeMarkers,
  tradeOverlay,
  zoomRange,
  type IndexedTrade,
  type TradeMarkerTone,
} from '../utils/backtestChart';
import { formatR, formatSignedPercentUnits, pnlTone } from '../utils/format';
import { currentLanguage, t } from '../i18n/language';

interface BacktestCandleChartProps {
  bars: readonly BacktestBar[];
  trades: readonly IndexedTrade[]; // solo los de la variante elegida
  tagAction: string;
  tagCandlestickTimeframe: string;
  maxCandlestickQty: number;
  selectedKey: number | null;
  onSelect: (key: number) => void;
}

// Colores del tema leidos de las variables de styles.css: el canvas no entiende var() ni color-mix()
interface Theme {
  text: string;
  muted: string;
  border: string;
  surface: string;
  up: string;
  down: string;
  accent: string;
  activation: string;
  tones: Record<TradeMarkerTone, string>;
}

interface Hover {
  key: number;
  x: number;
  y: number;
}

const HEIGHT = 420;
const DARK_QUERY = '(prefers-color-scheme: dark)';

function readTheme(element: HTMLElement): Theme {
  const style = getComputedStyle(element);
  const css = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback;
  const up = css('--status-active', '#1a7f37');
  const down = css('--status-canceled', '#cf222e');
  const text = css('--text', '#1b1f24');
  const muted = css('--muted', '#5f6b7a');
  const accent = css('--accent', '#1f6feb');
  return {
    text,
    muted,
    border: css('--border', '#dde1e6'),
    surface: css('--surface', '#ffffff'),
    up,
    down,
    accent,
    activation: css('--series-2', '#f47230'),
    tones: {
      signal: accent,
      entry: text,
      tp: up,
      sl: down,
      expired: css('--status-expired', '#6e7781'),
      canceled: css('--status-inactive', '#d15704'),
      neutral: muted,
    },
  };
}

// #rrggbb -> rgba con transparencia (volumen y banda de la operacion)
function withAlpha(color: string, alpha: number): string {
  const match = /^#([0-9a-f]{6})$/i.exec(color);
  if (!match) return color;
  const value = parseInt(match[1]!, 16);
  return `rgba(${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255}, ${alpha})`;
}

const asTime = (seconds: number) => seconds as UTCTimestamp;

interface Handles {
  chart: IChartApi;
  candles: ISeriesApi<'Candlestick'>;
  volume: ISeriesApi<'Histogram'>;
  band: ISeriesApi<'Histogram'>;
  stopLoss: ISeriesApi<'Line'>;
  takeProfit: ISeriesApi<'Line'>;
  markers: ISeriesMarkersPluginApi<Time>;
}

// Velas de la corrida con los trades de una variante: senal, entrada y salida por motivo; la operacion seleccionada
// agrega SL/TP, la banda del periodo abierto y la activacion. Lightweight Charts (Apache-2.0) exige su atribucion:
// attributionLogo queda activo
export function BacktestCandleChart({
  bars,
  trades,
  tagAction,
  tagCandlestickTimeframe,
  maxCandlestickQty,
  selectedKey,
  onSelect,
}: BacktestCandleChartProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const plotRef = useRef<HTMLDivElement>(null);
  const handlesRef = useRef<Handles | null>(null);
  const [theme, setTheme] = useState<Theme | null>(null);
  const [hover, setHover] = useState<Hover | null>(null);

  const barTimes = useMemo(() => bars.map((bar) => bar.time), [bars]);
  const markers = useMemo(() => tradeMarkers(trades, tagAction), [trades, tagAction]);
  const byKey = useMemo(() => new Map(trades.map((item) => [item.key, item])), [trades]);
  const selected = selectedKey === null ? undefined : byKey.get(selectedKey);
  const overlay = useMemo(
    () => (selected ? tradeOverlay(selected.trade, barTimes, maxCandlestickQty) : null),
    [selected, barTimes, maxCandlestickQty],
  );
  const intraday = (TIMEFRAME_MINUTES[tagCandlestickTimeframe] ?? 1440) < 1440;
  const hasVolume = bars.some((bar) => bar.volume > 0);

  // Los handlers del grafico se suscriben una vez: leen lo ultimo por ref
  const latest = useRef({ trades, barTimes, maxCandlestickQty, onSelect });
  latest.current = { trades, barTimes, maxCandlestickQty, onSelect };

  // Crea el grafico una sola vez; autoSize lo ajusta al ancho del contenedor
  useEffect(() => {
    const plot = plotRef.current;
    if (!plot) return;
    const chart = createChart(plot, {
      autoSize: true,
      height: HEIGHT,
      layout: { attributionLogo: true, fontFamily: 'inherit' },
      localization: { locale: currentLanguage() === 'es' ? 'es-ES' : 'en-US' },
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: { scaleMargins: { top: 0.08, bottom: 0.22 } },
      timeScale: { secondsVisible: false },
    });
    // Banda de la operacion: escala propia de 0 a 1 que ocupa todo el alto, detras de las velas
    const band = chart.addSeries(HistogramSeries, {
      priceScaleId: 'band',
      priceLineVisible: false,
      lastValueVisible: false,
      autoscaleInfoProvider: () => ({ priceRange: { minValue: 0, maxValue: 1 } }),
    });
    chart.priceScale('band').applyOptions({ scaleMargins: { top: 0, bottom: 0 }, visible: false });
    const volume = chart.addSeries(HistogramSeries, {
      priceScaleId: 'volume',
      priceFormat: { type: 'volume' },
      priceLineVisible: false,
      lastValueVisible: false,
    });
    chart.priceScale('volume').applyOptions({ scaleMargins: { top: 0.82, bottom: 0 }, visible: false });
    const candles = chart.addSeries(CandlestickSeries, { priceLineVisible: false });
    const line = { lineWidth: 2 as const, lineStyle: LineStyle.Dashed, priceLineVisible: false, lastValueVisible: true, crosshairMarkerVisible: false };
    const stopLoss = chart.addSeries(LineSeries, { ...line, title: 'SL' });
    const takeProfit = chart.addSeries(LineSeries, { ...line, title: 'TP' });
    handlesRef.current = { chart, candles, volume, band, stopLoss, takeProfit, markers: createSeriesMarkers(candles, []) };

    const tradeFor = (param: MouseEventParams<Time>): IndexedTrade | null => {
      const { trades: current, barTimes: times, maxCandlestickQty: window } = latest.current;
      if (typeof param.hoveredObjectId === 'string') {
        const key = Number(param.hoveredObjectId.split(':')[0]);
        const item = current.find((entry) => entry.key === key);
        if (item) return item;
      }
      return typeof param.time === 'number' ? tradeAtTime(current, param.time, times, window) : null;
    };
    const handleMove = (param: MouseEventParams<Time>) => {
      const item = param.point ? tradeFor(param) : null;
      setHover(item && param.point ? { key: item.key, x: param.point.x, y: param.point.y } : null);
    };
    const handleClick = (param: MouseEventParams<Time>) => {
      const item = tradeFor(param);
      if (item) latest.current.onSelect(item.key);
    };
    chart.subscribeCrosshairMove(handleMove);
    chart.subscribeClick(handleClick);

    return () => {
      chart.unsubscribeCrosshairMove(handleMove);
      chart.unsubscribeClick(handleClick);
      chart.remove();
      handlesRef.current = null;
    };
  }, []);

  // Hora en el eje solo en temporalidades menores a un dia
  useEffect(() => {
    handlesRef.current?.chart.applyOptions({ timeScale: { timeVisible: intraday } });
  }, [intraday]);

  // Tema claro u oscuro: se relee cuando cambia la preferencia del sistema
  useEffect(() => {
    const element = wrapRef.current;
    if (!element) return;
    const media = window.matchMedia(DARK_QUERY);
    const update = () => setTheme(readTheme(element));
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    const handles = handlesRef.current;
    if (!handles || !theme) return;
    handles.chart.applyOptions({
      layout: { background: { type: ColorType.Solid, color: theme.surface }, textColor: theme.muted },
      grid: { vertLines: { color: withAlpha(theme.border, 0.6) }, horzLines: { color: withAlpha(theme.border, 0.6) } },
      rightPriceScale: { borderColor: theme.border },
      timeScale: { borderColor: theme.border },
    });
    handles.candles.applyOptions({
      upColor: theme.up,
      downColor: theme.down,
      borderUpColor: theme.up,
      borderDownColor: theme.down,
      wickUpColor: theme.up,
      wickDownColor: theme.down,
    });
    handles.stopLoss.applyOptions({ color: theme.down });
    handles.takeProfit.applyOptions({ color: theme.up });
  }, [theme]);

  // Velas y volumen; encuadra todo el rango al cargar
  useEffect(() => {
    const handles = handlesRef.current;
    if (!handles || !theme) return;
    handles.candles.setData(bars.map((bar) => ({ time: asTime(bar.time), open: bar.open, high: bar.high, low: bar.low, close: bar.close })));
    handles.volume.applyOptions({ visible: hasVolume });
    handles.volume.setData(
      hasVolume
        ? bars.map((bar) => ({
            time: asTime(bar.time),
            value: bar.volume,
            color: withAlpha(bar.close >= bar.open ? theme.up : theme.down, 0.35),
          }))
        : [],
    );
    handles.chart.timeScale().fitContent();
  }, [bars, hasVolume, theme]);

  useEffect(() => {
    const handles = handlesRef.current;
    if (!handles || !theme) return;
    const items: SeriesMarker<Time>[] = markers.map((marker) => {
      const base = { id: marker.id, time: asTime(marker.time), shape: marker.shape, color: theme.tones[marker.tone], size: marker.size };
      return marker.position === 'atPriceMiddle'
        ? { ...base, position: 'atPriceMiddle', price: marker.price! }
        : { ...base, position: marker.position };
    });
    handles.markers.setMarkers(items);
  }, [markers, theme]);

  // Operacion seleccionada: SL/TP, banda, activacion y zoom sobre ella
  useEffect(() => {
    const handles = handlesRef.current;
    if (!handles || !theme) return;
    if (!overlay) {
      handles.stopLoss.setData([]);
      handles.takeProfit.setData([]);
      handles.band.setData([]);
      return;
    }
    const ends = overlay.end > overlay.start ? [overlay.start, overlay.end] : [overlay.start];
    handles.stopLoss.setData(ends.map((time) => ({ time: asTime(time), value: overlay.stopLoss })));
    handles.takeProfit.setData(ends.map((time) => ({ time: asTime(time), value: overlay.takeProfit })));
    const shade = withAlpha(theme.accent, 0.1);
    handles.band.setData(
      barTimes.flatMap((time) => {
        if (time === overlay.activatedAt) return [{ time: asTime(time), value: 1, color: withAlpha(theme.activation, 0.55) }];
        return time >= overlay.start && time <= overlay.end ? [{ time: asTime(time), value: 1, color: shade }] : [];
      }),
    );
    handles.chart.timeScale().setVisibleLogicalRange(zoomRange(overlay, barTimes));
  }, [overlay, barTimes, theme]);

  const hovered = hover ? byKey.get(hover.key) : undefined;
  const plotWidth = plotRef.current?.clientWidth ?? 0;

  return (
    <figure ref={wrapRef} className="candle-chart">
      <div
        ref={plotRef}
        className="candle-chart__plot"
        style={{ height: HEIGHT }}
        role="img"
        aria-label={t(
          `Velas con ${trades.length} senales de la variante elegida. El detalle esta en la tabla de operaciones.`,
          `Candles with ${trades.length} signals of the chosen variant. The detail is in the trades table.`,
        )}
      />
      {hover && hovered && (
        <div
          className="equity-chart__tooltip candle-chart__tooltip"
          style={{
            left: hover.x,
            top: Math.min(hover.y, HEIGHT - 140),
            transform: hover.x > plotWidth / 2 ? 'translateX(calc(-100% - 12px))' : 'translateX(12px)',
          }}
        >
          <TradeTooltip item={hovered} />
        </div>
      )}
      <figcaption className="candle-chart__legend small">
        <span>
          <span className="candle-chart__glyph" data-tone="signal" aria-hidden="true">
            {tagAction.toUpperCase() === 'SELL' ? '▼' : '▲'}
          </span>
          {t('Senal', 'Signal')}
        </span>
        <span>
          <span className="candle-chart__glyph" data-tone="entry" aria-hidden="true">
            ●
          </span>
          {t('Entrada', 'Entry')}
        </span>
        {(['tp', 'sl', 'expired', 'canceled'] as const).map((tone) => (
          <span key={tone}>
            <span className="candle-chart__glyph" data-tone={tone} aria-hidden="true">
              ■
            </span>
            {t(BACKTEST_EXIT_REASONS[tone.toUpperCase()]!.label)}
          </span>
        ))}
        <span>
          <span className="candle-chart__glyph" data-tone="neutral" aria-hidden="true">
            •
          </span>
          {t('Sin operacion', 'No trade')}
        </span>
        <span className="muted">
          {t('Clic en una operacion para ver SL, TP y el periodo abierto.', 'Click a trade to see SL, TP and the holding period.')}
        </span>
      </figcaption>
    </figure>
  );
}

function TradeTooltip({ item }: { item: IndexedTrade }) {
  const { trade } = item;
  const reason = BACKTEST_EXIT_REASONS[trade.exitReason];
  return (
    <>
      <strong className="exit-tag" data-exit={trade.exitReason}>
        {reason ? t(reason.label) : trade.exitReason}
      </strong>
      <span>
        <span className="pnl" data-tone={pnlTone(trade.rMultiple)}>
          {formatR(trade.rMultiple)}
        </span>{' '}
        · {formatSignedPercentUnits(trade.returnPct)}
      </span>
      <span>
        {t('Velas', 'Candles')}: {trade.entryAt ? trade.barsHeld : '—'}
      </span>
      <span>
        MAE {formatSignedPercentUnits(trade.maePct === null ? null : -Math.abs(trade.maePct))} · MFE{' '}
        {formatSignedPercentUnits(trade.mfePct)}
      </span>
    </>
  );
}
