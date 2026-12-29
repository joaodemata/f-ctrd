import { t, type Localized } from '../i18n/language';
import type { ObjectId } from './opportunity';
import type { RecordOwner } from './user';

// Espejo de models/agent_theses_model.go en C-TRD. Idea de inversion en la cola de los agentes, creada por el super
// usuario o por la empresa de agentes (usuario agente); el origen es el privilegio del dueño (tagTypePrivilege). Cada
// jueves en la noche la corrida toma las AGENT_THESES_PER_RUN mas antiguas pendientes (FIFO, sin prioridad por origen)
export interface AgentThesis extends RecordOwner {
  id: ObjectId;
  thesis: string;
  // Solo en las tesis de la empresa de agentes, vacios en las del super usuario
  rationale: string; // por que la propone y con que evidencia
  proposedBy: string; // AgentRole
  idAsset: ObjectId;
  tagAsset: string;
  asset: string;
  idAction: ObjectId;
  tagAction: string;
  action: string;
  // Catalogo AGENT_THESIS_STATUS
  idStatus: ObjectId;
  tagStatus: string;
  status: string;
  // Momento en que una corrida la tomo, null si nunca se tomo
  claimedAt: string | null;
  lastUpdatedAt: string;
  createdDate: string;
}

// Un intento de un agente: su salida JSON y los problemas que encontraron las validaciones o el backend
export interface AgentRunStep {
  agent: string; // AGENT_NAMES en las corridas de una tesis, AGENT_ROLES en las de la empresa
  attempt: number; // desde 1
  output: Record<string, unknown> | null; // {} si no fue un JSON valido
  problems: string[] | null; // [] si fue aceptada
  createdAt: string;
}

// Entidades que revisa el super usuario (AgentRunReviewEntity* en models/agent_runs_model.go)
export const AgentRunReviewEntity = {
  Condition: 'CONDITION',
  Trigger: 'TRIGGER',
} as const;

// Revision del super usuario de una condicion o del trigger de la corrida. El comentario (obligatorio al rechazar)
// es lo que lee la empresa de agentes. El Financial Judge tambien deja una (REJECT) al rechazar o pedir cambios, con el
// comentario "Financial Judge (REJECTED|CHANGES_REQUESTED): ..."
export interface AgentRunReview {
  entity: string; // AgentRunReviewEntity
  idEntity: ObjectId;
  decision: string; // ReviewDecision
  comment: string;
  reviewedAt: string;
}

// Espejo de models/agent_runs_model.go en C-TRD. Corrida de los agentes sobre una tesis, a nombre del usuario agente
export interface AgentRun extends RecordOwner {
  id: ObjectId;
  idThesis: ObjectId;
  // Copia de la tesis al momento de la corrida
  thesis: string;
  idAsset: ObjectId;
  tagAsset: string;
  asset: string;
  idAction: ObjectId;
  tagAction: string;
  action: string;
  // Catalogo AGENT_RUN_STATUS
  idStatus: ObjectId;
  tagStatus: string;
  status: string;
  steps: AgentRunStep[] | null;
  // Condiciones y trigger que creo la corrida (quedan pendientes). Si el Financial Judge pide cambios, idTrigger pasa a
  // ser el trigger corregido; las condiciones que crea una correccion se agregan aunque luego se rechace
  idConditions: ObjectId[] | null;
  idTrigger: ObjectId | null;
  error: string | null;
  startedAt: string;
  finishedAt: string | null; // null mientras esta en ejecucion
  // Revisiones del super usuario de las condiciones y el trigger que creo la corrida
  reviews: AgentRunReview[] | null;
  lastUpdatedAt: string;
  createdDate: string;
}

// Tesis que toma cada corrida, las mas antiguas sin importar quien las creo (AgentThesesPerRun en common/constants.go)
export const AGENT_THESES_PER_RUN = 10;

// Tesis que la empresa de agentes puede crear por semana (AgentThesesPerWeekByAgent). C-TRD las cuenta en una ventana de
// 6 dias (AgentThesesQuotaWindow) para que cada corrida del jueves empiece con el cupo completo
export const AGENT_THESES_PER_WEEK_BY_AGENT = 5;

// Placeholder del codigo de un trigger que C-TRD reemplaza por el id del webhook (TriggerCodeWebhookPlaceholder)
export const TRIGGER_CODE_WEBHOOK_PLACEHOLDER = '{{ID_WEBHOOK}}';

