import { api } from './client';
import type { ApiResult, VisibilityBody } from './types';
import type { Condition } from '../models/condition';

// Query params de GET /list/conditions (PaginationFormat + format_validates/list_format_validate.go ->
// ListConditionsFormat). La sesion es opcional: sin sesion o sin privilegio solo lista activas e inactivas (pedir otro
// status es 403 DVLIS008); el super usuario y el agente ven todas. Sin status lista todas las que puede ver
export interface ListConditionsParams {
  limit?: number; // 1 a 100
  page?: number;
  search?: string; // literal, C-TRD lo escapa
  // GENERIC_STATUS por tag; solo el super usuario (403 DVLIS006). No se envia junto con idStatus
  tagStatus?: string;
  idStatus?: string;
}

// `page` es el total de documentos que cumplen el filtro. Las mas recientes primero
export interface ListConditionsData {
  conditions: Condition[];
  page: number;
}

export function listConditions(
  params: ListConditionsParams,
  signal?: AbortSignal,
): Promise<ApiResult<ListConditionsData>> {
  return api.get<ListConditionsData>('/list/conditions', { query: { ...params }, signal });
}

// Body de POST /operation/create/condition (format_validates/operation_format_validate.go -> CreateConditionFormat).
// El tag es unico entre las condiciones no borradas (DVOPR020). La condicion queda a nombre del usuario de la sesion
// (solo super usuario) con la visibilidad enviada
interface ConditionBodyBase extends VisibilityBody {
  tag: string;
  name: string;
  description: string;
  idTypeCondition: string; // catalogo TYPE_CONDITION
  intervalSeconds: number; // minimo 60
}

// Condicion que evalua el cronjob sobre una API cada intervalSeconds. Los valores de los parametros van como texto;
// C-TRD los valida contra el dataType de la API (parameters) o del callback (parametersCallback)
export interface CronConditionBody extends ConditionBodyBase {
  isWebhookOnly?: false;
  idApi: string;
  parameters: Record<string, string>;
  callbackFunction: string;
  parametersCallback: Record<string, string>;
}

// Condicion de webhook: su status solo cambia por POST /hook/condition. intervalSeconds es cuanto dura el status activo
// sin que el hook lo vuelva a confirmar (heartbeat); despues el cronjob la pasa a inactiva. Sin API ni callback
export interface WebhookConditionBody extends ConditionBodyBase {
  isWebhookOnly: true;
}

export type CreateConditionBody = CronConditionBody | WebhookConditionBody;

// idWebhook solo llega al crear una condicion de webhook: es lo que envia el sistema externo al hook
export interface CreateConditionData {
  idCondition: string;
  idWebhook?: string;
}

export function createCondition(body: CreateConditionBody, signal?: AbortSignal): Promise<ApiResult<CreateConditionData>> {
  return api.post<CreateConditionData>('/operation/create/condition', body, { signal });
}

// PUT /operation/delete/condition (super usuario): solo activas o inactivas (DVOPR077). Queda Eliminada (STATUS-DEAD,
// sin borrado logico), elimina los triggers que la usan y cancela las oportunidades en curso de ambos
export interface DeleteConditionData {
  idCondition: string;
  deadTriggers: number;
  canceledOpportunities: number;
}

export function deleteCondition(idCondition: string, signal?: AbortSignal): Promise<ApiResult<DeleteConditionData>> {
  return api.put<DeleteConditionData>('/operation/delete/condition', { idCondition }, { signal });
}

// PUT /operation/revive/condition: solo una condicion eliminada (DVOPR080). Vuelve a Inactiva; sus triggers se reviven
// aparte
export interface ReviveConditionData {
  idCondition: string;
}

export function reviveCondition(idCondition: string, signal?: AbortSignal): Promise<ApiResult<ReviveConditionData>> {
  return api.put<ReviveConditionData>('/operation/revive/condition', { idCondition }, { signal });
}
