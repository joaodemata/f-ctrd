import { api } from './client';
import type { ApiResult } from './types';
import type { Notification } from '../models/notification';

// Query de GET /list/my_notifications (cmm.PaginationFormat). Cualquier usuario con sesion
export interface ListMyNotificationsParams {
  limit?: number; // 1 a 100
  page?: number;
  search?: string; // literal sobre el mensaje, C-TRD lo escapa
  startDate?: string | Date; // fecha de creacion
  endDate?: string | Date;
}

// Query de GET /list/notifications (cmm.PaginationFormat + ListNotificationsFormat). Solo el super usuario
export interface ListNotificationsParams extends ListMyNotificationsParams {
  username?: string; // max 32; uno que no existe es DVLIS018
  idTypeNotification?: string; // catalogo TYPE_NOTIFICATION
  idStatus?: string; // catalogo NOTIFICATION_STATUS
}

// Las mas recientes primero. `page` es el total de documentos que cumplen el filtro
export interface ListNotificationsData {
  notifications: Notification[];
  page: number;
}

// Notificaciones de tipo FRONTEND del usuario de la sesion
export function listMyNotifications(
  params: ListMyNotificationsParams,
  signal?: AbortSignal,
): Promise<ApiResult<ListNotificationsData>> {
  return api.get<ListNotificationsData>('/list/my_notifications', { query: { ...params }, signal });
}

// Todas las notificaciones (cualquier tipo, usuario y status)
export function listNotifications(
  params: ListNotificationsParams,
  signal?: AbortSignal,
): Promise<ApiResult<ListNotificationsData>> {
  return api.get<ListNotificationsData>('/list/notifications', { query: { ...params }, signal });
}