export interface StatusOption {
  tag: string;
  label: Localized;
}

// AGENT_THESIS_STATUS (common/constants.go)
export const AgentThesisStatusTag = {
  Pending: 'THESIS-PENDING',
  Processing: 'THESIS-PROCESSING',
  Processed: 'THESIS-PROCESSED',
} as const;

export const AGENT_THESIS_STATUSES: readonly StatusOption[] = [
  { tag: AgentThesisStatusTag.Pending, label: { es: 'Pendiente', en: 'Pending' } },
  { tag: AgentThesisStatusTag.Processing, label: { es: 'Procesando', en: 'Processing' } },
  { tag: AgentThesisStatusTag.Processed, label: { es: 'Procesada', en: 'Processed' } },
];

// AGENT_RUN_STATUS (common/constants.go)
export const AgentRunStatusTag = {
  Running: 'RUN-RUNNING',
  Success: 'RUN-SUCCESS',
  NeedsInput: 'RUN-NEEDS-INPUT',
  Failed: 'RUN-FAILED',
} as const;

export const AGENT_RUN_STATUSES: readonly StatusOption[] = [
  { tag: AgentRunStatusTag.Running, label: { es: 'En ejecucion', en: 'Running' } },
  { tag: AgentRunStatusTag.Success, label: { es: 'Exitosa', en: 'Successful' } },
  { tag: AgentRunStatusTag.NeedsInput, label: { es: 'Requiere informacion', en: 'Needs input' } },
  { tag: AgentRunStatusTag.Failed, label: { es: 'Fallida', en: 'Failed' } },
];

// Estados de una corrida de la empresa de agentes (tagStatus de ListAgentCompanyRunsFormat)
export const AGENT_COMPANY_RUN_STATUSES: readonly StatusOption[] = AGENT_RUN_STATUSES.filter(
  (status) => status.tag === AgentRunStatusTag.Success || status.tag === AgentRunStatusTag.Failed,
);

// Espejo de models/agent_instructions_model.go en C-TRD. Instruccion o idea del super usuario para la empresa de
// agentes: no inicia ninguna corrida, la siguiente corrida de la empresa (la del jueves o una a demanda) la lee como
// contexto y queda consumida solo si esa corrida termina en RUN-SUCCESS
export interface AgentInstruction extends RecordOwner {
  id: ObjectId;
  instruction: string;
  // Catalogo AGENT_INSTRUCTION_STATUS
  idStatus: ObjectId;
  tagStatus: string;
  status: string;
  // Corrida de la empresa que la leyo y cuando, null mientras esta pendiente
  idCompanyRun: ObjectId | null;
  consumedAt: string | null;
  lastUpdatedAt: string;
  createdDate: string;
}

// AGENT_INSTRUCTION_STATUS (common/constants.go)
export const AgentInstructionStatusTag = {
  Pending: 'INSTRUCTION-PENDING',
  Consumed: 'INSTRUCTION-CONSUMED',
} as const;

export const AGENT_INSTRUCTION_STATUSES: readonly StatusOption[] = [
  { tag: AgentInstructionStatusTag.Pending, label: { es: 'Pendiente', en: 'Pending' } },
  { tag: AgentInstructionStatusTag.Consumed, label: { es: 'Leida por la empresa', en: 'Read by the company' } },
];

// Limites de una instruccion (CreateAgentInstructionFormat) y cuantas pendientes puede haber a la vez
// (AgentInstructionsMaxPending, DVOPR111/DVOPR119)
export const AGENT_INSTRUCTION_MIN = 10;
export const AGENT_INSTRUCTION_MAX = 1000;
export const AGENT_INSTRUCTIONS_MAX_PENDING = 10;

// Espejo de models/agent_run_requests_model.go en C-TRD. Corrida a demanda que pide el super usuario: la API la deja
// pendiente y el agent_runner del host (cron cada 5 minutos con -poll) la toma, ejecuta el flujo y la cierra
export interface AgentRunRequest extends RecordOwner {
  id: ObjectId;
  // Catalogo AGENT_REQUEST_FLOW
  idFlow: ObjectId;
  tagFlow: string;
  flow: string;
  // Instruccion creada junto con el pedido (solo en el flujo de la empresa), null si no hay
  idInstruction: ObjectId | null;
  // Catalogo AGENT_REQUEST_STATUS
  idStatus: ObjectId;
  tagStatus: string;
  status: string;
  // null hasta que el runner la toma y la cierra
  startedAt: string | null;
  finishedAt: string | null;
  error: string | null; // motivo si fallo
  lastUpdatedAt: string;
  createdDate: string;
}

