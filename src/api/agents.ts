import { api } from './client';
import type { ApiResult } from './types';
import type {
  AgentCompanyRun,
  AgentInstruction,
  AgentProposal,
  AgentRequestFlowTag,
  AgentRun,
  AgentRunRequest,
  AgentThesis,
  ReviewDecision,
} from '../models/agent';

// Rutas de los agentes para el super usuario (routers/list_route.go y routers/operation_route.go). Las de la
// corrida (/operation/agent/*: start_run, finish_run, claim_run_request, finish_run_request, judge_trigger) son del
// usuario agente y el frontend no las usa

// Query params de GET /list/agent_theses (PaginationFormat + ListAgentThesesFormat)
export interface ListAgentThesesParams {
  limit?: number; // 1 a 100
  page?: number;
  search?: string; // literal, C-TRD lo escapa (tesis, tag y nombre del asset)
  tagStatus?: string; // AGENT_THESIS_STATUS, vacio lista todas
  tagTypePrivilege?: string; // origen: SUPER_USER o AGENT (USER_PRIVILEGE), vacio lista todas
}

// Las mas antiguas primero (orden FIFO de la cola). `page` es el total de documentos que cumplen el filtro
export interface ListAgentThesesData {
  theses: AgentThesis[];
  page: number;
}

export function listAgentTheses(
  params: ListAgentThesesParams,
  signal?: AbortSignal,
): Promise<ApiResult<ListAgentThesesData>> {
  return api.get<ListAgentThesesData>('/list/agent_theses', { query: { ...params }, signal });
}

// Query params de GET /list/agent_runs (PaginationFormat + ListAgentRunsFormat)
export interface ListAgentRunsParams {
  limit?: number;
  page?: number;
  search?: string; // literal (tesis, tag y nombre del asset)
  tagStatus?: string; // AGENT_RUN_STATUS
  idThesis?: string; // solo las corridas de una tesis
}

// Las mas recientes primero. `page` es el total de documentos que cumplen el filtro
export interface ListAgentRunsData {
  runs: AgentRun[];
  page: number;
}

export function listAgentRuns(params: ListAgentRunsParams, signal?: AbortSignal): Promise<ApiResult<ListAgentRunsData>> {
  return api.get<ListAgentRunsData>('/list/agent_runs', { query: { ...params }, signal });
}

// Query params de GET /list/agent_company_runs (PaginationFormat + ListAgentCompanyRunsFormat). C-TRD acepta startDate y
// endDate pero los ignora
export interface ListAgentCompanyRunsParams {
  limit?: number; // 1 a 100
  page?: number;
  search?: string; // literal, solo busca en el memo
  tagStatus?: string; // RUN-SUCCESS o RUN-FAILED
}

// Las mas recientes primero. `page` es el total de documentos que cumplen el filtro
export interface ListAgentCompanyRunsData {
  companyRuns: AgentCompanyRun[];
  page: number;
}

export function listAgentCompanyRuns(
  params: ListAgentCompanyRunsParams,
  signal?: AbortSignal,
): Promise<ApiResult<ListAgentCompanyRunsData>> {
  return api.get<ListAgentCompanyRunsData>('/list/agent_company_runs', { query: { ...params }, signal });
}

// Body de POST /operation/create/agent_thesis (CreateAgentThesisFormat)
export interface CreateAgentThesisBody {
  idAsset: string;
  idAction: string; // catalogo TYPE_ACTION
  thesis: string; // 20 a 2000 caracteres
}

export interface CreateAgentThesisData {
  idThesis: string;
}

export function createAgentThesis(
  body: CreateAgentThesisBody,
  signal?: AbortSignal,
): Promise<ApiResult<CreateAgentThesisData>> {
  return api.post<CreateAgentThesisData>('/operation/create/agent_thesis', body, { signal });
}

// PUT /operation/delete/agent_thesis: borrado logico, solo de tesis pendientes (DVOPR030)
export interface DeleteAgentThesisBody {
  idThesis: string;
}

