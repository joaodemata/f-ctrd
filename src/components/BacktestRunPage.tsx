import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { getBacktestRun, getBacktestRunBars } from '../api/backtests';
import { useApiQuery } from '../hooks/useApiQuery';
import { useHashParams } from '../hooks/useHashRoute';
import {
  BACKTEST_CLOSED_EXITS,
  BACKTEST_EXIT_REASONS,
  BACKTEST_STATE_SOURCE_LABELS,
  BACKTEST_VARIANT_LABELS,
  BacktestRunStatusTag,
  BacktestVariant,
  conditionSourceLabel,
  isBacktestRunPending,
  type BacktestConditionState,
  type BacktestMetrics,
  type BacktestResults,
  type BacktestRun,
  type BacktestRunCondition,
  type BacktestTrade,
} from '../models/backtest';
import {
  formatDate,
  formatDateTime,
  formatPercent,
  formatPrice,
  formatR,
  formatSignedPercentUnits,
  pnlTone,
} from '../utils/format';
import { tradesOfVariant, type IndexedTrade } from '../utils/backtestChart';
import { BacktestEquityChart } from './BacktestEquityChart';
import { backtestRunDuration } from './BacktestRunsPage';
import { CopyButton } from './CopyButton';
import { ErrorBanner } from './ErrorBanner';
import { Pagination } from './Pagination';
import { StatusBadge } from './StatusBadge';
import { t } from '../i18n/language';

// lightweight-charts solo hace falta en esta pagina del super usuario: va en su propio chunk
const BacktestCandleChart = lazy(() => import('./BacktestCandleChart').then((module) => ({ default: module.BacktestCandleChart })));

const PENDING_POLL_MS = 10_000;
const VARIANTS: readonly BacktestVariant[] = [BacktestVariant.TriggerOnly, BacktestVariant.WithConditions];
const TRADES_LIMIT = 25;

type Tone = 'up' | 'down' | undefined;

interface MetricRow {
  label: string;
  hint?: string;
  value: (metrics: BacktestMetrics) => string;
  tone?: (metrics: BacktestMetrics) => Tone;
  // Separador antes de la fila (cuentas -> resultados)
  group?: string;
}

const count = (key: keyof BacktestMetrics) => (metrics: BacktestMetrics) => String(metrics[key] ?? '—');

function metricRows(): MetricRow[] {
  return [
    { group: t('Senales', 'Signals'), label: t('Senales', 'Signals'), hint: t('Velas con alerta de entrada del pine_code', 'Candles with an entry alert from the pine_code'), value: count('signals') },
    {
      label: t('Senales saltadas', 'Skipped signals'),
      hint: t('Habia una oportunidad del trigger abierta, como en vivo', 'An opportunity of the trigger was open, as in live'),
      value: count('skippedSignals'),
    },
    { label: t('Operaciones cerradas', 'Closed trades'), hint: 'TP + SL + ' + t('expiradas', 'expired'), value: count('tradeCount') },
    { label: t('Ganadoras / perdedoras', 'Winners / losers'), value: (m) => `${m.wins} / ${m.losses}` },
    { label: 'TP / SL / ' + t('expiradas', 'expired'), value: (m) => `${m.takeProfits} / ${m.stopLosses} / ${m.expired}` },
    {
      label: t('Sin operacion', 'No trade'),
      hint: t('Canceladas / no activadas / entrada invalida', 'Canceled / not activated / invalid entry'),
      value: (m) => `${m.canceled} / ${m.notActivated} / ${m.invalidEntries}`,
    },
    { label: t('Fin de datos', 'End of data'), hint: t('No entran en las metricas', 'Not counted in the metrics'), value: count('endOfData') },
    {
      group: t('Resultados', 'Results'),
      label: t('Tasa de acierto', 'Hit rate'),
      hint: t('Ganadoras / cerradas', 'Winners / closed'),
      value: (m) => formatPercent(m.hitRate),
    },
    { label: t('R total', 'Total R'), value: (m) => formatR(m.totalR), tone: (m) => pnlTone(m.totalR) },
    {
      label: t('Esperanza', 'Expectancy'),
      hint: t('R promedio por operacion', 'Average R per trade'),
      value: (m) => formatR(m.averageR),
      tone: (m) => pnlTone(m.averageR),
    },
    {
      label: t('Esperanza en %', 'Expectancy in %'),
      hint: t('Resultado neto promedio por operacion', 'Average net result per trade'),
      value: (m) => formatSignedPercentUnits(m.expectancyPct),
      tone: (m) => pnlTone(m.expectancyPct),
    },
    { label: t('R promedio ganadoras', 'Average winning R'), value: (m) => formatR(m.averageWinR) },
    { label: t('R promedio perdedoras', 'Average losing R'), value: (m) => formatR(m.averageLossR) },
    {
      label: t('Maxima caida', 'Max drawdown'),
      hint: t('Mayor caida del R acumulado', 'Largest drop of the cumulative R'),
      value: (m) => (m.maxDrawdownR === null ? '—' : formatR(-Math.abs(m.maxDrawdownR))),
      tone: (m) => (m.maxDrawdownR ? 'down' : undefined),
    },
    {
      label: t('Peor movimiento en contra', 'Worst adverse move'),
      value: (m) => formatSignedPercentUnits(m.maxAdverseMovePct === null ? null : -Math.abs(m.maxAdverseMovePct)),
    },
    { label: t('Mejor movimiento a favor', 'Best favourable move'), value: (m) => formatSignedPercentUnits(m.maxFavourableMovePct) },
  ];
}