// AGENT_REQUEST_FLOW (common/constants.go)
export const AgentRequestFlowTag = {
  Company: 'REQUEST-FLOW-COMPANY',
  Agents: 'REQUEST-FLOW-AGENTS',
} as const;

export type AgentRequestFlowTag = (typeof AgentRequestFlowTag)[keyof typeof AgentRequestFlowTag];

export const AGENT_REQUEST_FLOWS: readonly { tag: AgentRequestFlowTag; label: Localized; description: Localized }[] = [
  {
    tag: AgentRequestFlowTag.Company,
    label: { es: 'Empresa de agentes', en: 'Agents company' },
    description: {
      es: 'Analistas, CEO y memo. Puede llevar una instruccion.',
      en: 'Analysts, CEO and memo. It can carry an instruction.',
    },
  },
  {
    tag: AgentRequestFlowTag.Agents,
    label: { es: 'Agentes de las tesis', en: 'Thesis agents' },
    description: {
      es: `La cola de tesis (maximo ${AGENT_THESES_PER_RUN}) y despues el Financial Judge.`,
      en: `The thesis queue (at most ${AGENT_THESES_PER_RUN}) and then the Financial Judge.`,
    },
  },
];

export function agentRequestFlowLabel(tag: string, name: string): string {
  const flow = AGENT_REQUEST_FLOWS.find((item) => item.tag === tag);
  return flow ? t(flow.label) : name || tag;
}

// AGENT_REQUEST_STATUS (common/constants.go)
export const AgentRequestStatusTag = {
  Pending: 'REQUEST-PENDING',
  Running: 'REQUEST-RUNNING',
  Done: 'REQUEST-DONE',
  Failed: 'REQUEST-FAILED',
} as const;

export const AGENT_REQUEST_STATUSES: readonly StatusOption[] = [
  { tag: AgentRequestStatusTag.Pending, label: { es: 'Pendiente', en: 'Pending' } },
  { tag: AgentRequestStatusTag.Running, label: { es: 'En ejecucion', en: 'Running' } },
  { tag: AgentRequestStatusTag.Done, label: { es: 'Terminada', en: 'Done' } },
  { tag: AgentRequestStatusTag.Failed, label: { es: 'Fallida', en: 'Failed' } },
];

// Pendiente o en ejecucion: C-TRD admite una abierta por flujo (DVOPR117)
export function isAgentRunRequestOpen(tagStatus: string): boolean {
  return tagStatus === AgentRequestStatusTag.Pending || tagStatus === AgentRequestStatusTag.Running;
}

// Corridas a demanda por ventana de 24 horas (AgentRunRequestsPerDay, DVOPR118). Las canceladas no cuentan
export const AGENT_RUN_REQUESTS_PER_DAY = 5;
export const AGENT_RUN_REQUESTS_WINDOW_MS = 24 * 60 * 60 * 1000;

// Pedidos creados dentro de la ventana, a partir de un listado ordenado del mas reciente al mas antiguo
export function countRecentAgentRunRequests(requests: readonly Pick<AgentRunRequest, 'createdDate'>[], now: number): number {
  return requests.filter((request) => now - Date.parse(request.createdDate) <= AGENT_RUN_REQUESTS_WINDOW_MS).length;
}

// Agentes que registran pasos en la corrida de una tesis (AgentRunStepFormat.agent)
export const AGENT_NAMES: Readonly<Record<string, string>> = {
  CONDITION_DESIGNER: 'Condition Designer',
  TRIGGER_COMPOSER: 'Trigger Composer',
  PINE_AUTHOR: 'Pine Author',
  FINANCIAL_JUDGE: 'Financial Judge',
};

// Nombre del agente de un paso: en las corridas de la empresa es un rol
export function agentLabel(agent: string): string {
  return AGENT_NAMES[agent] ?? agentRoleLabel(agent);
}

// Decision del super usuario sobre lo que crea un agente (ReviewDecision* en format_validates)
export const ReviewDecision = {
  Approve: 'APPROVE',
  Reject: 'REJECT',
} as const;

