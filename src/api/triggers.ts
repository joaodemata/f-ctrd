import { api } from './client';
import type { ApiResult, VisibilityBody } from './types';
import type { Trigger } from '../models/trigger';

// Query params de GET /list/triggers (common/format_validations.go -> PaginationFormat +
// format_validates/list_format_validate.go -> ListTriggersFormat)
export interface ListTriggersParams {
  limit?: number; // 1 a 100
  page?: number;
  search?: string; // literal, C-TRD lo escapa
  startDate?: string; // YYYY-MM-DD, filtra created_date
  endDate?: string; // YYYY-MM-DD
  // Sin showReferences solo se listan los activos, o los pendientes de aprobacion / no aprobados si se piden con
  // tagStatus; con showReferences tambien los inactivos y los reemplazados. Inactivo sin showReferences es DVLIS003
  tagStatus?: string;
  showReferences?: boolean;
  // Solo las versiones de un trigger: la raiz y las que la tienen como idReferenceRoot. Con showReferences
  // incluye las inactivas
  idReferenceRoot?: string;
}

// Los mas recientes primero. `page` es el total de documentos que cumplen el filtro
export interface ListTriggersData {
  triggers: Trigger[];
  page: number;
}

// Sesion opcional (client.ts manda el token si hay sesion; uno invalido es 401, no anonimo). Solo cambia pineCode,
// que llega al dueño del trigger o al super usuario
export function listTriggers(params: ListTriggersParams, signal?: AbortSignal): Promise<ApiResult<ListTriggersData>> {
  return api.get<ListTriggersData>('/list/triggers', { query: { ...params }, signal });
}

// Datos del trigger comunes a crear y actualizar (format_validates/operation_format_validate.go -> CreateTriggerFormat)
export interface TriggerFields {
  tag: string; // unico entre los triggers
  name: string;
  description: string;
  idAsset: string;
  idAction: string; // catalogo TYPE_ACTION
  conditions?: string[]; // ids sin repetir, en el orden en que se evaluan
  idCandlestickTimeframe: string; // catalogo TYPE_CANDLE_STICK
  maxCandlestickQty: number; // mayor a 0
  // Codigo que dispara el trigger en el sistema externo (ej: Pine de TradingView), maximo 64 KB. C-TRD reemplaza
  // {{ID_WEBHOOK}} por el id del webhook. Al actualizar, si no se envia se conserva el del trigger anterior
  code?: string;
}

// Body de POST /operation/create/trigger: el trigger queda a nombre del usuario de la sesion (solo super usuario)
// con la visibilidad enviada
export type CreateTriggerBody = TriggerFields & VisibilityBody;

// idWebhook es el id que va en la alerta de TradingView; se mantiene entre las versiones del trigger.
// idBacktestRun solo llega con el trigger de un agente cuando ya existe el dataset de su asset y temporalidad
export interface CreateTriggerData {
  idTrigger: string;
  idWebhook: string;
  idBacktestRun: string | null;
}

export function createTrigger(body: CreateTriggerBody, signal?: AbortSignal): Promise<ApiResult<CreateTriggerData>> {
  return api.post<CreateTriggerData>('/operation/create/trigger', body, { signal });
}

// Body de PUT /operation/update/trigger (UpdateTriggerFormat): el trigger a reemplazar y todos los datos de la
// version nueva, con las mismas reglas que al crear. El tag puede ser el mismo del trigger anterior. El usuario y la
// visibilidad no se envian: la version nueva conserva los del trigger anterior
export interface UpdateTriggerBody extends TriggerFields {
  idTrigger: string;
}

// C-TRD no edita el documento: borra el anterior (queda Inactivo) y crea uno nuevo con otro id que lo referencia.
// El idWebhook se conserva (y el codigo si no se envia otro), asi que la alerta de TradingView no cambia. La version
// nueva queda Activa aunque la anterior estuviera pendiente de aprobacion: editar es aprobar
export interface UpdateTriggerData {
  idTrigger: string;
  idPreviousTrigger: string;
  idReferenceRoot: string;
  idWebhook: string;
}

export function updateTrigger(body: UpdateTriggerBody, signal?: AbortSignal): Promise<ApiResult<UpdateTriggerData>> {
  return api.put<UpdateTriggerData>('/operation/update/trigger', body, { signal });
}

// PUT /operation/delete/trigger (super usuario): solo la version vigente, activa o inactiva (DVOPR083). Queda Eliminado
// (STATUS-DEAD, sin borrado logico) y se cancelan las oportunidades en curso de todas sus versiones; las activas siguen
// su ciclo de vida
export interface DeleteTriggerData {
  idTrigger: string;
  canceledOpportunities: number;
}

export function deleteTrigger(idTrigger: string, signal?: AbortSignal): Promise<ApiResult<DeleteTriggerData>> {
  return api.put<DeleteTriggerData>('/operation/delete/trigger', { idTrigger }, { signal });
}

// PUT /operation/revive/trigger: solo un trigger eliminado (DVOPR086) cuyas condiciones existan, esten aprobadas y vivas
// (DVOPR087 / DVOPR088). Vuelve a Activo y el hook lo dispara de nuevo
export interface ReviveTriggerData {
  idTrigger: string;
}

export function reviveTrigger(idTrigger: string, signal?: AbortSignal): Promise<ApiResult<ReviveTriggerData>> {
  return api.put<ReviveTriggerData>('/operation/revive/trigger', { idTrigger }, { signal });
}
