import { useMemo, useState, type FormEvent } from 'react';
import { createBacktestRuns, listBacktestDatasets, type CreateBacktestRunsBody } from '../api/backtests';
import { listTriggers } from '../api/triggers';
import { useApiMutation } from '../hooks/useApiMutation';
import { useApiQuery } from '../hooks/useApiQuery';
import {
  BACKTEST_ACTION_TAGS,
  BACKTEST_CONDITION_SOURCES,
  BACKTEST_MAX_COST_BPS,
  BACKTEST_MAX_TRIGGERS_PER_REQUEST,
  BACKTEST_SIGNAL_COLUMN_PREFIX,
  BacktestConditionSource,
  type BacktestDataset,
} from '../models/backtest';
import type { Trigger } from '../models/trigger';
import { formatDate } from '../utils/format';
import { ErrorBanner } from './ErrorBanner';
import { FormField } from './FormField';
import { t } from '../i18n/language';

// Cuantos datasets y triggers se piden para elegir (maximo de la paginacion de C-TRD)
const PICKER_LIMIT = 100;
const DEFAULT_FEE_BPS = 10;
const DEFAULT_SLIPPAGE_BPS = 5;

interface FieldErrors {
  idDataset?: string;
  idTriggers?: string;
  feeBps?: string;
  slippageBps?: string;
  conditionSource?: string;
}

// Motivo por el que C-TRD rechazaria simular el trigger con el dataset (backtestTriggerProblems), null si se puede
function triggerProblem(trigger: Trigger, dataset: BacktestDataset): string | null {
  if (!(dataset.signalTags ?? []).includes(trigger.tag.toUpperCase())) {
    return t(
      `el CSV no tiene ${BACKTEST_SIGNAL_COLUMN_PREFIX}${trigger.tag}`,
      `the CSV has no ${BACKTEST_SIGNAL_COLUMN_PREFIX}${trigger.tag}`,
    );
  }
  if (!BACKTEST_ACTION_TAGS.includes(trigger.tagAction)) {
    return t(`la accion ${trigger.action} no es compra ni venta`, `action ${trigger.tagAction} is not buy or sell`);
  }
  if (trigger.maxCandlestickQty < 1) return t('sin ventana de velas', 'no candle window');
  return null;
}

function parseBps(text: string): number | null {
  const value = Number(text);
  return text.trim() !== '' && Number.isFinite(value) && value >= 0 && value <= BACKTEST_MAX_COST_BPS ? value : null;
}

// Equivalente en porcentaje de los puntos basicos escritos (ej: "10 pb = 0.1%"), vacio si no es valido
function bpsHint(text: string): string {
  const value = parseBps(text);
  if (value === null) return '';
  const percent = (value / 100).toLocaleString(undefined, { maximumFractionDigits: 2 });
  return t(`${value} pb = ${percent}%`, `${value} bps = ${percent}%`);
}

interface TriggerChecklistProps {
  dataset: BacktestDataset;
  selected: ReadonlySet<string>;
  onChange: (selected: ReadonlySet<string>) => void;
  disabled: boolean;
}