const metricsOf = (results: BacktestResults, variant: BacktestVariant): BacktestMetrics =>
  variant === BacktestVariant.TriggerOnly ? results.triggerOnly : results.withConditions;

// Tarjetas de la variante elegida, con el valor de la otra en chico para comparar (sin condiciones son iguales y no se
// muestra). Primero los resultados, despues las cuentas de senales
function MetricCards({ results, variant, compare }: { results: BacktestResults; variant: BacktestVariant; compare: boolean }) {
  const rows = metricRows();
  const resultsStart = rows.findIndex((row) => row.group === t('Resultados', 'Results'));
  const groups = [
    { title: t('Resultados', 'Results'), rows: rows.slice(resultsStart) },
    { title: t('Senales', 'Signals'), rows: rows.slice(0, resultsStart) },
  ];
  const metrics = metricsOf(results, variant);
  const other = VARIANTS.find((item) => item !== variant)!;
  const otherMetrics = metricsOf(results, other);
  return (
    <>
      {groups.map((group) => (
        <div key={group.title} className="metric-group">
          <h3>{group.title}</h3>
          <div className="metric-cards">
            {group.rows.map((row) => (
              <div key={row.label} className="metric-card" title={row.hint}>
                <span className="metric-card__label">{row.label}</span>
                <strong className="metric-card__value pnl" data-tone={row.tone?.(metrics)}>
                  {row.value(metrics)}
                </strong>
                {compare && (
                  <span className="metric-card__compare small" data-variant={other}>
                    <span className="equity-chart__swatch" aria-hidden="true" />
                    {t(BACKTEST_VARIANT_LABELS[other])}: {row.value(otherMetrics)}
                  </span>
                )}
                {row.hint && <span className="metric-card__hint small">{row.hint}</span>}
              </div>
            ))}
          </div>
        </div>
      ))}
    </>
  );
}

function VariantToggle({ variant, onChange }: { variant: BacktestVariant; onChange: (variant: BacktestVariant) => void }) {
  return (
    <div className="segmented variant-toggle" role="group" aria-label={t('Variante', 'Variant')}>
      {VARIANTS.map((item) => (
        <button key={item} type="button" data-variant={item} aria-pressed={variant === item} onClick={() => onChange(item)}>
          {t(BACKTEST_VARIANT_LABELS[item])}
        </button>
      ))}
    </div>
  );
}

