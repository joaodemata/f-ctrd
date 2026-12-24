import { t, type Localized } from '../i18n/language';
import type { ObjectId } from './opportunity';
import type { StatusOption } from './agent';
import type { RecordOwner } from './user';

// Espejo de models/backtest_datasets_model.go y models/backtest_runs_model.go en C-TRD

// Hueco entre dos velas seguidas del CSV (ej: fin de semana de una accion). Solo con allowSessionGaps
export interface BacktestGap {
  from: string; // apertura de la ultima vela antes del hueco
  to: string; // apertura de la primera vela despues del hueco
  missingBars: number;
}

// CSV "Export chart data" de TradingView de un asset y una temporalidad: solo aporta las velas, las senales de cada
// trigger salen de ejecutar su pine_code sobre ellas. Hay uno por asset y temporalidad: subir otro reemplaza el
// archivo, pero el anterior queda guardado por su SHA-256 para las corridas viejas
export interface BacktestDataset extends RecordOwner {
  id: ObjectId;
  idAsset: ObjectId;
  tagAsset: string;
  asset: string;
  idCandlestickTimeframe: ObjectId; // catalogo TYPE_CANDLE_STICK
  tagCandlestickTimeframe: string;
  candlestickTimeframe: string;
  fileSha256: string;
  originalName: string;
  sizeBytes: number;
  rowCount: number;
  firstBarAt: string;
  lastBarAt: string;
  allowSessionGaps: boolean;
  gaps: BacktestGap[] | null;
  lastUpdatedAt: string;
  createdDate: string;
}

export interface BacktestSettings {
  feeBps: number; // comision por lado (10 = 0.1%)
  slippageBps: number; // deslizamiento en contra en las ordenes a mercado
  conditionSource: BacktestConditionSource;
}

// Condicion del trigger al ejecutar la corrida y de donde salieron sus estados (porcentajes de 0 a 100)
export interface BacktestRunCondition {
  idCondition: ObjectId;
  tagCondition: string;
  nameCondition: string;
  callbackFunction: string;
  parametersCallback: Record<string, unknown> | null;
  checks: number;
  coveragePctEvaluations: number;
  coveragePctCurrentData: number;
  coveragePctUnknown: number; // sin datos: cuentan como no cumplidas
  currentDataError: string | null;
}

export interface BacktestConditionState {
  idCondition: ObjectId;
  accepted: boolean; // false tambien si el estado es desconocido
  source: BacktestStateSource;
  value: number | null;
  asOf: string | null;
}

// Oportunidad simulada de una variante. Entrada y salida son null si no hubo operacion
export interface BacktestTrade {
  variant: BacktestVariant;
  signalAt: string;
  stopLoss: number;
  takeProfit: number;
  activatedAt: string | null; // solo WITH_CONDITIONS
  entryAt: string | null;
  entryPrice: number | null;
  exitAt: string | null;
  exitPrice: number | null;
  exitReason: BacktestExitReason;
  barsHeld: number;
  // Netos de comisiones y deslizamiento; los porcentajes vienen en % (1.5 = 1.5%)
  returnPct: number | null;
  rMultiple: number | null;
  maePct: number | null;
  mfePct: number | null;
  conditions: BacktestConditionState[] | null;
}

// Metricas de una variante. Las de resultado solo usan las operaciones cerradas (TP, SL y EXPIRED) y son null si no
// hay ninguna. hitRate es fraccion (0 a 1); los *Pct vienen en %
export interface BacktestMetrics {
  signals: number;
  skippedSignals: number;
  tradeCount: number;
  wins: number;
  losses: number;
  takeProfits: number;
  stopLosses: number;
  expired: number;
  canceled: number;
  notActivated: number;
  invalidEntries: number;
  endOfData: number;
  hitRate: number | null;
  expectancyPct: number | null;
  averageR: number | null;
  averageWinR: number | null;
  averageLossR: number | null;
  totalR: number | null;
  maxDrawdownR: number | null;
  maxAdverseMovePct: number | null;
  maxFavourableMovePct: number | null;
}

export interface BacktestResults {
  triggerOnly: BacktestMetrics;
  withConditions: BacktestMetrics;
}

