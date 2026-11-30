import { useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { BACKTEST_CLOSED_EXITS, BACKTEST_VARIANT_LABELS, BacktestVariant, type BacktestTrade } from '../models/backtest';
import { formatDate, formatDateTime, formatR, parseApiDate } from '../utils/format';
import { t } from '../i18n/language';

interface Point {
  time: number;
  value: number; // R acumulado despues de la operacion
}

interface Series {
  variant: BacktestVariant;
  points: Point[];
}

const HEIGHT = 240;
const WIDE_MARGIN = { top: 12, right: 96, bottom: 28, left: 52 };
// En telefono el area del grafico es angosta: margenes justos para el eje y la etiqueta final
const NARROW_MARGIN = { top: 12, right: 64, bottom: 28, left: 44 };
const NARROW_WIDTH = 480;
// Espacio horizontal que necesita una fecha del eje X sin pisarse con la siguiente
const X_TICK_SPACING = 110;
const VARIANTS: readonly BacktestVariant[] = [BacktestVariant.TriggerOnly, BacktestVariant.WithConditions];

// R acumulado por fecha de salida, solo operaciones cerradas (igual que maxDrawdownR en backtest/metrics.go)
function buildSeries(trades: readonly BacktestTrade[]): Series[] {
  return VARIANTS.map((variant) => {
    const closed = trades
      .filter((trade) => trade.variant === variant && BACKTEST_CLOSED_EXITS.includes(trade.exitReason) && trade.rMultiple !== null)
      .map((trade) => ({ time: parseApiDate(trade.exitAt)?.getTime() ?? NaN, r: trade.rMultiple! }))
      .filter((item) => Number.isFinite(item.time))
      .sort((a, b) => a.time - b.time);
    let total = 0;
    return { variant, points: closed.map((item) => ({ time: item.time, value: (total += item.r) })) };
  });
}

// Marcas "redondas" del eje Y (1, 2, 5 x 10^n)
function niceTicks(min: number, max: number, count: number): number[] {
  const span = max - min || 1;
  const raw = span / count;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * magnitude).find((candidate) => candidate >= raw) ?? raw;
  const ticks: number[] = [];
  for (let value = Math.ceil(min / step) * step; value <= max + step / 1e6; value += step) {
    ticks.push(Math.abs(value) < step / 1e6 ? 0 : value);
  }
  return ticks;
}

// R acumulado final de la serie, null si no tiene operaciones
function lastValue(points: readonly Point[]): number | null {
  return points.length > 0 ? points[points.length - 1]!.value : null;
}

// Ultimo valor de la serie en o antes de un instante; 0 antes de la primera operacion
function valueAt(points: readonly Point[], time: number): number | null {
  if (points.length === 0) return null;
  let value = 0;
  for (const point of points) {
    if (point.time > time) break;
    value = point.value;
  }
  return value;
}

