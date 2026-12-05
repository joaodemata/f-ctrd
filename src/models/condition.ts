import type { ObjectId } from './opportunity';
import type { RecordOwner } from './user';
import type { RecordVisibility } from './visibility';

// Espejo de models/conditions_model.go en C-TRD. Tags json en camelCase. C-TRD no envia la peticion (httpRequest)
// ni la metadata, y GET /list/conditions no proyecta el lock del cronjob. Del usuario solo proyecta idUser y no
// proyecta la visibilidad: llegan con el valor cero (id cero, textos vacios, allowedUsers null), ver hasVisibility.
// Las que crea un agente nacen Pendientes de aprobacion (ConditionReviewStatusTag)
export interface Condition extends RecordOwner, RecordVisibility {
  id: ObjectId;
  tag: string;
  name: string;
  description: string;
  idProvider: ObjectId;
  nameProvider: string;
  // Catalogo TYPE_CONDITION que clasifica la condicion. Las condiciones anteriores a la clasificacion no lo tienen
  idTypeCondition: ObjectId;
  nameTypeCondition: string;
  tagTypeCondition: string;
  // Condicion de webhook: su status solo cambia por POST /hook/condition con idWebhook. C-TRD solo envia el idWebhook
  // al dueño de la condicion o al super usuario (omitzero: falta en el resto y en las condiciones del cronjob)
  isWebhookOnly: boolean;
  idWebhook?: ObjectId;
  // Codigo Pine de la condicion de webhook (lo escribe el Pine Author), ya con el idWebhook dentro. Mismas reglas que
  // idWebhook: solo al dueño o al super usuario (omitempty: falta en el resto y si la condicion no tiene codigo)
  pineCode?: string;
  // Cronjob: proxima evaluacion. Webhook: cuando vence el status activo si el hook no lo vuelve a confirmar
  nextExecutionAt: string | null;
  intervalSeconds: number | null;
  lastExecutedAt: string | null;
  idApi: ObjectId;
  callbackFunction: string;
  // Valores ya tipados (numero, booleano, texto) de los parametros del callback; {} si no tiene
  parametersCallback: Record<string, unknown> | null;
  idStatus: ObjectId;
  tagStatus: string;
  status: string;
  createdDate: string;
}

// Estados de revision de las condiciones que crea un agente (GENERIC_STATUS). Aprobada pasa a Inactiva y el cronjob
// empieza a evaluarla; rechazada se conserva pero ningun trigger nuevo o aprobado puede usarla (DVOPR043)
export const ConditionReviewStatusTag = {
  PendingForApprove: 'STATUS-PENDING-FOR-APPROVE',
  NotApproved: 'STATUS-NOT-APPROVED',
} as const;

// Estados de una condicion (GENERIC_STATUS). Eliminada (STATUS-DEAD) no se evalua, el hook no la acepta y ningun
// trigger puede usarla; revivirla la deja Inactiva. Solo se eliminan activas o inactivas
export const ConditionStatusTag = {
  Active: 'STATUS-ACTIVE',
  Inactive: 'STATUS-INACTIVE',
  ...ConditionReviewStatusTag,
  Dead: 'STATUS-DEAD',
} as const;

// Un trigger no puede usar una condicion rechazada o eliminada (DVOPR043 / DVOPR044), igual que IsConditionUnusable
export function isConditionUnusable(tagStatus: string): boolean {
  return tagStatus === ConditionStatusTag.NotApproved || tagStatus === ConditionStatusTag.Dead;
}

// Solo se eliminan condiciones y triggers activos o inactivos (DVOPR077 / DVOPR083): los pendientes y rechazados se
// manejan con la revision
export function isDeletableStatus(tagStatus: string): boolean {
  return tagStatus === ConditionStatusTag.Active || tagStatus === ConditionStatusTag.Inactive;
}

// Intervalo minimo al crear una condicion (ConditionMinIntervalSeconds en common/constants.go)
export const CONDITION_MIN_INTERVAL_SECONDS = 60;
