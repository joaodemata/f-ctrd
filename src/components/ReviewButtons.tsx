import { useState } from 'react';
import { ReviewDecision } from '../models/agent';
import { t } from '../i18n/language';

// Maximo del motivo en C-TRD (Review*Format.comment)
export const REVIEW_COMMENT_MAX_LENGTH = 2000;

interface ReviewButtonsProps {
  // comment solo llega al rechazar (obligatorio en C-TRD), ya sin espacios sobrantes
  onDecision: (decision: ReviewDecision, comment?: string) => void;
  // Decision en curso para este registro, null si no hay ninguna
  pendingDecision: ReviewDecision | null;
  // Deshabilita los botones mientras se revisa otro registro
  disabled?: boolean;
  // Que implica aprobar (ej: un trigger aprueba sus condiciones)
  approveHint?: string;
}

// Aprobar o rechazar algo que creo un agente. Rechazar no se puede deshacer (queda No aprobado), por eso pide
// confirmacion en linea con el motivo, que C-TRD exige y la empresa de agentes lee; no se usa window.confirm.
// El motivo se conserva al confirmar para no perderlo si C-TRD rechaza la peticion
export function ReviewButtons({ onDecision, pendingDecision, disabled = false, approveHint }: ReviewButtonsProps) {
  const [confirmingReject, setConfirmingReject] = useState(false);
  const [comment, setComment] = useState('');
  const busy = disabled || pendingDecision !== null;
  const trimmed = comment.trim();

  if (confirmingReject) {
    return (
      <span className="review-reject" role="group" aria-label={t('Confirmar rechazo', 'Confirm rejection')}>
        <label className="field">
          {t('Motivo del rechazo', 'Reason for rejection')}
          <textarea
            value={comment}
            onChange={(event) => setComment(event.target.value)}
            maxLength={REVIEW_COMMENT_MAX_LENGTH}
            rows={3}
            required
            autoFocus
          />
        </label>
        <span className="small muted">
          {t(
            'Rechazar no se puede deshacer y los agentes leen el motivo para no volver a proponer lo mismo.',
            'Rejecting cannot be undone, and the agents read the reason so they do not propose the same again.',
          )}{' '}
          {comment.length}/{REVIEW_COMMENT_MAX_LENGTH}
        </span>
        <span className="review-buttons">
          <button
            type="button"
            className="button button--danger"
            onClick={() => {
              setConfirmingReject(false);
              onDecision(ReviewDecision.Reject, trimmed);
            }}
            disabled={busy || trimmed === ''}
          >
            {t('Confirmar rechazo', 'Confirm rejection')}
          </button>
          <button
            type="button"
            className="button button--ghost"
            onClick={() => {
              setConfirmingReject(false);
              setComment('');
            }}
          >
            {t('Cancelar', 'Cancel')}
          </button>
        </span>
      </span>
    );
  }

  return (
    <span className="review-buttons" role="group" aria-label={t('Revision', 'Review')}>
      <button
        type="button"
        className="button button--primary"
        onClick={() => onDecision(ReviewDecision.Approve)}
        disabled={busy}
        title={approveHint}
      >
        {pendingDecision === ReviewDecision.Approve ? t('Aprobando…', 'Approving…') : t('Aprobar', 'Approve')}
      </button>
      <button type="button" className="button" onClick={() => setConfirmingReject(true)} disabled={busy}>
        {pendingDecision === ReviewDecision.Reject ? t('Rechazando…', 'Rejecting…') : t('Rechazar', 'Reject')}
      </button>
    </span>
  );
}