// Curva de R acumulado de las dos variantes. Linea por variante, leyenda, etiqueta directa al final y cruz con tooltip
export function BacktestEquityChart({ trades }: { trades: readonly BacktestTrade[] }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [hoverTime, setHoverTime] = useState<number | null>(null);

  const series = useMemo(() => buildSeries(trades), [trades]);
  const all = series.flatMap((item) => item.points);
  const hasPoints = all.length > 0;

  useLayoutEffect(() => {
    const element = wrapRef.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(280, Math.round(entry!.contentRect.width))));
    observer.observe(element);
    return () => observer.disconnect();
  }, [hasPoints]);

  if (!hasPoints) {
    return <p className="muted">{t('No hay operaciones cerradas para graficar.', 'There are no closed trades to chart.')}</p>;
  }

  const minTime = Math.min(...all.map((point) => point.time));
  const maxTime = Math.max(...all.map((point) => point.time));
  const values = [0, ...all.map((point) => point.value)];
  const yTicks = niceTicks(Math.min(...values), Math.max(...values), 4);
  const yMin = Math.min(yTicks[0]!, ...values);
  const yMax = Math.max(yTicks[yTicks.length - 1]!, ...values);

  const MARGIN = width < NARROW_WIDTH ? NARROW_MARGIN : WIDE_MARGIN;
  const plotWidth = width - MARGIN.left - MARGIN.right;
  const plotHeight = HEIGHT - MARGIN.top - MARGIN.bottom;
  const x = (time: number) => MARGIN.left + (maxTime === minTime ? plotWidth / 2 : ((time - minTime) / (maxTime - minTime)) * plotWidth);
  const y = (value: number) => MARGIN.top + (1 - (value - yMin) / (yMax - yMin || 1)) * plotHeight;

  // Escalones: el R acumulado cambia en la salida de cada operacion; arranca en 0 en la primera fecha
  const path = (points: readonly Point[]) => {
    if (points.length === 0) return '';
    let d = `M${x(minTime)},${y(0)}`;
    let previous = 0;
    for (const point of points) {
      d += ` H${x(point.time)} V${y(point.value)}`;
      previous = point.value;
    }
    return `${d} H${x(maxTime)} V${y(previous)}`;
  };

  // Entre 2 y 4 fechas segun el ancho disponible (en telefono solo el inicio y el fin)
  const xTickCount = Math.min(4, Math.max(2, Math.floor(plotWidth / X_TICK_SPACING) + 1));
  const xTicks =
    maxTime === minTime
      ? [minTime]
      : Array.from({ length: xTickCount }, (_, index) => minTime + (index / (xTickCount - 1)) * (maxTime - minTime));

  const handleMove = (event: PointerEvent<SVGRectElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const fraction = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    setHoverTime(minTime + fraction * (maxTime - minTime));
  };

  const hoverValues = hoverTime === null ? [] : series.map((item) => ({ variant: item.variant, value: valueAt(item.points, hoverTime) }));
  const tooltipLeft = hoverTime === null ? 0 : x(hoverTime);

  return (
    <figure className="equity-chart">
      <figcaption className="equity-chart__legend">
        {series.map((item) => (
          <span key={item.variant} className="equity-chart__key" data-variant={item.variant}>
            <span className="equity-chart__swatch" aria-hidden="true" />
            {t(BACKTEST_VARIANT_LABELS[item.variant])}
          </span>
        ))}
      </figcaption>
      <div ref={wrapRef} className="equity-chart__plot">
        <svg
          width={width}
          height={HEIGHT}
          role="img"
          aria-label={t(
            `R acumulado por fecha de salida: ${series.map((item) => `${BACKTEST_VARIANT_LABELS[item.variant].es} ${formatR(lastValue(item.points))}`).join(', ')}`,
            `Cumulative R by exit date: ${series.map((item) => `${BACKTEST_VARIANT_LABELS[item.variant].en} ${formatR(lastValue(item.points))}`).join(', ')}`,
          )}
        >
          {yTicks.map((tick) => (
            <g key={tick}>
              <line
                className={tick === 0 ? 'equity-chart__zero' : 'equity-chart__grid'}
                x1={MARGIN.left}
                x2={MARGIN.left + plotWidth}
                y1={y(tick)}
                y2={y(tick)}
              />
              <text className="equity-chart__tick" x={MARGIN.left - 8} y={y(tick)} dy="0.32em" textAnchor="end">
                {formatR(tick)}
              </text>
            </g>
          ))}
          {xTicks.map((tick, index) => (
            <text
              key={tick}
              className="equity-chart__tick"
              x={x(tick)}
              y={HEIGHT - 8}
              textAnchor={xTicks.length === 1 ? 'middle' : index === 0 ? 'start' : index === xTicks.length - 1 ? 'end' : 'middle'}
            >
              {formatDate(new Date(tick).toISOString())}
            </text>
          ))}
          {series.map((item) => {
            const last = item.points[item.points.length - 1];
            return (
              item.points.length > 0 && (
                <g key={item.variant} data-variant={item.variant} className="equity-chart__series">
                  <path className="equity-chart__line" d={path(item.points)} />
                  <circle className="equity-chart__end" cx={x(maxTime)} cy={y(last!.value)} r={4} />
                  <text className="equity-chart__label" x={x(maxTime) + 8} y={y(last!.value)} dy="0.32em">
                    {formatR(last!.value)}
                  </text>
                </g>
              )
            );
          })}
          {hoverTime !== null && (
            <line
              className="equity-chart__crosshair"
              x1={x(hoverTime)}
              x2={x(hoverTime)}
              y1={MARGIN.top}
              y2={MARGIN.top + plotHeight}
            />
          )}
          <rect
            className="equity-chart__hit"
            x={MARGIN.left}
            y={MARGIN.top}
            width={plotWidth}
            height={plotHeight}
            onPointerMove={handleMove}
            onPointerLeave={() => setHoverTime(null)}
          />
        </svg>
        {hoverTime !== null && (
          <div
            className="equity-chart__tooltip"
            style={{ left: tooltipLeft, transform: tooltipLeft > width / 2 ? 'translateX(calc(-100% - 12px))' : 'translateX(12px)' }}
          >
            <strong>{formatDateTime(new Date(hoverTime).toISOString())}</strong>
            {hoverValues.map((item) => (
              <span key={item.variant} className="equity-chart__key" data-variant={item.variant}>
                <span className="equity-chart__swatch" aria-hidden="true" />
                {t(BACKTEST_VARIANT_LABELS[item.variant])}: {formatR(item.value)}
              </span>
            ))}
          </div>
        )}
      </div>
    </figure>
  );
}
