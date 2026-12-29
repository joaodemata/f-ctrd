import { api } from './client';
import type { ApiResult } from './types';
import type {
  BacktestConditionSource,
  BacktestDataset,
  BacktestGap,
  BacktestRun,
  BacktestRunBarsData,
} from '../models/backtest';
import { mockBacktestBars } from './config';
import { mockBacktestRunBars } from './mocks/backtestBars';

// Rutas de backtesting del super usuario (routers/list_route.go y routers/operation_route.go). Las corridas quedan en
// cola y las ejecuta el binario cmd/backtester (cron del host, cada minuto), nunca el servidor

// La subida tiene 3 min de lectura/escritura en C-TRD (BacktestUploadReadTimeout); el frontend corta un poco antes
const UPLOAD_TIMEOUT_MS = 170_000;

// Query params de GET /list/backtest_datasets (PaginationFormat + ListBacktestDatasetsFormat)
export interface ListBacktestDatasetsParams {
  limit?: number; // 1 a 100
  page?: number;
  search?: string; // literal (tag y nombre del asset)
  idAsset?: string;
}

// Los actualizados mas recientemente primero. `page` es el total de documentos que cumplen el filtro
export interface ListBacktestDatasetsData {
  datasets: BacktestDataset[];
  page: number;
}

export function listBacktestDatasets(
  params: ListBacktestDatasetsParams,
  signal?: AbortSignal,
): Promise<ApiResult<ListBacktestDatasetsData>> {
  return api.get<ListBacktestDatasetsData>('/list/backtest_datasets', { query: { ...params }, signal });
}

// Query params de GET /list/backtest_runs (PaginationFormat + ListBacktestRunsFormat)
export interface ListBacktestRunsParams {
  limit?: number;
  page?: number;
  search?: string; // literal (tag y nombre del trigger, tag del asset)
  tagStatus?: string; // BACKTEST_RUN_STATUS
  idTrigger?: string;
  idDataset?: string;
}

// Las mas recientes primero, sin trades (null). `page` es el total de documentos que cumplen el filtro
export interface ListBacktestRunsData {
  runs: BacktestRun[];
  page: number;
}

export function listBacktestRuns(
  params: ListBacktestRunsParams,
  signal?: AbortSignal,
): Promise<ApiResult<ListBacktestRunsData>> {
  return api.get<ListBacktestRunsData>('/list/backtest_runs', { query: { ...params }, signal });
}

// GET /list/backtest_run: una corrida con todas sus operaciones. No existe: DVLIS016
export function getBacktestRun(idRun: string, signal?: AbortSignal): Promise<ApiResult<BacktestRun>> {
  return api.get<BacktestRun>('/list/backtest_run', { query: { idRun }, signal });
}

// GET /list/backtest_run_bars: las velas que uso la corrida, para el grafico. Recibe la corrida entera porque, con
// VITE_MOCK_BACKTEST_BARS=true, las velas se simulan a partir de sus trades (la ruta todavia no existe en C-TRD)
export function getBacktestRunBars(run: BacktestRun, signal?: AbortSignal): Promise<ApiResult<BacktestRunBarsData>> {
  if (mockBacktestBars) return Promise.resolve(mockBacktestRunBars(run));
  return api.get<BacktestRunBarsData>('/list/backtest_run_bars', { query: { idRun: run.id }, signal });
}

export interface UploadBacktestDatasetInput {
  idAsset: string;
  idCandlestickTimeframe: string; // catalogo TYPE_CANDLE_STICK con duracion conocida (DVOPR071)
  allowSessionGaps: boolean; // acepta huecos entre velas (mercados con sesiones)
  file: File; // .csv, maximo 20 MB
}

export interface UploadBacktestDatasetData {
  idDataset: string;
  fileSha256: string;
  rowCount: number;
  firstBarAt: string;
  lastBarAt: string;
  gaps: BacktestGap[] | null;
  // Corridas que se encolaron solas para los triggers de los agentes que esperan al agente financiero con este asset
  // y temporalidad y sin backtest
  queuedAgentRuns: string[] | null;
}

// POST /operation/backtest/upload_dataset (multipart): crea o reemplaza el dataset del asset y la temporalidad
export function uploadBacktestDataset(
  input: UploadBacktestDatasetInput,
  signal?: AbortSignal,
): Promise<ApiResult<UploadBacktestDatasetData>> {
  const form = new FormData();
  form.append('idAsset', input.idAsset);
  form.append('idCandlestickTimeframe', input.idCandlestickTimeframe);
  form.append('allowSessionGaps', String(input.allowSessionGaps));
  form.append('file', input.file);
  return api.post<UploadBacktestDatasetData>('/operation/backtest/upload_dataset', form, {
    signal,
    timeoutMs: UPLOAD_TIMEOUT_MS,
  });
}

// Body de POST /operation/backtest/create_runs (CreateBacktestRunsFormat). Una corrida por trigger sobre el archivo
// actual del dataset. Los triggers deben ser del asset y la temporalidad del dataset, tener pine_code (sus senales salen
// de ejecutarlo sobre las velas) y accion BUY o SELL; si no, DVOPR074 con un problema por trigger en ApiError.details
export interface CreateBacktestRunsBody {
  idDataset: string;
  idTriggers: string[]; // 1 a 25, sin repetir
  feeBps: number; // 0 a 500
  slippageBps: number; // 0 a 500
  conditionSource: BacktestConditionSource;
}

export interface CreateBacktestRunsData {
  idRuns: string[];
}

export function createBacktestRuns(
  body: CreateBacktestRunsBody,
  signal?: AbortSignal,
): Promise<ApiResult<CreateBacktestRunsData>> {
  return api.post<CreateBacktestRunsData>('/operation/backtest/create_runs', body, { signal });
}