// Triggers activos del asset y la temporalidad del dataset. C-TRD no filtra /list/triggers por asset: se busca por el
// tag del asset y se filtran asset y temporalidad aqui; los que C-TRD rechazaria quedan deshabilitados con el motivo
function TriggerChecklist({ dataset, selected, onChange, disabled }: TriggerChecklistProps) {
  const triggers = useApiQuery(
    (signal) => listTriggers({ limit: PICKER_LIMIT, search: dataset.tagAsset }, signal),
    [dataset.tagAsset],
  );

  const options = useMemo(
    () =>
      (triggers.data?.triggers ?? [])
        .filter(
          (trigger) =>
            trigger.idAsset === dataset.idAsset && trigger.idCandlestickTimeframe === dataset.idCandlestickTimeframe,
        )
        .map((trigger) => ({ trigger, problem: triggerProblem(trigger, dataset) })),
    [dataset, triggers.data],
  );

  const usable = options.filter((option) => option.problem === null);
  const allSelected = usable.length > 0 && usable.every((option) => selected.has(option.trigger.id));

  const toggle = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onChange(next);
  };

  if (triggers.isLoading) return <p className="muted small">{t('Cargando triggers…', 'Loading triggers…')}</p>;

  return (
    <>
      {options.length === 0 ? (
        <p className="muted small">
          {t('No hay triggers activos de este asset y temporalidad.', 'There are no active triggers for this asset and timeframe.')}
        </p>
      ) : (
        <>
          {usable.length > 1 && (
            <label className="check-field">
              <input
                type="checkbox"
                checked={allSelected}
                onChange={() => onChange(allSelected ? new Set() : new Set(usable.map((option) => option.trigger.id)))}
                disabled={disabled}
              />
              <span>
                {t('Todos los que se pueden simular', 'All that can be simulated')} ({usable.length})
              </span>
            </label>
          )}
          <div className="option-list">
            {options.map(({ trigger, problem }) => (
              <label key={trigger.id} className="option-list__item" title={problem ?? undefined}>
                <input
                  type="checkbox"
                  checked={selected.has(trigger.id)}
                  onChange={() => toggle(trigger.id)}
                  disabled={disabled || problem !== null}
                />
                <span>
                  <strong>{trigger.name}</strong>
                  <span className="muted small">
                    {' '}
                    · {trigger.tag} · {trigger.action} · {trigger.maxCandlestickQty} {t('velas', 'candles')} ·{' '}
                    {(trigger.conditions ?? []).length} {t('condiciones', 'conditions')}
                  </span>
                  {problem && <span className="form-field__error option-list__description">{problem}</span>}
                </span>
              </label>
            ))}
          </div>
        </>
      )}
      {(triggers.data?.page ?? 0) > PICKER_LIMIT && (
        <span className="form-field__hint">
          {t(
            `Solo se revisaron los ${PICKER_LIMIT} triggers mas recientes que mencionan ${dataset.tagAsset}.`,
            `Only the ${PICKER_LIMIT} most recent triggers mentioning ${dataset.tagAsset} were checked.`,
          )}
        </span>
      )}
      {triggers.error && <ErrorBanner error={triggers.error} onRetry={triggers.refetch} stale={!!triggers.data} />}
    </>
  );
}

interface BacktestRunFormProps {
  initialDatasetId: string;
  onQueued: (count: number) => void;
}

