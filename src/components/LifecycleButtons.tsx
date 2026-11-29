import { useState } from 'react';
import { ConditionStatusTag, isDeletableStatus } from '../models/condition';
import { t } from '../i18n/language';

export type LifecycleAction = 'delete' | 'revive';

interface LifecycleButtonsProps {
  // Estado del registro (GENERIC_STATUS): activos e inactivos se pueden eliminar y los eliminados revivir
  tagStatus: string;
  onAction: (action: LifecycleAction) => void;
  // Accion en curso para este registro, null si no hay ninguna
  pendingAction: LifecycleAction | null;
  // Deshabilita los botones mientras se procesa otro registro
  disabled?: boolean;
  // Que implica eliminar (ej: una condicion elimina sus triggers)
  deleteWarning: string;
  // Que implica revivir (ej: la condicion queda Inactiva)
  reviveHint?: string;
}

// Eliminar (STATUS-DEAD) o revivir una condicion o un trigger. Eliminar cancela oportunidades en curso, por eso pide
// confirmacion en linea; no se usa window.confirm. Pendientes y rechazados no muestran nada: se manejan en la revision
export function LifecycleButtons({
  tagStatus,
  onAction,
  pendingAction,
  disabled = false,
  deleteWarning,
  reviveHint,
}: LifecycleButtonsProps) {
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const busy = disabled || pendingAction !== null;

  if (tagStatus === ConditionStatusTag.Dead) {
    return (
      <button type="button" className="button" onClick={() => onAction('revive')} disabled={busy} title={reviveHint}>
        {pendingAction === 'revive' ? t('Reviviendo…', 'Reviving…') : t('Revivir', 'Revive')}
      </button>
    );
  }

  if (!isDeletableStatus(tagStatus)) return null;

  if (confirmingDelete) {
    return (
      <span className="review-buttons" role="group" aria-label={t('Confirmar eliminacion', 'Confirm deletion')}>
        <span className="small">{deleteWarning}</span>
        <button
          type="button"
          className="button button--danger"
          onClick={() => {
            setConfirmingDelete(false);
            onAction('delete');
          }}
          disabled={busy}
        >
          {t('Confirmar eliminacion', 'Confirm deletion')}
        </button>
        <button type="button" className="button button--ghost" onClick={() => setConfirmingDelete(false)}>
          {t('Cancelar', 'Cancel')}
        </button>
      </span>
    );
  }

  return (
    <button type="button" className="button" onClick={() => setConfirmingDelete(true)} disabled={busy}>
      {pendingAction === 'delete' ? t('Eliminando…', 'Deleting…') : t('Eliminar', 'Delete')}
    </button>
  );
}