export type ReviewDecision = (typeof ReviewDecision)[keyof typeof ReviewDecision];

// Roles de la empresa de agentes que proponen tesis y propuestas (proposedBy en format_validates). CTO solo propone
// propuestas, no tesis
export const AGENT_ROLES: Readonly<Record<string, Localized>> = {
  MACROECONOMIST: { es: 'Macroeconomista', en: 'Macroeconomist' },
  TREND_ANALYST: { es: 'Analista de tendencias', en: 'Trend analyst' },
  FINANCIAL_ANALYST: { es: 'Analista financiero', en: 'Financial analyst' },
  CEO: { es: 'CEO', en: 'CEO' },
  CTO: { es: 'CTO', en: 'CTO' },
};

// Nombre del rol en el idioma de la interfaz; uno desconocido se muestra tal cual
export function agentRoleLabel(role: string): string {
  const known = AGENT_ROLES[role];
  return known ? t(known) : role;
}

// Espejo de models/agent_proposals_model.go en C-TRD. Propuesta de la empresa de agentes que no es una tesis (asset
// nuevo, ajustar o retirar una condicion, callback, feature). Aprobarla solo cambia su status: no se ejecuta nada
export interface AgentProposal extends RecordOwner {
  id: ObjectId;
  // Catalogo AGENT_PROPOSAL_TYPE
  idType: ObjectId;
  tagType: string;
  type: string;
  proposedBy: string; // AgentRole
  title: string;
  rationale: string;
  payload: Record<string, unknown> | null; // detalle segun el tipo
  evidence: string[] | null; // datos del snapshot que la respaldan
  idCondition: ObjectId | null; // solo al ajustar o retirar una condicion
  spec: string | null; // especificacion del CTO para las propuestas de codigo
  // Catalogo AGENT_PROPOSAL_STATUS
  idStatus: ObjectId;
  tagStatus: string;
  status: string;
  // Revision del super usuario, null mientras esta pendiente
  reviewComment: string | null;
  reviewedAt: string | null;
  lastUpdatedAt: string;
  createdDate: string;
}

// AGENT_PROPOSAL_TYPE (common/constants.go)
export const AgentProposalTypeTag = {
  Asset: 'PROPOSAL-ASSET',
  ConditionAdjust: 'PROPOSAL-CONDITION-ADJUST',
  ConditionRetire: 'PROPOSAL-CONDITION-RETIRE',
  Callback: 'PROPOSAL-CALLBACK',
  Feature: 'PROPOSAL-FEATURE',
} as const;

export const AGENT_PROPOSAL_TYPES: readonly StatusOption[] = [
  { tag: AgentProposalTypeTag.Asset, label: { es: 'Asset nuevo', en: 'New asset' } },
  { tag: AgentProposalTypeTag.ConditionAdjust, label: { es: 'Ajustar condicion', en: 'Adjust condition' } },
  { tag: AgentProposalTypeTag.ConditionRetire, label: { es: 'Retirar condicion', en: 'Retire condition' } },
  { tag: AgentProposalTypeTag.Callback, label: { es: 'Callback nuevo', en: 'New callback' } },
  { tag: AgentProposalTypeTag.Feature, label: { es: 'Feature', en: 'Feature' } },
];

// Valor nuevo que una propuesta FEATURE pide permitir en el parametro de una API
export interface AgentFeatureValue {
  value: string; // ej: T10Y2Y
  meaning: string; // que mide y como leerlo
}

// Payload de una propuesta FEATURE (validateFeaturePayload en agents/company_gates.go). Los campos que faltan quedan
// vacios: las propuestas viejas solo traen description y C-TRD no valida technicalNotes
export interface AgentFeaturePayload {
  description: string; // que cambia
  benefit: string; // que se podra hacer que hoy no se puede
  work: string; // que hay que hacer despues de aprobarla
  technicalNotes: string;
  // Solo cuando pide valores nuevos en el parametro de una API
  api: string; // tag de la API
  parameter: string;
  values: AgentFeatureValue[];
}