// Encola una corrida por trigger sobre el archivo actual de un dataset
export function BacktestRunForm({ initialDatasetId, onQueued }: BacktestRunFormProps) {
  const [idDataset, setIdDataset] = useState(initialDatasetId);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [feeBps, setFeeBps] = useState(String(DEFAULT_FEE_BPS));
  const [slippageBps, setSlippageBps] = useState(String(DEFAULT_SLIPPAGE_BPS));
  const [conditionSource, setConditionSource] = useState<BacktestConditionSource>(BacktestConditionSource.Auto);
  const [clientErrors, setClientErrors] = useState<FieldErrors>({});
  const mutation = useApiMutation((body: CreateBacktestRunsBody, signal: AbortSignal) => createBacktestRuns(body, signal));

  const datasets = useApiQuery((signal) => listBacktestDatasets({ limit: PICKER_LIMIT }, signal), []);
  const dataset = datasets.data?.datasets.find((item) => item.id === idDataset) ?? null;

  const fieldError = (field: keyof FieldErrors) => clientErrors[field] ?? mutation.error?.fieldErrors[field];

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const errors: FieldErrors = {};
    const fee = parseBps(feeBps);
    const slippage = parseBps(slippageBps);
    if (!dataset) errors.idDataset = t('Elige un dataset.', 'Choose a dataset.');
    if (selected.size === 0) errors.idTriggers = t('Elige al menos un trigger.', 'Choose at least one trigger.');
    if (selected.size > BACKTEST_MAX_TRIGGERS_PER_REQUEST) {
      errors.idTriggers = t(
        `Maximo ${BACKTEST_MAX_TRIGGERS_PER_REQUEST} triggers por vez.`,
        `At most ${BACKTEST_MAX_TRIGGERS_PER_REQUEST} triggers at a time.`,
      );
    }
    const range = t(`Entre 0 y ${BACKTEST_MAX_COST_BPS}.`, `Between 0 and ${BACKTEST_MAX_COST_BPS}.`);
    if (fee === null) errors.feeBps = range;
    if (slippage === null) errors.slippageBps = range;
    setClientErrors(errors);
    if (!dataset || fee === null || slippage === null || Object.keys(errors).length > 0) return;

    const result = await mutation.run({
      idDataset: dataset.id,
      idTriggers: [...selected],
      feeBps: fee,
      slippageBps: slippage,
      conditionSource,
    });
    if (result.ok) onQueued(result.data.idRuns.length);
  };

  const datasetOptions = datasets.data?.datasets ?? [];

  return (
    <form className="form" onSubmit={handleSubmit} noValidate>
      <FormField
        label="Dataset"
        required
        error={fieldError('idDataset')}
        hint={
          dataset
            ? t(
                `${dataset.rowCount} velas, ${formatDate(dataset.firstBarAt)} → ${formatDate(dataset.lastBarAt)}. Se usa su archivo actual.`,
                `${dataset.rowCount} candles, ${formatDate(dataset.firstBarAt)} → ${formatDate(dataset.lastBarAt)}. Its current file is used.`,
              )
            : undefined
        }
      >
        <select
          value={idDataset}
          onChange={(event) => {
            setIdDataset(event.target.value);
            setSelected(new Set());
          }}
          disabled={mutation.isPending || datasets.isLoading}
          aria-invalid={!!fieldError('idDataset')}
        >
          <option value="" disabled>
            {datasets.isLoading
              ? t('Cargando…', 'Loading…')
              : datasetOptions.length === 0
                ? t('No hay datasets: sube un CSV primero', 'No datasets: upload a CSV first')
                : t('Elige un dataset', 'Choose a dataset')}
          </option>
          {datasetOptions.map((item) => (
            <option key={item.id} value={item.id}>
              {item.tagAsset} · {item.candlestickTimeframe} · {(item.signalTags ?? []).length}{' '}
              {(item.signalTags ?? []).length === 1 ? t('senal', 'signal') : t('senales', 'signals')}
            </option>
          ))}
        </select>
      </FormField>
      {datasets.error && <ErrorBanner error={datasets.error} onRetry={datasets.refetch} stale={!!datasets.data} />}

      {dataset && (
        <FormField
          label={t('Triggers', 'Triggers')}
          required
          as="fieldset"
          error={fieldError('idTriggers')}
          hint={t(
            `Triggers activos de ${dataset.tagAsset} en ${dataset.candlestickTimeframe}. Maximo ${BACKTEST_MAX_TRIGGERS_PER_REQUEST} por vez; una corrida por trigger.`,
            `Active ${dataset.tagAsset} triggers on ${dataset.candlestickTimeframe}. At most ${BACKTEST_MAX_TRIGGERS_PER_REQUEST} at a time; one run per trigger.`,
          )}
        >
          <TriggerChecklist
            key={dataset.id}
            dataset={dataset}
            selected={selected}
            onChange={setSelected}
            disabled={mutation.isPending}
          />
        </FormField>
      )}

      <div className="form-grid">
        <FormField
          label={t('Comision (pb por lado)', 'Fee (bps per side)')}
          error={fieldError('feeBps')}
          hint={bpsHint(feeBps) || t('Puntos basicos: 10 = 0.1%', 'Basis points: 10 = 0.1%')}
        >
          <input
            type="number"
            min={0}
            max={BACKTEST_MAX_COST_BPS}
            step="any"
            inputMode="decimal"
            value={feeBps}
            onChange={(event) => setFeeBps(event.target.value)}
            disabled={mutation.isPending}
            aria-invalid={!!fieldError('feeBps')}
          />
        </FormField>
        <FormField
          label={t('Deslizamiento (pb)', 'Slippage (bps)')}
          error={fieldError('slippageBps')}
          hint={t(
            `En contra en entrada, stop loss y expiracion${bpsHint(slippageBps) && ` · ${bpsHint(slippageBps)}`}`,
            `Against you on entry, stop loss and expiry${bpsHint(slippageBps) && ` · ${bpsHint(slippageBps)}`}`,
          )}
        >
          <input
            type="number"
            min={0}
            max={BACKTEST_MAX_COST_BPS}
            step="any"
            inputMode="decimal"
            value={slippageBps}
            onChange={(event) => setSlippageBps(event.target.value)}
            disabled={mutation.isPending}
            aria-invalid={!!fieldError('slippageBps')}
          />
        </FormField>
      </div>

      <FormField label={t('Datos de las condiciones', 'Condition data')} as="fieldset" error={fieldError('conditionSource')}>
        <div className="option-list">
          {BACKTEST_CONDITION_SOURCES.map((source) => (
            <label key={source.value} className="option-list__item">
              <input
                type="radio"
                name="conditionSource"
                checked={conditionSource === source.value}
                onChange={() => setConditionSource(source.value)}
                disabled={mutation.isPending}
              />
              <span>
                <strong>{t(source.label)}</strong>
                <span className="muted small option-list__description">{t(source.hint)}</span>
              </span>
            </label>
          ))}
        </div>
      </FormField>

      {mutation.error && <ErrorBanner error={mutation.error} />}

      <div className="form-actions">
        <button type="submit" className="button button--primary" disabled={mutation.isPending || !dataset}>
          {mutation.isPending
            ? t('Encolando…', 'Queuing…')
            : selected.size > 1
              ? t(`Encolar ${selected.size} corridas`, `Queue ${selected.size} runs`)
              : t('Encolar corrida', 'Queue run')}
        </button>
      </div>
    </form>
  );
}
