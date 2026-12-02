import { t, type Localized } from '../i18n/language';
import type { ObjectId } from './opportunity';

// Espejo de models/notifications_model.go (NotificationsModelType). El destino (ej: chat_id de telegram), la llave
// de deduplicacion y los datos de auditoria son json:"-"
export interface Notification {
  id: ObjectId;
  // Origen (catalogo TYPE_NOTIFICATION)
  idTypeNotification: ObjectId;
  tagTypeNotification: string;
  nameTypeNotification: string;
  idUser: ObjectId;
  message: string;
  comment?: string;
  configs: Record<string, unknown>;
  // Entrega (catalogo NOTIFICATION_STATUS)
  idStatus: ObjectId;
  tagStatus: string;
  status: string;
  attempts: number;
  sentAt: string | null;
  providerMessageId: string | null;
  errorTrackingCode: string | null;
  errorDetail: string | null;
  lastUpdatedAt: string;
  createdDate: string;
}

interface NotificationCatalogItem {
  id: ObjectId;
  tag: string;
  label: Localized;
}

// common/constants.go -> NotificationType*. FRONTEND es la que ve el usuario en la campana (/list/my_notifications)
export const NOTIFICATION_TYPES = {
  opportunity: { id: '6b1054a359b1f285061741f0', tag: 'OPPORTUNITY', label: { es: 'Oportunidad', en: 'Opportunity' } },
  system: { id: '6b1054a3f5ba70bf295b6b4f', tag: 'SYSTEM', label: { es: 'Sistema', en: 'System' } },
  review: { id: '6b1054a3db1d4d047ea2f257', tag: 'REVIEW', label: { es: 'Revision', en: 'Review' } },
  agentRun: { id: '6b105534b5b881ecb433e17a', tag: 'AGENT_RUN', label: { es: 'Corrida de agentes', en: 'Agent run' } },
  backtest: { id: '6b1055344ad7533db5c38bff', tag: 'BACKTEST', label: { es: 'Backtest', en: 'Backtest' } },
  condition: { id: '6b10553415f9179a253171a2', tag: 'CONDITION', label: { es: 'Condicion', en: 'Condition' } },
  portfolio: { id: '6b1055358d59b0a5fb096475', tag: 'PORTFOLIO', label: { es: 'Portafolio', en: 'Portfolio' } },
  digest: { id: '6b10553525aa7853f840f71a', tag: 'DIGEST', label: { es: 'Resumen', en: 'Digest' } },
  security: { id: '6b10553595b7379f5f553ec8', tag: 'SECURITY', label: { es: 'Seguridad', en: 'Security' } },
  frontend: { id: '6b105c95cd51b3497ca76ff9', tag: 'FRONTEND', label: { es: 'Frontend', en: 'Frontend' } },
} as const satisfies Record<string, NotificationCatalogItem>;

// common/constants.go -> NotificationStatus*. Las FRONTEND nacen enviadas
export const NOTIFICATION_STATUSES = {
  pending: { id: '6b0f16c611a586c71b29eb8c', tag: 'NOTIFICATION-PENDING', label: { es: 'Pendiente', en: 'Pending' } },
  sent: { id: '6b0f16c6338fdd2fc09dcd5b', tag: 'NOTIFICATION-SENT', label: { es: 'Enviada', en: 'Sent' } },
  failed: { id: '6b0f16c655ee39327b50f3fa', tag: 'NOTIFICATION-FAILED', label: { es: 'Fallida', en: 'Failed' } },
} as const satisfies Record<string, NotificationCatalogItem>;

function labelFrom(items: Record<string, NotificationCatalogItem>, tag: string, name: string): string {
  const known = Object.values(items).find((item) => item.tag === tag);
  return known ? t(known.label) : name || tag;
}

export function notificationTypeLabel(tag: string, name: string): string {
  return labelFrom(NOTIFICATION_TYPES, tag, name);
}

export function notificationStatusLabel(tag: string, name: string): string {
  return labelFrom(NOTIFICATION_STATUSES, tag, name);
}
