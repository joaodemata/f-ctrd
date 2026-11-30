import { Fragment, useRef, useState, type FormEvent } from 'react';
import { listBacktestDatasets, uploadBacktestDataset, type UploadBacktestDatasetInput } from '../api/backtests';
import { useApiMutation } from '../hooks/useApiMutation';
import { useApiQuery } from '../hooks/useApiQuery';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import type { Asset } from '../models/asset';
import {
  BACKTEST_DATASET_EXTENSION,
  BACKTEST_DATASET_MAX_BYTES,
  BACKTEST_SIGNAL_COLUMN_PREFIX,
  type BacktestDataset,
} from '../models/backtest';
import { CatalogType, TIMEFRAME_MINUTES, type Catalog } from '../models/catalog';
import { formatBytes, formatDateTime } from '../utils/format';
import { AssetPicker } from './AssetPicker';
import { CatalogSelect } from './CatalogSelect';
import { CopyButton } from './CopyButton';
import { ErrorBanner } from './ErrorBanner';
import { FormDialog } from './FormDialog';
import { FormField } from './FormField';
import { Pagination } from './Pagination';
import { t } from '../i18n/language';

const DEFAULT_LIMIT = 10;
const COLUMN_COUNT = 7;

interface FieldErrors {
  idAsset?: string;
  idCandlestickTimeframe?: string;
  file?: string;
}

// Mismas reglas que BacktestDatasetUploadFormatValidate en C-TRD (extension y tamano)
function validateFile(file: File | null): string | undefined {
  if (!file) return t('Elige el CSV exportado de TradingView.', 'Choose the CSV exported from TradingView.');
  if (!file.name.toLowerCase().endsWith(BACKTEST_DATASET_EXTENSION)) return t('El archivo debe ser .csv.', 'The file must be .csv.');
  if (file.size === 0) return t('El archivo esta vacio.', 'The file is empty.');
  if (file.size > BACKTEST_DATASET_MAX_BYTES) {
    return t(
      `El archivo supera ${formatBytes(BACKTEST_DATASET_MAX_BYTES)}.`,
      `The file exceeds ${formatBytes(BACKTEST_DATASET_MAX_BYTES)}.`,
    );
  }
  return undefined;
}

function SignalTags({ tags }: { tags: string[] }) {
  if (tags.length === 0) {
    return (
      <span className="muted">
        {t(
          `Sin columnas ${BACKTEST_SIGNAL_COLUMN_PREFIX}: ningun trigger se puede simular.`,
          `No ${BACKTEST_SIGNAL_COLUMN_PREFIX} columns: no trigger can be simulated.`,
        )}
      </span>
    );
  }
  return (
    <span className="tag-list">
      {tags.map((tag) => (
        <code key={tag} className="small">
          {tag}
        </code>
      ))}
    </span>
  );
}

interface UploadFormProps {
  onUploaded: (summary: UploadSummary) => void;
}

interface UploadSummary {
  asset: string;
  timeframe: string;
  rowCount: number;
  signalTags: string[];
  gaps: number;
}