export interface DeleteAgentThesisData {
  idThesis: string;
}

export function deleteAgentThesis(
  body: DeleteAgentThesisBody,
  signal?: AbortSignal,
): Promise<ApiResult<DeleteAgentThesisData>> {
  return api.put<DeleteAgentThesisData>('/operation/delete/agent_thesis', body, { signal });
}

// Query params de GET /list/agent_instructions (PaginationFormat + ListAgentInstructionsFormat)
export interface ListAgentInstructionsParams {
  limit?: number;
  page?: number;
  search?: string; // literal, C-TRD lo escapa (texto de la instruccion)
  tagStatus?: string; // AGENT_INSTRUCTION_STATUS, vacio lista todas
}

// Las mas recientes primero. `page` es el total de documentos que cumplen el filtro
export interface ListAgentInstructionsData {
  instructions: AgentInstruction[];
  page: number;
}

export function listAgentInstructions(
  params: ListAgentInstructionsParams,
  signal?: AbortSignal,
): Promise<ApiResult<ListAgentInstructionsData>> {
  return api.get<ListAgentInstructionsData>('/list/agent_instructions', { query: { ...params }, signal });
}

// Body de POST /operation/create/agent_instruction: no inicia ninguna corrida. Maximo
// AGENT_INSTRUCTIONS_MAX_PENDING pendientes (DVOPR111)
export interface CreateAgentInstructionBody {
  instruction: string; // 10 a 1000 caracteres
}

export interface CreateAgentInstructionData {
  idInstruction: string;
}

export function createAgentInstruction(
  body: CreateAgentInstructionBody,
  signal?: AbortSignal,
): Promise<ApiResult<CreateAgentInstructionData>> {
  return api.post<CreateAgentInstructionData>('/operation/create/agent_instruction', body, { signal });
}

// PUT /operation/delete/agent_instruction: borrado logico, solo de instrucciones pendientes (DVOPR114; inexistente
// DVOPR113)
export interface DeleteAgentInstructionBody {
  idInstruction: string;
}

export interface DeleteAgentInstructionData {
  idInstruction: string;
}

export function deleteAgentInstruction(
  body: DeleteAgentInstructionBody,
  signal?: AbortSignal,
): Promise<ApiResult<DeleteAgentInstructionData>> {
  return api.put<DeleteAgentInstructionData>('/operation/delete/agent_instruction', body, { signal });
}

// Query params de GET /list/agent_run_requests (PaginationFormat + ListAgentRunRequestsFormat). No tiene busqueda
export interface ListAgentRunRequestsParams {
  limit?: number;
  page?: number;
  tagStatus?: string; // AGENT_REQUEST_STATUS
  tagFlow?: string; // AGENT_REQUEST_FLOW
}

// Las mas recientes primero. `page` es el total de documentos que cumplen el filtro
export interface ListAgentRunRequestsData {
  requests: AgentRunRequest[];
  page: number;
}

export function listAgentRunRequests(
  params: ListAgentRunRequestsParams,
  signal?: AbortSignal,
): Promise<ApiResult<ListAgentRunRequestsData>> {
  return api.get<ListAgentRunRequestsData>('/list/agent_run_requests', { query: { ...params }, signal });
}

// Body de POST /operation/create/agent_run_request. `instruction` solo con el flujo de la empresa (DVOPR116) y se guarda
// como una instruccion pendiente (DVOPR119 si ya hay el maximo). Una abierta por flujo (DVOPR117) y
// AGENT_RUN_REQUESTS_PER_DAY en 24 horas (DVOPR118)
export interface CreateAgentRunRequestBody {
  tagFlow: AgentRequestFlowTag;
  instruction?: string; // 10 a 1000 caracteres
}

export interface CreateAgentRunRequestData {
  idRequest: string;
  idInstruction: string | null;
}

