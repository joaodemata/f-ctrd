import { useEffect, useState } from 'react';
import { listBacktestRuns } from '../api/backtests';
import { useApiQuery } from '../hooks/useApiQuery';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { useHashParams } from '../hooks/useHashRoute';
import {
  BACKTEST_RUN_STATUSES,
  conditionSourceLabel,
  isBacktestRunPending,
  type BacktestMetrics,
  type BacktestRun,
} from '../models/backtest';
import { formatDateTime, formatDuration, formatPercent, formatR, parseApiDate, pnlTone } from '../utils/format';
import { BacktestRunForm } from './BacktestRunForm';
import { ErrorBanner } from './ErrorBanner';
import { FormDialog } from './FormDialog';
import { Pagination } from './Pagination';
import { StatusBadge } from './StatusBadge';
import { t } from '../i18n/language';

const DEFAULT_LIMIT = 10;
// El backtester corre cada minuto en el host: mientras haya corridas pendientes la lista se refresca sola
const PENDING_POLL_MS = 15_000;

// Duracion de la ejecucion; vacio mientras no termina
export function backtestRunDuration(run: BacktestRun): string {
  const start = parseApiDate(run.startedAt);
  const end = parseApiDate(run.finishedAt);
  if (!start || !end) return '';
  const minutes = Math.round((end.getTime() - start.getTime()) / 60_000);
  return minutes <= 0 ? t('menos de 1m', 'under 1m') : formatDuration(minutes);
}

function VariantSummary({ metrics }: { metrics: BacktestMetrics }) {
  return (
    <>
      <span className="pnl" data-tone={pnlTone(metrics.totalR)}>
        {formatR(metrics.totalR)}
      </span>
      <div className="muted small">
        {metrics.tradeCount} {metrics.tradeCount === 1 ? t('operacion', 'trade') : t('operaciones', 'trades')} ·{' '}
        {formatPercent(metrics.hitRate)}
      </div>
    </>
  );
}