// Corrida de un trigger sobre un dataset. La API la deja en cola; el binario cmd/backtester la ejecuta. /list/backtest_runs
// no trae trades (null); /list/backtest_run si
export interface BacktestRun extends RecordOwner {
  id: ObjectId;
  idDataset: ObjectId;
  datasetSha256: string;
  datasetFirstBarAt: string;
  datasetLastBarAt: string;
  idTrigger: ObjectId;
  tagTrigger: string;
  trigger: string;
  pineCodeSha256: string | null;
  idAsset: ObjectId;
  tagAsset: string;
  asset: string;
  idAction: ObjectId;
  tagAction: string;
  action: string;
  tagCandlestickTimeframe: string;
  maxCandlestickQty: number;
  settings: BacktestSettings;
  // Catalogo BACKTEST_RUN_STATUS
  idStatus: ObjectId;
  tagStatus: string;
  status: string;
  conditions: BacktestRunCondition[] | null;
  results: BacktestResults | null; // null hasta que termine
  trades: BacktestTrade[] | null;
  error: string | null;
  errorTrackingCode: string | null;
  startedAt: string | null; // null mientras esta en cola
  finishedAt: string | null;
  lastUpdatedAt: string;
  createdDate: string;
}

// Vela de GET /list/backtest_run_bars: las mismas que uso la corrida, en orden ascendente. time es la apertura en
// segundos UNIX UTC (no ISO, a diferencia del resto de las fechas)
export interface BacktestBar {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number; // 0 si el CSV no trae volumen
}

export interface BacktestRunBarsData {
  bars: BacktestBar[] | null;
}

// Limites de C-TRD (common/constants.go y CreateBacktestRunsFormat)
export const BACKTEST_DATASET_MAX_BYTES = 20 << 20;
export const BACKTEST_DATASET_EXTENSION = '.csv';
export const BACKTEST_MAX_TRIGGERS_PER_REQUEST = 25;
export const BACKTEST_MAX_COST_BPS = 500;
// Acciones que se pueden simular: las que tienen sentido de compra o venta en C-TRD (cmm.ActionIsLong)
export const BACKTEST_ACTION_TAGS: readonly string[] = [
  'BUY',
  'CALL',
  'ACCUMULATION',
  'TO-THE-MOON',
  'DCA',
  'SELL',
  'SHORT',
  'PUT',
  'TO-THE-HELL',
];

// BACKTEST_RUN_STATUS (common/constants.go)
export const BacktestRunStatusTag = {
  Queued: 'BACKTEST-QUEUED',
  Running: 'BACKTEST-RUNNING',
  Success: 'BACKTEST-SUCCESS',
  Failed: 'BACKTEST-FAILED',
} as const;

export const BACKTEST_RUN_STATUSES: readonly StatusOption[] = [
  { tag: BacktestRunStatusTag.Queued, label: { es: 'En cola', en: 'Queued' } },
  { tag: BacktestRunStatusTag.Running, label: { es: 'En ejecucion', en: 'Running' } },
  { tag: BacktestRunStatusTag.Success, label: { es: 'Exitosa', en: 'Successful' } },
  { tag: BacktestRunStatusTag.Failed, label: { es: 'Fallida', en: 'Failed' } },
];

// En cola o en ejecucion: la pantalla se refresca sola hasta que termine
export function isBacktestRunPending(tagStatus: string): boolean {
  return tagStatus === BacktestRunStatusTag.Queued || tagStatus === BacktestRunStatusTag.Running;
}

// Origen de los datos de las condiciones (BacktestConditionSource* en common/constants.go)
export const BacktestConditionSource = {
  Auto: 'AUTO',
  EvaluationsOnly: 'EVALUATIONS_ONLY',
  CurrentDataOnly: 'CURRENT_DATA_ONLY',
} as const;

export type BacktestConditionSource = (typeof BacktestConditionSource)[keyof typeof BacktestConditionSource];

export const BACKTEST_CONDITION_SOURCES: readonly { value: BacktestConditionSource; label: Localized; hint: Localized }[] = [
  {
    value: BacktestConditionSource.Auto,
    label: { es: 'Automatico', en: 'Automatic' },
    hint: {
      es: 'Evaluaciones guardadas por el cronjob y, donde no hay, la historia actual del proveedor.',
      en: 'Evaluations stored by the cronjob and, where there are none, the current provider history.',
    },
  },
  {
    value: BacktestConditionSource.EvaluationsOnly,
    label: { es: 'Solo evaluaciones', en: 'Evaluations only' },
    hint: {
      es: 'Solo lo que el sistema supo en ese momento; sin evaluacion la condicion cuenta como no cumplida.',
      en: 'Only what the system knew at the time; without an evaluation the condition counts as not met.',
    },
  },
  {
    value: BacktestConditionSource.CurrentDataOnly,
    label: { es: 'Solo datos actuales', en: 'Current data only' },
    hint: {
      es: 'La historia actual del proveedor filtrada a cada fecha; puede tener revisiones posteriores.',
      en: 'The current provider history filtered to each date; it may include later revisions.',
    },
  },
];