export function createAgentRunRequest(
  body: CreateAgentRunRequestBody,
  signal?: AbortSignal,
): Promise<ApiResult<CreateAgentRunRequestData>> {
  return api.post<CreateAgentRunRequestData>('/operation/create/agent_run_request', body, { signal });
}

// PUT /operation/delete/agent_run_request: cancela una corrida que el runner aun no tomo (DVOPR121; inexistente
// DVOPR124). Su instruccion, si la tiene, sigue pendiente para la siguiente corrida de la empresa
export interface DeleteAgentRunRequestBody {
  idRequest: string;
}

export interface DeleteAgentRunRequestData {
  idRequest: string;
}

export function deleteAgentRunRequest(
  body: DeleteAgentRunRequestBody,
  signal?: AbortSignal,
): Promise<ApiResult<DeleteAgentRunRequestData>> {
  return api.put<DeleteAgentRunRequestData>('/operation/delete/agent_run_request', body, { signal });
}

// PUT /operation/review/condition:solo condiciones pendientes de aprobacion (DVOPR038). No se puede rechazar una
// condicion que usa un trigger no rechazado (DVOPR039). Aprobada queda Inactiva y el cronjob empieza a evaluarla
export interface ReviewConditionBody {
  idCondition: string;
  decision: ReviewDecision;
  comment?: string; // motivo, max 2000; obligatorio al rechazar (CC003), la empresa de agentes lo lee
}

export interface ReviewConditionData {
  idCondition: string;
  decision: ReviewDecision;
}

export function reviewCondition(
  body: ReviewConditionBody,
  signal?: AbortSignal,
): Promise<ApiResult<ReviewConditionData>> {
  return api.put<ReviewConditionData>('/operation/review/condition', body, { signal });
}

// PUT /operation/review/trigger: solo triggers pendientes (DVOPR042). Aprobarlo lo deja Activo y aprueba sus
// condiciones pendientes; no se puede aprobar si alguna condicion fue rechazada (DVOPR044)
export interface ReviewTriggerBody {
  idTrigger: string;
  decision: ReviewDecision;
  comment?: string; // motivo, max 2000; obligatorio al rechazar (CC003)
}

export interface ReviewTriggerData {
  idTrigger: string;
  decision: ReviewDecision;
}

export function reviewTrigger(body: ReviewTriggerBody, signal?: AbortSignal): Promise<ApiResult<ReviewTriggerData>> {
  return api.put<ReviewTriggerData>('/operation/review/trigger', body, { signal });
}

// Query params de GET /list/agent_proposals (PaginationFormat + ListAgentProposalsFormat)
export interface ListAgentProposalsParams {
  limit?: number;
  page?: number;
  search?: string; // literal, C-TRD lo escapa (titulo y rationale)
  tagType?: string; // AGENT_PROPOSAL_TYPE
  tagStatus?: string; // AGENT_PROPOSAL_STATUS
}

// Las mas recientes primero. `page` es el total de documentos que cumplen el filtro
export interface ListAgentProposalsData {
  proposals: AgentProposal[];
  page: number;
}

export function listAgentProposals(
  params: ListAgentProposalsParams,
  signal?: AbortSignal,
): Promise<ApiResult<ListAgentProposalsData>> {
  return api.get<ListAgentProposalsData>('/list/agent_proposals', { query: { ...params }, signal });
}

// PUT /operation/review/agent_proposal: solo propuestas pendientes (DVOPR101; inexistente DVOPR100). Aprobarla
// solo cambia su status, no ejecuta nada
export interface ReviewAgentProposalBody {
  idProposal: string;
  decision: ReviewDecision;
  comment?: string; // motivo, max 2000; obligatorio al rechazar (CC003)
}

export interface ReviewAgentProposalData {
  idProposal: string;
  decision: ReviewDecision;
}

export function reviewAgentProposal(
  body: ReviewAgentProposalBody,
  signal?: AbortSignal,
): Promise<ApiResult<ReviewAgentProposalData>> {
  return api.put<ReviewAgentProposalData>('/operation/review/agent_proposal', body, { signal });
}