// Payload de una propuesta FEATURE, null si es de otro tipo o no trae description (se muestra solo el JSON)
export function agentFeaturePayload(proposal: AgentProposal): AgentFeaturePayload | null {
  const payload = proposal.payload;
  if (proposal.tagType !== AgentProposalTypeTag.Feature || !payload) return null;

  const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
  const description = text(payload.description);
  if (!description) return null;

  const values = Array.isArray(payload.values) ? (payload.values as unknown[]) : [];
  return {
    description,
    benefit: text(payload.benefit),
    work: text(payload.work),
    technicalNotes: text(payload.technicalNotes),
    api: text(payload.api),
    parameter: text(payload.parameter),
    values: values
      .map((item) => {
        const fields = (item ?? {}) as Record<string, unknown>;
        return { value: text(fields.value), meaning: text(fields.meaning) };
      })
      .filter((item) => item.value),
  };
}

// Tipo de las ideas que son una tesis (IdeaKindThesis en agents/company.go); el resto usa los AGENT_PROPOSAL_TYPE
export const AGENT_IDEA_KIND_THESIS = 'THESIS';

// Tipo de una idea en el idioma de la interfaz; uno desconocido se muestra tal cual
export function agentIdeaKindLabel(kind: string): string {
  if (kind === AGENT_IDEA_KIND_THESIS) return t('Tesis', 'Thesis');
  const known = AGENT_PROPOSAL_TYPES.find((item) => item.tag === kind);
  return known ? t(known.label) : kind;
}

// Confianza del analista en su idea (Confidence* en agents/company.go)
export const AGENT_IDEA_CONFIDENCES: Readonly<Record<string, Localized>> = {
  LOW: { es: 'Confianza baja', en: 'Low confidence' },
  MEDIUM: { es: 'Confianza media', en: 'Medium confidence' },
  HIGH: { es: 'Confianza alta', en: 'High confidence' },
};

export function agentIdeaConfidenceLabel(confidence: string): string {
  const known = AGENT_IDEA_CONFIDENCES[confidence];
  return known ? t(known) : confidence;
}

// Resumen de una idea de un analista; la completa (evidencia, payload) queda en la salida de su paso
export interface AgentCompanyIdea {
  ideaId: string; // <ROL>-<n>
  role: string; // AgentRole
  kind: string; // AGENT_IDEA_KIND_THESIS o un tag de AGENT_PROPOSAL_TYPE
  title: string;
  rationale: string;
  confidence: string; // LOW, MEDIUM o HIGH
}

// Idea que el CEO descarto y por que
export interface AgentCompanyDiscard {
  ideaId: string;
  reason: string;
}

// Espejo de models/agent_company_runs_model.go en C-TRD. Corrida semanal de la empresa de agentes (analistas y CEO): se
// registra una sola vez, ya terminada, asi que nunca esta en ejecucion
export interface AgentCompanyRun extends RecordOwner {
  id: ObjectId;
  // Catalogo AGENT_RUN_STATUS: solo RUN-SUCCESS o RUN-FAILED
  idStatus: ObjectId;
  tagStatus: string;
  status: string;
  memo: string; // vacio si la corrida fallo
  ideas: AgentCompanyIdea[] | null;
  discarded: AgentCompanyDiscard[] | null;
  // Lo que se creo de verdad: C-TRD puede rechazar una tesis o propuesta del CEO (queda en errors)
  idTheses: ObjectId[] | null;
  idProposals: ObjectId[] | null;
  errors: string[] | null; // una corrida exitosa tambien puede traer errores
  steps: AgentRunStep[] | null;
  startedAt: string;
  finishedAt: string;
  lastUpdatedAt: string;
  createdDate: string;
}

// AGENT_PROPOSAL_STATUS (common/constants.go)
export const AgentProposalStatusTag = {
  Pending: 'PROPOSAL-PENDING',
  Approved: 'PROPOSAL-APPROVED',
  Rejected: 'PROPOSAL-REJECTED',
  Implemented: 'PROPOSAL-IMPLEMENTED',
} as const;

export const AGENT_PROPOSAL_STATUSES: readonly StatusOption[] = [
  { tag: AgentProposalStatusTag.Pending, label: { es: 'Pendiente', en: 'Pending' } },
  { tag: AgentProposalStatusTag.Approved, label: { es: 'Aprobada', en: 'Approved' } },
  { tag: AgentProposalStatusTag.Rejected, label: { es: 'Rechazada', en: 'Rejected' } },
  { tag: AgentProposalStatusTag.Implemented, label: { es: 'Implementada', en: 'Implemented' } },
];