function UploadForm({ onUploaded }: UploadFormProps) {
  const [asset, setAsset] = useState<Asset | null>(null);
  const [timeframe, setTimeframe] = useState<Catalog | null>(null);
  const [allowSessionGaps, setAllowSessionGaps] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [clientErrors, setClientErrors] = useState<FieldErrors>({});
  const fileInputRef = useRef<HTMLInputElement>(null);
  const mutation = useApiMutation((input: UploadBacktestDatasetInput, signal: AbortSignal) =>
    uploadBacktestDataset(input, signal),
  );

  const fieldError = (field: keyof FieldErrors) => clientErrors[field] ?? mutation.error?.fieldErrors[field];

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const errors: FieldErrors = {};
    if (!asset) errors.idAsset = t('Elige un asset.', 'Choose an asset.');
    if (!timeframe) errors.idCandlestickTimeframe = t('Elige la temporalidad de las velas.', 'Choose the candle timeframe.');
    const fileError = validateFile(file);
    if (fileError) errors.file = fileError;
    setClientErrors(errors);
    if (!asset || !timeframe || !file || Object.keys(errors).length > 0) return;

    const result = await mutation.run({
      idAsset: asset.id,
      idCandlestickTimeframe: timeframe.id,
      allowSessionGaps,
      file,
    });
    if (result.ok) {
      onUploaded({
        asset: asset.tag,
        timeframe: timeframe.name,
        rowCount: result.data.rowCount,
        signalTags: result.data.signalTags ?? [],
        gaps: result.data.gaps?.length ?? 0,
      });
    }
  };

  return (
    <form className="form" onSubmit={handleSubmit} noValidate>
      <FormField label="Asset" required as="fieldset" error={fieldError('idAsset')}>
        <AssetPicker value={asset} onChange={setAsset} invalid={!!fieldError('idAsset')} disabled={mutation.isPending} />
      </FormField>

      <FormField
        label={t('Temporalidad', 'Timeframe')}
        required
        error={fieldError('idCandlestickTimeframe')}
        hint={t(
          'La de las velas del grafico exportado; un trigger solo se simula sobre su misma temporalidad.',
          'The candles of the exported chart; a trigger is only simulated on its own timeframe.',
        )}
      >
        <CatalogSelect
          type={CatalogType.CandleStick}
          value={timeframe}
          onChange={setTimeframe}
          placeholder={t('Elige una temporalidad', 'Choose a timeframe')}
          disabledReason={(catalog) =>
            catalog.tag in TIMEFRAME_MINUTES ? null : t('sin duracion conocida', 'no known duration')
          }
          disabled={mutation.isPending}
          invalid={!!fieldError('idCandlestickTimeframe')}
        />
      </FormField>

      <label className="check-field">
        <input
          type="checkbox"
          checked={allowSessionGaps}
          onChange={(event) => setAllowSessionGaps(event.target.checked)}
          disabled={mutation.isPending}
        />
        <span>
          {t('Aceptar huecos entre velas', 'Accept gaps between candles')}
          <span className="form-field__hint">
            {t(
              'Para mercados con sesiones (acciones: noches y fines de semana). Sin marcar, un hueco rechaza el archivo.',
              'For markets with sessions (stocks: nights and weekends). Unchecked, a gap rejects the file.',
            )}
          </span>
        </span>
      </label>

      <FormField
        label={t('Archivo CSV', 'CSV file')}
        required
        error={fieldError('file')}
        hint={t(
          `En TradingView: poner los indicadores de los triggers en un grafico, cargar la historia y usar Export chart data con hora UNIX timestamp. Maximo ${formatBytes(BACKTEST_DATASET_MAX_BYTES)}.`,
          `In TradingView: add the triggers' indicators to one chart, load the history and use Export chart data with UNIX timestamp time. Maximum ${formatBytes(BACKTEST_DATASET_MAX_BYTES)}.`,
        )}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept={`${BACKTEST_DATASET_EXTENSION},text/csv`}
          onChange={(event) => setFile(event.target.files?.[0] ?? null)}
          disabled={mutation.isPending}
          aria-invalid={!!fieldError('file')}
        />
      </FormField>

      <p className="muted small">
        {t(
          'Hay un dataset por asset y temporalidad: subir otro reemplaza su archivo, pero las corridas anteriores conservan el suyo.',
          'There is one dataset per asset and timeframe: uploading another replaces its file, but earlier runs keep theirs.',
        )}
      </p>

      {mutation.error && <ErrorBanner error={mutation.error} />}

      <div className="form-actions">
        <button type="submit" className="button button--primary" disabled={mutation.isPending}>
          {mutation.isPending ? t('Subiendo y validando…', 'Uploading and validating…') : t('Subir CSV', 'Upload CSV')}
        </button>
      </div>
    </form>
  );
}

