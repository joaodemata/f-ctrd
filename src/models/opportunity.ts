import type { Localized } from '../i18n/language';
import type { RecordOwner } from './user';
import type { RecordVisibility } from './visibility';

// Espejo de models/opportunities_model.go en C-TRD (tags json). Los ObjectID llegan como
// string y los time.Time como string RFC3339 en UTC.

export type ObjectId = string;

// ObjectID cero de Go: algunos registros antiguos lo guardaron en lugar de null, y es lo que llega en un campo
// que el registro no tiene (por ejemplo el usuario de los registros anteriores a los usuarios)
const ZERO_OBJECT_ID = '000000000000000000000000';

export function isSetObjectId(id: ObjectId | null | undefined): id is ObjectId {
  return !!id && id !== ZERO_OBJECT_ID;
}

export const OpportunityStatusTag = {
  Ongoing: 'OPPORTUNITY-ONGOING',
  Active: 'OPPORTUNITY-ACTIVE',
  Finished: 'OPPORTUNITY-FINISHED',
  Expired: 'OPPORTUNITY-EXPIRED',
  Canceled: 'OPPORTUNITY-CANCELED',
} as const;

export type OpportunityStatusTag = (typeof OpportunityStatusTag)[keyof typeof OpportunityStatusTag];

// Activa y Finalizada solo se alcanzan con todas las condiciones cumplidas (Finalizada viene de Activa, y una Activa no
// vuelve atras), asi que su estado de condiciones no aporta: siempre estan todas en verde
export function conditionsAlwaysMet(tagStatus: string): boolean {
  return tagStatus === OpportunityStatusTag.Active || tagStatus === OpportunityStatusTag.Finished;
}

// Catalogo de estados (common/constants.go). `name` es lo que se guarda en el campo status
// y lo que matchea el search del backend; `label` es lo que se muestra en el idioma de la interfaz
export interface OpportunityStatusInfo {
  tag: OpportunityStatusTag;
  name: string;
  label: Localized;
}

export const OPPORTUNITY_STATUSES: readonly OpportunityStatusInfo[] = [
  { tag: OpportunityStatusTag.Ongoing, name: 'En Curso', label: { es: 'En curso', en: 'Ongoing' } },
  { tag: OpportunityStatusTag.Active, name: 'Activa', label: { es: 'Activa', en: 'Active' } },
  { tag: OpportunityStatusTag.Finished, name: 'Finalizada', label: { es: 'Finalizada', en: 'Finished' } },
  { tag: OpportunityStatusTag.Expired, name: 'Expirada', label: { es: 'Expirada', en: 'Expired' } },
  { tag: OpportunityStatusTag.Canceled, name: 'Cancelada', label: { es: 'Cancelada', en: 'Canceled' } },
];

// Estado de cada condicion dentro de la oportunidad (GENERIC_STATUS en common/constants.go)
export const ConditionStatusTag = {
  Active: 'STATUS-ACTIVE',
  Inactive: 'STATUS-INACTIVE',
} as const;

export interface RiskManagement {
  targetPrice: number;
  probability?: number;
}

export interface OpportunityCondition {
  idCondition: ObjectId;
  idProvider: ObjectId;
  nameProvider: string;
  nameCondition: string;
  descriptionCondition: string;
  idStatus: ObjectId;
  tagStatus: string;
  status: string;
}

// Usuario y visibilidad copiados del trigger que la creo (RecordOwnerData / RecordVisibilityData inline)
export interface Opportunity extends RecordOwner, RecordVisibility {
  id: ObjectId;
  idTrigger: ObjectId;
  tagTrigger: string;
  trigger: string;
  descriptionTrigger: string;
  idAsset: ObjectId;
  tagAsset: string;
  asset: string;
  idAction: ObjectId;
  tagAction: string;
  action: string;
  idStatus: ObjectId;
  tagStatus: string;
  status: string;
  conditions: OpportunityCondition[] | null;
  maxCandlestickQty: number;
  idCandlestickTimeframe: ObjectId;
  tagCandlestickTimeframe: string;
  candlestickTimeframe: string;
  expirationDate: string;
  priceTriggered: number | null;
  priceActiveOpportunity: number | null;
  priceAchieved: number | null;
  idCancel: ObjectId | null;
  tagCancelReason: string | null;
  cancelReason: string | null;
  stopLoss: RiskManagement[] | null;
  takeProfit: RiskManagement[] | null;
  metadata: unknown;
  lastUpdatedAt: string;
  createdDate: string;
}