// Corridas de backtest, las mas recientes primero. ?idDataset= / ?idTrigger= las acotan; ?nuevo=1 abre el formulario
export function BacktestRunsPage() {
  const params = useHashParams();
  const idDataset = params.get('idDataset') ?? '';
  const idTrigger = params.get('idTrigger') ?? '';
  const openNew = params.get('nuevo') === '1';
  const [tagStatus, setTagStatus] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(DEFAULT_LIMIT);
  const [formOpen, setFormOpen] = useState(openNew);
  const [queued, setQueued] = useState<number | null>(null);
  const debouncedSearch = useDebouncedValue(search.trim());

  // Un enlace a la misma ruta no remonta la pagina
  useEffect(() => setPage(1), [idDataset, idTrigger]);
  useEffect(() => {
    if (openNew) setFormOpen(true);
  }, [openNew]);

  const [hasPending, setHasPending] = useState(false);
  const list = useApiQuery(
    (signal) => listBacktestRuns({ limit, page, search: debouncedSearch, tagStatus, idDataset, idTrigger }, signal),
    [limit, page, debouncedSearch, tagStatus, idDataset, idTrigger],
    { pollIntervalMs: hasPending ? PENDING_POLL_MS : 0 },
  );
  const runs = list.data?.runs;
  useEffect(() => setHasPending(!!runs?.some((run) => isBacktestRunPending(run.tagStatus))), [runs]);

  const closeForm = () => {
    setFormOpen(false);
    // Quita ?nuevo=1 para que recargar no vuelva a abrir el formulario
    if (openNew) window.location.hash = idDataset ? `#/backtesting?idDataset=${idDataset}` : '#/backtesting';
  };

  return (
    <main className="page">
      <div className="page__head">
        <div>
          <h1>Backtesting</h1>
          <p className="muted small">
            {t(
              'Cada corrida simula las senales de un trigger sobre un dataset dos veces: solo el trigger y el trigger esperando sus condiciones. Las corridas en cola las ejecuta el backtester cada minuto.',
              'Each run simulates the signals of a trigger on a dataset twice: the trigger alone and the trigger waiting for its conditions. Queued runs are executed by the backtester every minute.',
            )}
          </p>
        </div>
        <div className="form-actions">
          <button type="button" className="button button--primary" onClick={() => setFormOpen(true)}>
            {t('Nuevo backtest', 'New backtest')}
          </button>
          <button type="button" className="button" onClick={list.refetch} disabled={list.isLoading || list.isRefreshing}>
            {list.isRefreshing ? t('Actualizando…', 'Refreshing…') : t('Actualizar', 'Refresh')}
          </button>
          <a className="button" href="#/backtesting/datasets">
            Datasets
          </a>
        </div>
      </div>

      {queued !== null && (
        <p className="notice success" role="status">
          {queued === 1
            ? t('Corrida en cola. La lista se actualiza sola hasta que termine.', 'Run queued. The list refreshes itself until it finishes.')
            : t(
                `${queued} corridas en cola. La lista se actualiza sola hasta que terminen.`,
                `${queued} runs queued. The list refreshes itself until they finish.`,
              )}
        </p>
      )}

      {(idDataset || idTrigger) && (
        <p className="notice copy-row">
          <span>
            {idDataset ? t('Corridas del dataset', 'Runs of dataset') : t('Corridas del trigger', 'Runs of trigger')}{' '}
            <code>{idDataset || idTrigger}</code>
          </span>
          <a className="button button--small" href="#/backtesting">
            {t('Ver todas', 'See all')}
          </a>
        </p>
      )}

      <div className="filters">
        <label className="field">
          <span>{t('Estado', 'Status')}</span>
          <select
            value={tagStatus}
            onChange={(event) => {
              setTagStatus(event.target.value);
              setPage(1);
            }}
          >
            <option value="">{t('Todos', 'All')}</option>
            {BACKTEST_RUN_STATUSES.map((status) => (
              <option key={status.tag} value={status.tag}>
                {t(status.label)}
              </option>
            ))}
          </select>
        </label>
        <label className="field field--grow">
          <span>{t('Buscar', 'Search')}</span>
          <input
            type="search"
            placeholder={t('Trigger o asset', 'Trigger or asset')}
            value={search}
            maxLength={100}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
          />
        </label>
      </div>

      {list.error && <ErrorBanner error={list.error} onRetry={list.refetch} stale={!!list.data} />}

      <section className="panel" aria-busy={list.isLoading || list.isRefreshing}>
        {list.isLoading ? (
          <p className="empty">{t('Cargando corridas…', 'Loading runs…')}</p>
        ) : (
          list.data &&
          (list.data.runs.length === 0 ? (
            <p className="empty">{t('No hay corridas con estos filtros.', 'No runs match these filters.')}</p>
          ) : (
            <>
              <div className="table-wrap">
                <table className="table table--cards">
                  <thead>
                    <tr>
                      <th scope="col">Trigger</th>
                      <th scope="col">{t('Dataset', 'Dataset')}</th>
                      <th scope="col">{t('Estado', 'Status')}</th>
                      <th scope="col">{t('Encolada', 'Queued')}</th>
                      <th scope="col">{t('Solo trigger', 'Trigger only')}</th>
                      <th scope="col">{t('Con condiciones', 'With conditions')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {list.data.runs.map((run) => {
                      const duration = backtestRunDuration(run);
                      return (
                        <tr key={run.id} className="table__row" data-status={run.tagStatus}>
                          <td className="cell--main">
                            <a href={`#/backtesting/corrida?id=${run.id}`}>
                              <strong>{run.trigger || run.tagTrigger}</strong>
                            </a>
                            <div className="muted small">
                              {run.tagTrigger} · {run.action || run.tagAction}
                            </div>
                          </td>
                          <td data-label={t('Dataset', 'Dataset')}>
                            {run.tagAsset} · {run.tagCandlestickTimeframe}
                            <div className="muted small">
                              {run.settings.feeBps}/{run.settings.slippageBps} {t('pb', 'bps')} ·{' '}
                              {conditionSourceLabel(run.settings.conditionSource)}
                            </div>
                          </td>
                          <td data-label={t('Estado', 'Status')}>
                            <StatusBadge tag={run.tagStatus} label={run.status || run.tagStatus} />
                          </td>
                          <td data-label={t('Encolada', 'Queued')}>
                            {formatDateTime(run.createdDate)}
                            {duration && <div className="muted small">{duration}</div>}
                          </td>
                          {run.results ? (
                            <>
                              <td data-label={t('Solo trigger', 'Trigger only')}>
                                <VariantSummary metrics={run.results.triggerOnly} />
                              </td>
                              <td data-label={t('Con condiciones', 'With conditions')}>
                                <VariantSummary metrics={run.results.withConditions} />
                              </td>
                            </>
                          ) : (
                            <td colSpan={2} data-label={t('Resultado', 'Result')} className="muted">
                              {run.error
                                ? <span className="run-error">{run.error}</span>
                                : isBacktestRunPending(run.tagStatus)
                                  ? t('Esperando al backtester…', 'Waiting for the backtester…')
                                  : '—'}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <Pagination
                page={page}
                limit={limit}
                total={list.data.page}
                onPageChange={setPage}
                onLimitChange={(next) => {
                  setLimit(next);
                  setPage(1);
                }}
              />
            </>
          ))
        )}
      </section>

      <FormDialog open={formOpen} title={t('Nuevo backtest', 'New backtest')} onClose={closeForm}>
        <BacktestRunForm
          initialDatasetId={idDataset}
          onQueued={(count) => {
            setQueued(count);
            closeForm();
            setPage(1);
            setTagStatus('');
            list.refetch();
          }}
        />
      </FormDialog>
    </main>
  );
}