// Velas de la corrida con los trades de la variante. Se piden una vez, cuando la corrida ya tiene resultados
function ChartSection({
  run,
  trades,
  selectedKey,
  onSelect,
}: {
  run: BacktestRun;
  trades: readonly IndexedTrade[];
  selectedKey: number | null;
  onSelect: (key: number) => void;
}) {
  const query = useApiQuery((signal) => getBacktestRunBars(run, signal), [run.id]);
  const bars = query.data?.bars ?? null;
  if (query.isLoading) return <p className="empty">{t('Cargando velas…', 'Loading candles…')}</p>;
  if (query.error && !query.data) return <ErrorBanner error={query.error} onRetry={query.refetch} />;
  if (!bars || bars.length === 0) {
    return <p className="empty">{t('La corrida no tiene velas para graficar.', 'The run has no candles to chart.')}</p>;
  }
  return (
    <>
      {trades.length === 0 && (
        <p className="muted small">{t('Esta variante no tiene operaciones.', 'This variant has no trades.')}</p>
      )}
      <Suspense fallback={<p className="empty">{t('Cargando grafico…', 'Loading chart…')}</p>}>
        <BacktestCandleChart
        bars={bars}
        trades={trades}
        tagAction={run.tagAction}
        tagCandlestickTimeframe={run.tagCandlestickTimeframe}
        maxCandlestickQty={run.maxCandlestickQty}
        selectedKey={selectedKey}
        onSelect={onSelect}
        />
      </Suspense>
    </>
  );
}

function CoverageBar({ condition }: { condition: BacktestRunCondition }) {
  const parts = [
    { key: 'evaluation', pct: condition.coveragePctEvaluations, label: BACKTEST_STATE_SOURCE_LABELS.EVALUATION! },
    { key: 'current', pct: condition.coveragePctCurrentData, label: BACKTEST_STATE_SOURCE_LABELS.CURRENT_DATA! },
    { key: 'unknown', pct: condition.coveragePctUnknown, label: BACKTEST_STATE_SOURCE_LABELS.UNKNOWN! },
  ];
  return (
    <div className="coverage">
      <div className="coverage__bar" aria-hidden="true">
        {parts.map((part) => part.pct > 0 && <span key={part.key} data-source={part.key} style={{ flexGrow: part.pct }} />)}
      </div>
      <div className="coverage__legend small">
        {parts.map((part) => (
          <span key={part.key} data-source={part.key}>
            <span className="coverage__swatch" aria-hidden="true" />
            {t(part.label)} {Math.round(part.pct)}%
          </span>
        ))}
      </div>
    </div>
  );
}

