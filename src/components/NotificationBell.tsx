import { useEffect, useId, useRef, useState } from 'react';
import { listMyNotifications } from '../api/notifications';
import { useApiQuery } from '../hooks/useApiQuery';
import type { User } from '../models/user';
import { formatDateTime, formatRelativeTime, parseApiDate } from '../utils/format';
import { ClampedText } from './ClampedText';
import { ErrorBanner } from './ErrorBanner';
import { t } from '../i18n/language';

// C-TRD no avisa por /ws las notificaciones nuevas: se consulta cada minuto con la pestaña visible (1 request de los
// 120/min del rate limit general)
const POLL_INTERVAL_MS = 60_000;
const PAGE_SIZE = 10;
const MAX_LIMIT = 100;
// C-TRD no guarda si se leyo: la fecha de la ultima notificacion vista queda en el navegador, por usuario
const SEEN_KEY_PREFIX = 'fctrd.notifications.seen.';

function readSeen(idUser: string): number {
  try {
    const value = localStorage.getItem(SEEN_KEY_PREFIX + idUser);
    return value ? Number(value) || 0 : 0;
  } catch {
    return 0;
  }
}

function writeSeen(idUser: string, time: number) {
  try {
    localStorage.setItem(SEEN_KEY_PREFIX + idUser, String(time));
  } catch {
    // Sin localStorage (modo privado) el contador vuelve a mostrarse al recargar
  }
}

function createdTime(value: string): number {
  return parseApiDate(value)?.getTime() ?? 0;
}

// Campana de la barra superior con las notificaciones FRONTEND del usuario de la sesion (GET /list/my_notifications).
// El numero son las que llegaron despues de la ultima vez que se abrio el panel
export function NotificationBell({ user }: { user: User }) {
  const [open, setOpen] = useState(false);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [seen, setSeen] = useState(() => readSeen(user.id));
  // Lo visto antes de abrir el panel: marca cuales son nuevas mientras esta abierto
  const [seenAtOpen, setSeenAtOpen] = useState(seen);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  const query = useApiQuery((signal) => listMyNotifications({ limit }, signal), [user.id, limit], {
    pollIntervalMs: POLL_INTERVAL_MS,
  });
  const notifications = query.data?.notifications ?? [];
  const total = query.data?.page ?? 0;
  const newest = notifications.reduce((max, item) => Math.max(max, createdTime(item.createdDate)), 0);
  const unseen = notifications.filter((item) => createdTime(item.createdDate) > seen).length;
  // Todas las del listado son nuevas: puede haber mas fuera de la pagina
  const unseenLabel = unseen >= notifications.length && total > notifications.length ? `${unseen}+` : String(unseen);

  // Con el panel abierto lo que llega queda visto
  useEffect(() => {
    if (!open || newest <= seen) return;
    setSeen(newest);
    writeSeen(user.id, newest);
  }, [open, newest, seen, user.id]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    // Al navegar (otra ruta) el panel se cierra
    const onHashChange = () => setOpen(false);
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('hashchange', onHashChange);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('hashchange', onHashChange);
    };
  }, [open]);

  const toggle = () => {
    if (open) {
      setOpen(false);
      return;
    }
    setSeenAtOpen(seen);
    setLimit(PAGE_SIZE);
    setOpen(true);
    query.refetch();
  };

  const buttonLabel =
    unseen > 0
      ? t(`Notificaciones, ${unseenLabel} nuevas`, `Notifications, ${unseenLabel} new`)
      : t('Notificaciones', 'Notifications');

  return (
    <div className="bell" ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className="bell__button"
        aria-label={buttonLabel}
        title={buttonLabel}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={toggle}
        data-unseen={unseen > 0}
      >
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path
            d="M12 3a6 6 0 0 0-6 6v3.6l-1.6 2.7A1 1 0 0 0 5.3 17h13.4a1 1 0 0 0 .9-1.7L18 12.6V9a6 6 0 0 0-6-6Zm-2.4 15.5a2.5 2.5 0 0 0 4.8 0"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        {unseen > 0 && (
          <span className="bell__count" aria-hidden="true">
            {unseen > 9 ? '9+' : unseenLabel}
          </span>
        )}
      </button>

      {open && (
        <div className="bell__panel" id={panelId} role="dialog" aria-label={t('Notificaciones', 'Notifications')}>
          <div className="bell__head">
            <strong>{t('Notificaciones', 'Notifications')}</strong>
            {total > 0 && <span className="muted small">{total}</span>}
          </div>

          {query.error && <ErrorBanner error={query.error} onRetry={query.refetch} stale={!!query.data} />}

          {query.isLoading ? (
            <p className="bell__empty muted small">{t('Cargando…', 'Loading…')}</p>
          ) : notifications.length === 0 ? (
            !query.error && (
              <div className="bell__empty">
                <p>{t('Todo al dia.', 'All caught up.')}</p>
                <p className="muted small">{t('Aqui veras los avisos para tu usuario.', 'Notices for your user show up here.')}</p>
              </div>
            )
          ) : (
            <ul className="bell__list">
              {notifications.map((item) => {
                const isNew = createdTime(item.createdDate) > seenAtOpen;
                return (
                  <li key={item.id} className="bell__item" data-new={isNew}>
                    {isNew && <span className="bell__dot" aria-label={t('nueva', 'new')} />}
                    <ClampedText className="bell__message" text={item.message} />
                    <time className="muted small" dateTime={item.createdDate} title={formatDateTime(item.createdDate)}>
                      {formatRelativeTime(item.createdDate)}
                    </time>
                  </li>
                );
              })}
            </ul>
          )}

          {notifications.length < total && limit < MAX_LIMIT && (
            <button
              type="button"
              className="button button--small button--ghost bell__more"
              onClick={() => setLimit((value) => Math.min(value + PAGE_SIZE, MAX_LIMIT))}
              disabled={query.isRefreshing}
            >
              {query.isRefreshing ? t('Cargando…', 'Loading…') : t('Ver anteriores', 'Show older')}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