export function conditionSourceLabel(value: string): string {
  const source = BACKTEST_CONDITION_SOURCES.find((item) => item.value === value);
  return source ? t(source.label) : value;
}

// De donde salio el estado de una condicion en un instante (BacktestStateSource*)
export type BacktestStateSource = 'EVALUATION' | 'CURRENT_DATA' | 'UNKNOWN';

export const BACKTEST_STATE_SOURCE_LABELS: Readonly<Record<string, Localized>> = {
  EVALUATION: { es: 'Evaluacion', en: 'Evaluation' },
  CURRENT_DATA: { es: 'Dato actual', en: 'Current data' },
  UNKNOWN: { es: 'Sin datos', en: 'No data' },
};

// Variantes simuladas con las mismas senales (BacktestVariant*)
export const BacktestVariant = {
  TriggerOnly: 'TRIGGER_ONLY',
  WithConditions: 'WITH_CONDITIONS',
} as const;

export type BacktestVariant = (typeof BacktestVariant)[keyof typeof BacktestVariant];

export const BACKTEST_VARIANT_LABELS: Readonly<Record<BacktestVariant, Localized>> = {
  TRIGGER_ONLY: { es: 'Solo trigger', en: 'Trigger only' },
  WITH_CONDITIONS: { es: 'Con condiciones', en: 'With conditions' },
};

// Como termino cada oportunidad simulada (BacktestExit*)
export type BacktestExitReason = 'TP' | 'SL' | 'EXPIRED' | 'CANCELED' | 'NOT_ACTIVATED' | 'INVALID_ENTRY' | 'END_OF_DATA';

export const BACKTEST_EXIT_REASONS: Readonly<Record<string, { label: Localized; hint: Localized }>> = {
  TP: { label: { es: 'Take profit', en: 'Take profit' }, hint: { es: 'Toco el take profit', en: 'Hit the take profit' } },
  SL: { label: { es: 'Stop loss', en: 'Stop loss' }, hint: { es: 'Toco el stop loss', en: 'Hit the stop loss' } },
  EXPIRED: {
    label: { es: 'Expirada', en: 'Expired' },
    hint: {
      es: 'Llego al final de las velas de la ventana con la operacion abierta: se cierra al cierre de la ultima vela',
      en: 'Reached the end of the window with the trade open: closed at the close of the last candle',
    },
  },
  CANCELED: {
    label: { es: 'Cancelada', en: 'Canceled' },
    hint: {
      es: 'Cancelada por el trigger: toco el stop loss o el take profit, o llego una alerta con idCancel, mientras esperaba las condiciones (sin operacion); o llego una alerta con idCancel con la operacion abierta (se cierra al cierre de esa vela)',
      en: 'Canceled by the trigger: hit the stop loss or take profit, or an alert with idCancel arrived, while waiting for the conditions (no trade); or an alert with idCancel arrived with the trade open (closed at that candle\'s close)',
    },
  },
  NOT_ACTIVATED: {
    label: { es: 'No activada', en: 'Not activated' },
    hint: {
      es: 'Las condiciones no se cumplieron dentro de la ventana: sin operacion',
      en: 'The conditions were not met within the window: no trade',
    },
  },
  INVALID_ENTRY: {
    label: { es: 'Entrada invalida', en: 'Invalid entry' },
    hint: {
      es: 'El precio de entrada ya estaba del otro lado del stop loss o del take profit (gap): sin operacion',
      en: 'The entry price was already past the stop loss or take profit (gap): no trade',
    },
  },
  END_OF_DATA: {
    label: { es: 'Fin de datos', en: 'End of data' },
    hint: {
      es: 'El CSV termino antes de cerrar la oportunidad: no entra en las metricas',
      en: 'The CSV ended before the opportunity closed: not counted in the metrics',
    },
  },
};

// Las que cuentan en las metricas de resultado
export const BACKTEST_CLOSED_EXITS: readonly string[] = ['TP', 'SL', 'EXPIRED'];