function DatasetDetail({ dataset }: { dataset: BacktestDataset }) {
  const gaps = dataset.gaps ?? [];
  return (
    <div className="detail">
      <div className="detail__grid">
        <div>
          <h4>{t('Archivo', 'File')}</h4>
          <dl className="kv">
            <dt>{t('Nombre', 'Name')}</dt>
            <dd>{dataset.originalName || '—'}</dd>
            <dt>{t('Tamano', 'Size')}</dt>
            <dd>{formatBytes(dataset.sizeBytes)}</dd>
            <dt>SHA-256</dt>
            <dd className="copy-row">
              <code className="small" title={dataset.fileSha256}>
                {dataset.fileSha256.slice(0, 12)}…
              </code>
              <CopyButton text={dataset.fileSha256} />
            </dd>
            <dt>{t('Subido', 'Uploaded')}</dt>
            <dd>{formatDateTime(dataset.lastUpdatedAt)}</dd>
          </dl>
        </div>
        <div>
          <h4>{t('Senales de triggers', 'Trigger signals')}</h4>
          <SignalTags tags={dataset.signalTags ?? []} />
        </div>
        <div>
          <h4>{t('Huecos entre velas', 'Gaps between candles')}</h4>
          {gaps.length === 0 ? (
            <p className="muted">
              {dataset.allowSessionGaps
                ? t('Se aceptaban huecos, pero no hubo ninguno.', 'Gaps were allowed, but there were none.')
                : t('Sin huecos.', 'No gaps.')}
            </p>
          ) : (
            <details>
              <summary>
                {gaps.length} {gaps.length === 1 ? t('hueco', 'gap') : t('huecos', 'gaps')}
              </summary>
              <ul className="small gap-list">
                {gaps.map((gap) => (
                  <li key={gap.from}>
                    {formatDateTime(gap.from)} → {formatDateTime(gap.to)} ·{' '}
                    {t(`${gap.missingBars} velas`, `${gap.missingBars} candles`)}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      </div>
      <div className="form-actions">
        <a className="button button--primary button--small" href={`#/backtesting?idDataset=${dataset.id}&nuevo=1`}>
          {t('Simular triggers', 'Simulate triggers')}
        </a>
        <a className="button button--small" href={`#/backtesting?idDataset=${dataset.id}`}>
          {t('Ver corridas', 'See runs')}
        </a>
      </div>
      <p className="tracking copy-row">
        ID {dataset.id}
        <CopyButton text={dataset.id} />
      </p>
    </div>
  );
}

// Datasets de backtest: CSV "Export chart data" de TradingView, uno por asset y temporalidad
export function BacktestDatasetsPage() {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(DEFAULT_LIMIT);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploaded, setUploaded] = useState<UploadSummary | null>(null);
  const debouncedSearch = useDebouncedValue(search.trim());

  const list = useApiQuery(
    (signal) => listBacktestDatasets({ limit, page, search: debouncedSearch }, signal),
    [limit, page, debouncedSearch],
  );

  return (
    <main className="page">
      <div className="page__head">
        <div>
          <h1>{t('Datasets de backtest', 'Backtest datasets')}</h1>
          <p className="muted small">
            {t(
              `Velas exportadas de TradingView con las columnas ${BACKTEST_SIGNAL_COLUMN_PREFIX}, CTRD_SL_ y CTRD_TP_ de cada trigger. Los triggers se simulan sobre el dataset de su asset y temporalidad.`,
              `Candles exported from TradingView with the ${BACKTEST_SIGNAL_COLUMN_PREFIX}, CTRD_SL_ and CTRD_TP_ columns of each trigger. Triggers are simulated on the dataset of their asset and timeframe.`,
            )}
          </p>
        </div>
        <div className="form-actions">
          <button type="button" className="button button--primary" onClick={() => setUploadOpen(true)}>
            {t('Subir CSV', 'Upload CSV')}
          </button>
          <a className="button" href="#/backtesting">
            {t('Ver corridas', 'See runs')}
          </a>
        </div>
      </div>

      {uploaded && (
        <section className="panel panel--padded success" role="status">
          <h2>
            {t('Dataset guardado', 'Dataset saved')}: {uploaded.asset} · {uploaded.timeframe}
          </h2>
          <dl className="kv kv--wide">
            <dt>{t('Velas', 'Candles')}</dt>
            <dd>{uploaded.rowCount}</dd>
            <dt>{t('Huecos', 'Gaps')}</dt>
            <dd>{uploaded.gaps}</dd>
            <dt>{t('Senales', 'Signals')}</dt>
            <dd>
              <SignalTags tags={uploaded.signalTags} />
            </dd>
          </dl>
        </section>
      )}

      <div className="filters">
        <label className="field field--grow">
          <span>{t('Buscar', 'Search')}</span>
          <input
            type="search"
            placeholder={t('Asset o tag de trigger', 'Asset or trigger tag')}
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
          <p className="empty">{t('Cargando datasets…', 'Loading datasets…')}</p>
        ) : (
          list.data &&
          (list.data.datasets.length === 0 ? (
            <p className="empty">
              {debouncedSearch
                ? t('No hay datasets con esta busqueda.', 'No datasets match this search.')
                : t('Todavia no hay datasets: sube el primer CSV.', 'There are no datasets yet: upload the first CSV.')}
            </p>
          ) : (
            <>
              <div className="table-wrap">
                <table className="table table--cards">
                  <thead>
                    <tr>
                      <th scope="col" aria-label={t('Expandir', 'Expand')} />
                      <th scope="col">Asset</th>
                      <th scope="col">{t('Temporalidad', 'Timeframe')}</th>
                      <th scope="col">{t('Periodo', 'Period')}</th>
                      <th scope="col" className="num">
                        {t('Velas', 'Candles')}
                      </th>
                      <th scope="col">{t('Triggers', 'Triggers')}</th>
                      <th scope="col">{t('Actualizado', 'Updated')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {list.data.datasets.map((dataset) => {
                      const expanded = expandedId === dataset.id;
                      const tags = dataset.signalTags ?? [];
                      return (
                        <Fragment key={dataset.id}>
                          <tr className="table__row" data-expanded={expanded}>
                            <td className="cell--toggle">
                              <button
                                type="button"
                                className="icon-button"
                                aria-expanded={expanded}
                                aria-label={expanded ? t('Ocultar detalle', 'Hide details') : t('Ver detalle', 'Show details')}
                                onClick={() => setExpandedId(expanded ? null : dataset.id)}
                              >
                                {expanded ? '▾' : '▸'}
                              </button>
                            </td>
                            <td className="cell--main">
                              <strong>{dataset.tagAsset}</strong>
                              <div className="muted small">{dataset.asset}</div>
                            </td>
                            <td data-label={t('Temporalidad', 'Timeframe')}>{dataset.candlestickTimeframe}</td>
                            <td data-label={t('Periodo', 'Period')}>
                              {formatDateTime(dataset.firstBarAt)}
                              <div className="muted small">→ {formatDateTime(dataset.lastBarAt)}</div>
                            </td>
                            <td data-label={t('Velas', 'Candles')} className="num">
                              {dataset.rowCount}
                            </td>
                            <td data-label={t('Triggers', 'Triggers')}>
                              {tags.length === 0 ? (
                                <span className="muted">—</span>
                              ) : (
                                <span title={tags.join(', ')}>
                                  {tags.length} {tags.length === 1 ? t('senal', 'signal') : t('senales', 'signals')}
                                </span>
                              )}
                            </td>
                            <td data-label={t('Actualizado', 'Updated')}>{formatDateTime(dataset.lastUpdatedAt)}</td>
                          </tr>
                          {expanded && (
                            <tr className="table__detail">
                              <td colSpan={COLUMN_COUNT}>
                                <DatasetDetail dataset={dataset} />
                              </td>
                            </tr>
                          )}
                        </Fragment>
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

      <FormDialog open={uploadOpen} title={t('Subir CSV de TradingView', 'Upload TradingView CSV')} onClose={() => setUploadOpen(false)}>
        <UploadForm
          onUploaded={(summary) => {
            setUploaded(summary);
            setUploadOpen(false);
            setPage(1);
            list.refetch();
          }}
        />
      </FormDialog>
    </main>
  );
}