function ConditionsSection({ run }: { run: BacktestRun }) {
  const conditions = run.conditions ?? [];
  if (conditions.length === 0) {
    return (
      <p className="muted">
        {t(
          'El trigger no tiene condiciones: las dos variantes son iguales.',
          'The trigger has no conditions: both variants are the same.',
        )}
      </p>
    );
  }
  return (
    <div className="table-wrap">
      <table className="table table--cards">
        <thead>
          <tr>
            <th scope="col">{t('Condicion', 'Condition')}</th>
            <th scope="col" className="num">
              {t('Consultas', 'Checks')}
            </th>
            <th scope="col">{t('Origen de los estados', 'Source of the states')}</th>
          </tr>
        </thead>
        <tbody>
          {conditions.map((condition) => (
            <tr key={condition.idCondition} className="table__row">
              <td className="cell--main">
                <strong>{condition.nameCondition || condition.tagCondition}</strong>
                <div className="muted small">
                  {condition.tagCondition} · {condition.callbackFunction}
                </div>
                {condition.currentDataError && (
                  <div className="form-field__error small">
                    {t('Error del proveedor', 'Provider error')}: {condition.currentDataError}
                  </div>
                )}
              </td>
              <td className="num" data-label={t('Consultas', 'Checks')}>
                {condition.checks}
              </td>
              <td data-label={t('Origen de los estados', 'Source of the states')}>
                <CoverageBar condition={condition} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ConditionStates({ states, run }: { states: BacktestConditionState[]; run: BacktestRun }) {
  if (states.length === 0) return <span className="muted">—</span>;
  const names = new Map((run.conditions ?? []).map((condition) => [condition.idCondition, condition.tagCondition]));
  const accepted = states.filter((state) => state.accepted).length;
  const detail = states
    .map((state) => {
      const source = BACKTEST_STATE_SOURCE_LABELS[state.source];
      const value = state.value === null ? '' : ` = ${state.value}`;
      return `${names.get(state.idCondition) ?? state.idCondition}: ${state.accepted ? '✓' : '✗'}${value} (${source ? t(source) : state.source})`;
    })
    .join('\n');
  return (
    <span title={detail} className={accepted === states.length ? 'pnl' : 'muted'} data-tone={accepted === states.length ? 'up' : undefined}>
      {accepted}/{states.length}
    </span>
  );
}

interface TradesSectionProps {
  run: BacktestRun;
  trades: readonly IndexedTrade[];
  selectedKey: number | null;
  onSelect: (key: number) => void;
}

function TradesSection({ run, trades: variantTrades, selectedKey, onSelect }: TradesSectionProps) {
  const [exit, setExit] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(TRADES_LIMIT);
  const hasConditions = (run.conditions ?? []).length > 0;

  const trades = useMemo(() => variantTrades.filter((item) => !exit || item.trade.exitReason === exit), [variantTrades, exit]);
  const visible = trades.slice((page - 1) * limit, page * limit);

  // Al cambiar de variante vuelve a la primera pagina
  useEffect(() => setPage(1), [variantTrades]);

  // Seleccion desde el grafico: abre la pagina donde esta la fila
  useEffect(() => {
    const index = trades.findIndex((item) => item.key === selectedKey);
    if (index >= 0) setPage(Math.floor(index / limit) + 1);
  }, [selectedKey, trades, limit]);

  return (
    <>
      <div className="filters">
        <label className="field">
          <span>{t('Salida', 'Exit')}</span>
          <select
            value={exit}
            onChange={(event) => {
              setExit(event.target.value);
              setPage(1);
            }}
          >
            <option value="">{t('Todas', 'All')}</option>
            {Object.entries(BACKTEST_EXIT_REASONS).map(([reason, info]) => (
              <option key={reason} value={reason}>
                {t(info.label)}
              </option>
            ))}
          </select>
        </label>
      </div>

      {trades.length === 0 ? (
        <p className="empty">{t('No hay operaciones con estos filtros.', 'No trades match these filters.')}</p>
      ) : (
        <>
          <div className="table-wrap">
            <table className="table table--cards trades-table">
              <thead>
                <tr>
                  <th scope="col">{t('Senal', 'Signal')}</th>
                  <th scope="col">{t('Entrada', 'Entry')}</th>
                  <th scope="col">{t('Salida', 'Exit')}</th>
                  <th scope="col">{t('Motivo', 'Reason')}</th>
                  <th scope="col" className="num">
                    {t('Precio entrada', 'Entry price')}
                  </th>
                  <th scope="col" className="num">
                    {t('Precio salida', 'Exit price')}
                  </th>
                  <th scope="col" className="num">
                    R
                  </th>
                  <th scope="col" className="num">
                    {t('Retorno', 'Return')}
                  </th>
                  <th scope="col" className="num">
                    {t('Velas', 'Candles')}
                  </th>
                  {hasConditions && <th scope="col">{t('Condiciones', 'Conditions')}</th>}
                </tr>
              </thead>
              <tbody>
                {visible.map((item) => (
                  <TradeRow
                    key={item.key}
                    trade={item.trade}
                    run={run}
                    hasConditions={hasConditions}
                    selected={item.key === selectedKey}
                    onSelect={() => onSelect(item.key)}
                  />
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            page={page}
            limit={limit}
            total={trades.length}
            onPageChange={setPage}
            onLimitChange={(next) => {
              setLimit(next);
              setPage(1);
            }}
          />
        </>
      )}
    </>
  );
}

interface TradeRowProps {
  trade: BacktestTrade;
  run: BacktestRun;
  hasConditions: boolean;
  selected: boolean;
  onSelect: () => void;
}

function TradeRow({ trade, run, hasConditions, selected, onSelect }: TradeRowProps) {
  const reason = BACKTEST_EXIT_REASONS[trade.exitReason];
  const closed = BACKTEST_CLOSED_EXITS.includes(trade.exitReason);
  return (
    <tr
      className="table__row trades-table__row"
      data-exit={trade.exitReason}
      aria-selected={selected}
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onSelect();
        }
      }}
    >
      <td className="cell--main" data-label={t('Senal', 'Signal')}>
        {formatDateTime(trade.signalAt)}
        {trade.activatedAt && (
          <div className="muted small">
            {t('Activada', 'Activated')} {formatDateTime(trade.activatedAt)}
          </div>
        )}
      </td>
      <td data-label={t('Entrada', 'Entry')}>
        {trade.entryAt ? formatDateTime(trade.entryAt) : <span className="muted">{t('sin operacion', 'no trade')}</span>}
      </td>
      <td data-label={t('Salida', 'Exit')}>{trade.exitAt ? formatDateTime(trade.exitAt) : <span className="muted">—</span>}</td>
      <td data-label={t('Motivo', 'Reason')}>
        <span className="exit-tag" data-closed={closed} data-exit={trade.exitReason} title={reason ? t(reason.hint) : undefined}>
          {reason ? t(reason.label) : trade.exitReason}
        </span>
      </td>
      <td className="num" data-label={t('Precio entrada', 'Entry price')}>
        {formatPrice(trade.entryPrice)}
      </td>
      <td className="num" data-label={t('Precio salida', 'Exit price')}>
        {formatPrice(trade.exitPrice)}
      </td>
      <td className="num" data-label="R">
        <span className="pnl" data-tone={pnlTone(trade.rMultiple)}>
          {formatR(trade.rMultiple)}
        </span>
      </td>
      <td className="num" data-label={t('Retorno', 'Return')}>
        <span className="pnl" data-tone={pnlTone(trade.returnPct)}>
          {formatSignedPercentUnits(trade.returnPct)}
        </span>
      </td>
      <td className="num" data-label={t('Velas', 'Candles')}>
        {trade.entryAt ? trade.barsHeld : '—'}
      </td>
      {hasConditions && (
        <td data-label={t('Condiciones', 'Conditions')}>
          <ConditionStates states={trade.conditions ?? []} run={run} />
        </td>
      )}
    </tr>
  );
}

function RunInfo({ run }: { run: BacktestRun }) {
  const duration = backtestRunDuration(run);
  return (
    <div className="detail__grid">
      <div>
        <h4>Trigger</h4>
        <dl className="kv">
          <dt>Tag</dt>
          <dd>{run.tagTrigger}</dd>
          <dt>{t('Accion', 'Action')}</dt>
          <dd>{run.action || run.tagAction}</dd>
          <dt>{t('Ventana', 'Window')}</dt>
          <dd>
            {run.maxCandlestickQty} {t('velas de', 'candles of')} {run.tagCandlestickTimeframe}
          </dd>
          <dt>Pine</dt>
          <dd>
            {run.pineCodeSha256 ? (
              <code className="small" title={run.pineCodeSha256}>
                {run.pineCodeSha256.slice(0, 12)}…
              </code>
            ) : (
              <span className="muted">{t('sin codigo', 'no code')}</span>
            )}
          </dd>
        </dl>
        <p className="small">
          <a href={`#/backtesting?idTrigger=${run.idTrigger}`}>{t('Corridas de este trigger', 'Runs of this trigger')}</a>
        </p>
      </div>
      <div>
        <h4>Dataset</h4>
        <dl className="kv">
          <dt>Asset</dt>
          <dd>{run.asset || run.tagAsset}</dd>
          <dt>{t('Periodo', 'Period')}</dt>
          <dd>
            {formatDate(run.datasetFirstBarAt)} → {formatDate(run.datasetLastBarAt)}
          </dd>
          <dt>SHA-256</dt>
          <dd className="copy-row">
            <code className="small" title={run.datasetSha256}>
              {run.datasetSha256.slice(0, 12)}…
            </code>
            <CopyButton text={run.datasetSha256} />
          </dd>
        </dl>
        <p className="small">
          <a href={`#/backtesting?idDataset=${run.idDataset}`}>{t('Corridas de este dataset', 'Runs of this dataset')}</a>
        </p>
      </div>
      <div>
        <h4>{t('Costos y datos', 'Costs and data')}</h4>
        <dl className="kv">
          <dt>{t('Comision', 'Fee')}</dt>
          <dd>
            {run.settings.feeBps} {t('pb por lado', 'bps per side')}
          </dd>
          <dt>{t('Deslizamiento', 'Slippage')}</dt>
          <dd>
            {run.settings.slippageBps} {t('pb', 'bps')}
          </dd>
          <dt>{t('Condiciones', 'Conditions')}</dt>
          <dd>{conditionSourceLabel(run.settings.conditionSource)}</dd>
        </dl>
      </div>
      <div>
        <h4>{t('Fechas', 'Dates')}</h4>
        <dl className="kv">
          <dt>{t('Encolada', 'Queued')}</dt>
          <dd>{formatDateTime(run.createdDate)}</dd>
          <dt>{t('Inicio', 'Start')}</dt>
          <dd>{run.startedAt ? formatDateTime(run.startedAt) : t('en cola', 'queued')}</dd>
          <dt>{t('Fin', 'End')}</dt>
          <dd>
            {run.finishedAt ? formatDateTime(run.finishedAt) : '—'}
            {duration && <span className="muted small"> · {duration}</span>}
          </dd>
        </dl>
      </div>
    </div>
  );
}

// Detalle de una corrida (#/backtesting/corrida?id=): metricas de la variante elegida, velas con sus trades, tabla de
// operaciones, cobertura de condiciones y curva de R
export function BacktestRunPage() {
  const idRun = useHashParams().get('id') ?? '';
  const [pending, setPending] = useState(false);
  const query = useApiQuery((signal) => getBacktestRun(idRun, signal), [idRun], {
    pollIntervalMs: pending ? PENDING_POLL_MS : 0,
  });
  const run = query.data;
  const runPending = !!run && isBacktestRunPending(run.tagStatus);
  if (runPending !== pending) setPending(runPending);

  // Una variante para tarjetas, grafico y tabla; la seleccion es la posicion del trade en run.trades
  const [variant, setVariant] = useState<BacktestVariant>(BacktestVariant.TriggerOnly);
  const [selectedKey, setSelectedKey] = useState<number | null>(null);
  const chartRef = useRef<HTMLElement>(null);
  const variantTrades = useMemo(() => tradesOfVariant(run?.trades, variant), [run?.trades, variant]);
  const hasConditions = (run?.conditions ?? []).length > 0;

  const changeVariant = (next: BacktestVariant) => {
    setVariant(next);
    setSelectedKey(null);
  };
  // Desde la tabla: el grafico queda arriba, se lo trae a la vista
  const selectFromTable = (key: number) => {
    setSelectedKey(key);
    chartRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  return (
    <main className="page">
      <p className="small">
        <a href="#/backtesting">← {t('Corridas de backtest', 'Backtest runs')}</a>
      </p>

      {!idRun && <p className="empty">{t('Falta el id de la corrida.', 'The run id is missing.')}</p>}
      {query.error && <ErrorBanner error={query.error} onRetry={query.refetch} stale={!!run} />}
      {idRun && query.isLoading && <p className="empty">{t('Cargando corrida…', 'Loading run…')}</p>}

      {run && (
        <>
          <div className="page__head">
            <div>
              <h1>{run.trigger || run.tagTrigger}</h1>
              <p className="muted small">
                {run.tagTrigger} · {run.asset || run.tagAsset} · {run.action || run.tagAction} · {run.tagCandlestickTimeframe}
              </p>
            </div>
            <div className="form-actions">
              <StatusBadge tag={run.tagStatus} label={run.status || run.tagStatus} />
              <a className="button" href={`#/backtesting?idDataset=${run.idDataset}&nuevo=1`}>
                {t('Repetir con otro ajuste', 'Rerun with other settings')}
              </a>
            </div>
          </div>

          <section className="panel panel--padded">
            <RunInfo run={run} />
          </section>

          {(run.error || run.tagStatus === BacktestRunStatusTag.Failed) && (
            <div className="error-banner" role="alert">
              <div>
                <strong>{t('La corrida fallo', 'The run failed')}</strong>
                {run.error && <p className="run-error">{run.error}</p>}
                {run.errorTrackingCode && <p className="tracking">{run.errorTrackingCode}</p>}
              </div>
            </div>
          )}

          {runPending && (
            <p className="notice" role="status">
              {run.startedAt
                ? t('El backtester esta ejecutando la corrida; la pagina se actualiza sola.', 'The backtester is running it; the page refreshes itself.')
                : t(
                    'En cola: el backtester la toma en el proximo minuto. La pagina se actualiza sola.',
                    'Queued: the backtester picks it up within the next minute. The page refreshes itself.',
                  )}
            </p>
          )}

          {run.results && (
            <>
              {hasConditions && (
                <div className="variant-bar">
                  <span className="muted small">{t('Variante', 'Variant')}</span>
                  <VariantToggle variant={variant} onChange={changeVariant} />
                </div>
              )}

              <section className="panel panel--padded">
                <h2>
                  {t('Metricas', 'Metrics')}
                  {hasConditions && <span className="muted"> · {t(BACKTEST_VARIANT_LABELS[variant])}</span>}
                </h2>
                <p className="muted small">
                  {t(
                    'Las mismas senales simuladas dos veces. Los resultados son netos de comisiones y deslizamiento y solo cuentan las operaciones cerradas (TP, SL y expiradas). 1R es el riesgo de la operacion (entrada - stop loss).',
                    'The same signals simulated twice. Results are net of fees and slippage and only count closed trades (TP, SL and expired). 1R is the risk of the trade (entry - stop loss).',
                  )}
                </p>
                <MetricCards results={run.results} variant={variant} compare={hasConditions} />
              </section>

              <section ref={chartRef} className="panel panel--padded">
                <h2>{t('Grafico', 'Chart')}</h2>
                <ChartSection run={run} trades={variantTrades} selectedKey={selectedKey} onSelect={setSelectedKey} />
              </section>

              <section className="panel panel--padded">
                <h2>{t('Operaciones', 'Trades')}</h2>
                <TradesSection run={run} trades={variantTrades} selectedKey={selectedKey} onSelect={selectFromTable} />
              </section>

              <section className="panel panel--padded">
                <h2>{t('Condiciones', 'Conditions')}</h2>
                <p className="muted small">
                  {t(
                    'De donde salio el estado de cada condicion en cada consulta. Sin datos cuenta como no cumplida, asi que una cobertura baja empeora la variante con condiciones.',
                    'Where the state of each condition came from on each check. No data counts as not met, so a low coverage hurts the variant with conditions.',
                  )}
                </p>
                <ConditionsSection run={run} />
              </section>

              <section className="panel panel--padded">
                <h2>{t('R acumulado', 'Cumulative R')}</h2>
                <BacktestEquityChart trades={run.trades ?? []} />
              </section>
            </>
          )}

          <p className="tracking copy-row">
            ID {run.id}
            <CopyButton text={run.id} />
          </p>
        </>
      )}
    </main>
  );
}
