import { useMemo, useState } from 'react';
import { getBacktestRun } from '../api/backtests';
import { useApiQuery } from '../hooks/useApiQuery';
import { useHashParams } from '../hooks/useHashRoute';
import {
  BACKTEST_CLOSED_EXITS,
  BACKTEST_EXIT_REASONS,
  BACKTEST_STATE_SOURCE_LABELS,
  BACKTEST_VARIANT_LABELS,
  BacktestVariant,
  conditionSourceLabel,
  isBacktestRunPending,
  type BacktestConditionState,
  type BacktestMetrics,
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
import { BacktestEquityChart } from './BacktestEquityChart';
import { backtestRunDuration } from './BacktestRunsPage';
import { CopyButton } from './CopyButton';
import { ErrorBanner } from './ErrorBanner';
import { Pagination } from './Pagination';
import { StatusBadge } from './StatusBadge';
import { t } from '../i18n/language';

const PENDING_POLL_MS = 15_000;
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
    { group: t('Senales', 'Signals'), label: t('Senales', 'Signals'), hint: t('Velas con CTRD_SIGNAL=1', 'Candles with CTRD_SIGNAL=1'), value: count('signals') },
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

function MetricsTable({ run }: { run: BacktestRun }) {
  const results = run.results!;
  const rows = metricRows();
  const variants: { key: BacktestVariant; metrics: BacktestMetrics }[] = [
    { key: BacktestVariant.TriggerOnly, metrics: results.triggerOnly },
    { key: BacktestVariant.WithConditions, metrics: results.withConditions },
  ];
  return (
    <div className="table-wrap">
      <table className="table metrics-table">
        <thead>
          <tr>
            <th scope="col">{t('Metrica', 'Metric')}</th>
            {variants.map((variant) => (
              <th key={variant.key} scope="col" className="num">
                <span className="equity-chart__key" data-variant={variant.key}>
                  <span className="equity-chart__swatch" aria-hidden="true" />
                  {t(BACKTEST_VARIANT_LABELS[variant.key])}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label} data-group={row.group ? 'start' : undefined}>
              <th scope="row">
                {row.label}
                {row.hint && <div className="muted small">{row.hint}</div>}
              </th>
              {variants.map((variant) => (
                <td key={variant.key} className="num">
                  <span className="pnl" data-tone={row.tone?.(variant.metrics)}>
                    {row.value(variant.metrics)}
                  </span>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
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

function TradesSection({ run }: { run: BacktestRun }) {
  const [variant, setVariant] = useState<BacktestVariant>(BacktestVariant.TriggerOnly);
  const [exit, setExit] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(TRADES_LIMIT);
  const hasConditions = (run.conditions ?? []).length > 0;

  const trades = useMemo(
    () => (run.trades ?? []).filter((trade) => trade.variant === variant && (!exit || trade.exitReason === exit)),
    [run.trades, variant, exit],
  );
  const visible = trades.slice((page - 1) * limit, page * limit);

  const changeVariant = (next: BacktestVariant) => {
    setVariant(next);
    setPage(1);
  };

  return (
    <>
      <div className="filters">
        <div className="field">
          <span>{t('Variante', 'Variant')}</span>
          <div className="segmented" role="group">
            {[BacktestVariant.TriggerOnly, BacktestVariant.WithConditions].map((item) => (
              <button key={item} type="button" data-variant={item} aria-pressed={variant === item} onClick={() => changeVariant(item)}>
                {t(BACKTEST_VARIANT_LABELS[item])}
              </button>
            ))}
          </div>
        </div>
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
            <table className="table table--cards">
              <thead>
                <tr>
                  <th scope="col">{t('Senal', 'Signal')}</th>
                  <th scope="col">{t('Entrada', 'Entry')}</th>
                  <th scope="col">{t('Salida', 'Exit')}</th>
                  <th scope="col" className="num">
                    SL / TP
                  </th>
                  <th scope="col" className="num">
                    {t('Velas', 'Candles')}
                  </th>
                  <th scope="col" className="num">
                    {t('Resultado', 'Result')}
                  </th>
                  <th scope="col" className="num">
                    MAE / MFE
                  </th>
                  {hasConditions && <th scope="col">{t('Condiciones', 'Conditions')}</th>}
                </tr>
              </thead>
              <tbody>
                {visible.map((trade, index) => (
                  <TradeRow key={`${trade.signalAt}-${index}`} trade={trade} run={run} hasConditions={hasConditions} />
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

function TradeRow({ trade, run, hasConditions }: { trade: BacktestTrade; run: BacktestRun; hasConditions: boolean }) {
  const reason = BACKTEST_EXIT_REASONS[trade.exitReason];
  const closed = BACKTEST_CLOSED_EXITS.includes(trade.exitReason);
  return (
    <tr className="table__row" data-exit={trade.exitReason}>
      <td className="cell--main" data-label={t('Senal', 'Signal')}>
        {formatDateTime(trade.signalAt)}
        {trade.activatedAt && (
          <div className="muted small">
            {t('Activada', 'Activated')} {formatDateTime(trade.activatedAt)}
          </div>
        )}
      </td>
      <td data-label={t('Entrada', 'Entry')}>
        {trade.entryAt ? (
          <>
            {formatPrice(trade.entryPrice)}
            <div className="muted small">{formatDateTime(trade.entryAt)}</div>
          </>
        ) : (
          <span className="muted">{t('sin operacion', 'no trade')}</span>
        )}
      </td>
      <td data-label={t('Salida', 'Exit')}>
        <span className="exit-tag" data-closed={closed} data-exit={trade.exitReason} title={reason ? t(reason.hint) : undefined}>
          {reason ? t(reason.label) : trade.exitReason}
        </span>
        {trade.exitAt && (
          <div className="muted small">
            {formatPrice(trade.exitPrice)} · {formatDateTime(trade.exitAt)}
          </div>
        )}
      </td>
      <td className="num" data-label="SL / TP">
        {formatPrice(trade.stopLoss)}
        <div className="muted small">{formatPrice(trade.takeProfit)}</div>
      </td>
      <td className="num" data-label={t('Velas', 'Candles')}>
        {trade.entryAt ? trade.barsHeld : '—'}
      </td>
      <td className="num" data-label={t('Resultado', 'Result')}>
        <span className="pnl" data-tone={pnlTone(trade.rMultiple)}>
          {formatR(trade.rMultiple)}
        </span>
        <div className="muted small">{formatSignedPercentUnits(trade.returnPct)}</div>
      </td>
      <td className="num" data-label="MAE / MFE">
        {formatSignedPercentUnits(trade.maePct === null ? null : -Math.abs(trade.maePct))}
        <div className="muted small">{formatSignedPercentUnits(trade.mfePct)}</div>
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

// Detalle de una corrida (#/backtesting/corrida?id=): metricas de las dos variantes, curva de R, condiciones y trades
export function BacktestRunPage() {
  const idRun = useHashParams().get('id') ?? '';
  const [pending, setPending] = useState(false);
  const query = useApiQuery((signal) => getBacktestRun(idRun, signal), [idRun], {
    pollIntervalMs: pending ? PENDING_POLL_MS : 0,
  });
  const run = query.data;
  const runPending = !!run && isBacktestRunPending(run.tagStatus);
  if (runPending !== pending) setPending(runPending);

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
                {run.tagAsset} · {run.tagCandlestickTimeframe} · {run.action || run.tagAction}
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

          {run.error && (
            <div className="error-banner" role="alert">
              <div>
                <strong>{t('La corrida fallo', 'The run failed')}</strong>
                <p className="run-error">{run.error}</p>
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
              <section className="panel panel--padded">
                <h2>{t('Metricas', 'Metrics')}</h2>
                <p className="muted small">
                  {t(
                    'Las mismas senales simuladas dos veces. Los resultados son netos de comisiones y deslizamiento y solo cuentan las operaciones cerradas (TP, SL y expiradas). 1R es el riesgo de la operacion (entrada - stop loss).',
                    'The same signals simulated twice. Results are net of fees and slippage and only count closed trades (TP, SL and expired). 1R is the risk of the trade (entry - stop loss).',
                  )}
                </p>
                <MetricsTable run={run} />
              </section>

              <section className="panel panel--padded">
                <h2>{t('R acumulado', 'Cumulative R')}</h2>
                <BacktestEquityChart trades={run.trades ?? []} />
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
                <h2>{t('Operaciones', 'Trades')}</h2>
                <TradesSection run={run} />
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
