import { isSetObjectId, type ObjectId } from './opportunity';
import type { RecordOwner } from './user';
import type { RecordVisibility } from './visibility';

// Espejo de models/triggers_model.go en C-TRD (tags json en camelCase). GET /list/triggers no retorna los campos de
// auditoria (logical_delete, core_db, ...)
export interface TriggerCondition {
  idCondition: ObjectId;
  idProvider: ObjectId;
  nameProvider: string;
  nameCondition: string;
  descriptionCondition: string;
}

// Usuario que lo creo y visibilidad (RecordOwnerData / RecordVisibilityData inline); al actualizarlo se conservan
export interface Trigger extends RecordOwner, RecordVisibility {
  id: ObjectId;
  tag: string;
  name: string;
  description: string;
  idAsset: ObjectId;
  tagAsset: string;
  asset: string;
  idAction: ObjectId;
  tagAction: string;
  action: string;
  idStatus: ObjectId;
  tagStatus: string;
  status: string;
  conditions: TriggerCondition[] | null;
  maxCandlestickQty: number;
  idCandlestickTimeframe: ObjectId;
  tagCandlestickTimeframe: string;
  candlestickTimeframe: string;
  // Version anterior y raiz de la cadena de versiones; null en un trigger que nunca se actualizo
  idReference: ObjectId | null;
  idReferenceRoot: ObjectId | null;
  // Codigo que dispara el trigger en el sistema externo (Pine de TradingView); C-TRD ya reemplazo {{ID_WEBHOOK}}.
  // Lleva el id del webhook: /list/triggers solo lo envia al dueño del trigger o al super usuario; al resto el campo
  // no llega (sin sesion nunca)
  pineCode?: string | null;
  lastUpdatedAt: string;
  createdDate: string;
}

// Estados de un trigger (GENERIC_STATUS en common/constants.go). Al actualizar un trigger la version anterior
// queda Inactiva y borrada logicamente. Los que crea un agente nacen Pendientes del agente financiero (el Financial
// Judge revisa su backtest; si lo aprueba pasan a Pendientes de aprobacion). El hook no los dispara en ninguno de los
// dos hasta que el super usuario los aprueba (Activo) o los rechaza (No aprobado, se conserva sin borrar).
// Eliminar uno lo deja Eliminado (sin borrado logico) y cancela las oportunidades en curso de todas sus versiones
export const TriggerStatusTag = {
  Active: 'STATUS-ACTIVE',
  Inactive: 'STATUS-INACTIVE',
  // Espera el veredicto del Financial Judge sobre su backtest (el hook lo rechaza con DVHOOK014)
  PendingFinancialAgent: 'STATUS-PENDING-FINANCIAL-AGENT',
  PendingForApprove: 'STATUS-PENDING-FOR-APPROVE',
  NotApproved: 'STATUS-NOT-APPROVED',
  // Eliminado por el super usuario: el hook no lo dispara (DVHOOK012) y no se puede editar (DVOPR089) hasta revivirlo
  Dead: 'STATUS-DEAD',
} as const;

// Id de la version anterior, o null si es la version original
export function previousTriggerId(trigger: Trigger): ObjectId | null {
  return isSetObjectId(trigger.idReference) ? trigger.idReference : null;
}

// Id de la version original, compartido por todas las versiones del trigger
export function triggerRootId(trigger: Trigger): ObjectId {
  return isSetObjectId(trigger.idReferenceRoot) ? trigger.idReferenceRoot : trigger.id;
}
