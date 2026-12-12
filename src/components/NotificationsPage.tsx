import { useMemo, useState } from 'react';
import { listNotifications } from '../api/notifications';
import { listUsers } from '../api/users';
import { useApiQuery } from '../hooks/useApiQuery';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import {
  NOTIFICATION_STATUSES,
  NOTIFICATION_TYPES,
  notificationStatusLabel,
  notificationTypeLabel,
  type Notification,
} from '../models/notification';
import { formatDateTime, formatRelativeTime } from '../utils/format';
import { ClampedText } from './ClampedText';
import { ErrorBanner } from './ErrorBanner';
import { Pagination } from './Pagination';
import { StatusBadge } from './StatusBadge';
import { t } from '../i18n/language';

const DEFAULT_LIMIT = 10;
// Las notificaciones solo traen idUser: se resuelve el username con los primeros usuarios (max del listado)
const USERS_LIMIT = 100;

function Delivery({ item }: { item: Notification }) {
  return (
    <>
      <div className="small">
        {item.sentAt ? formatDateTime(item.sentAt) : t('sin enviar', 'not sent')}
        <span className="muted">
          {' '}
          · {item.attempts} {t(item.attempts === 1 ? 'intento' : 'intentos', item.attempts === 1 ? 'attempt' : 'attempts')}
        </span>
      </div>
      {(item.errorTrackingCode || item.errorDetail) && (
        <div className="form-field__error small">
          {item.errorDetail}
          {item.errorTrackingCode && <span className="tracking"> {item.errorTrackingCode}</span>}
        </div>
      )}
    </>
  );
}

// #/notificaciones (super usuario): todas las notificaciones de todos los usuarios y canales (GET /list/notifications),
// las mas recientes primero. Las FRONTEND son las que cada usuario ve en la campana de la barra superior
export function NotificationsPage() {
  const [username, setUsername] = useState('');
  const [idTypeNotification, setIdTypeNotification] = useState('');
  const [idStatus, setIdStatus] = useState('');
  const [search, setSearch] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(DEFAULT_LIMIT);
  const debouncedSearch = useDebouncedValue(search.trim());
  const debouncedUsername = useDebouncedValue(username.trim().toLowerCase());

  const invalidRange = !!startDate && !!endDate && startDate > endDate;

  const list = useApiQuery(
    (signal) =>
      listNotifications(
        {
          limit,
          page,
          search: debouncedSearch,
          username: debouncedUsername,
          idTypeNotification,
          idStatus,
          startDate: invalidRange ? '' : startDate,
          // C-TRD lee YYYY-MM-DD como medianoche UTC: se envia el final del dia para incluirlo
          endDate: endDate && !invalidRange ? `${endDate}T23:59:59Z` : '',
        },
        signal,
      ),
    [limit, page, debouncedSearch, debouncedUsername, idTypeNotification, idStatus, startDate, endDate],
  );

  const users = useApiQuery((signal) => listUsers({ limit: USERS_LIMIT }, signal), []);
  const usernames = useMemo(
    () => new Map((users.data?.users ?? []).map((user) => [user.id, user.username])),
    [users.data],
  );

  const resetPage = <T,>(setter: (value: T) => void) => (value: T) => {
    setter(value);
    setPage(1);
  };
  const hasFilters = !!(username || idTypeNotification || idStatus || search || startDate || endDate);

  const clearFilters = () => {
    setUsername('');
    setIdTypeNotification('');
    setIdStatus('');
    setSearch('');
    setStartDate('');
    setEndDate('');
    setPage(1);
  };

  return (
    <main className="page">
      <div className="page__head">
        <div>
          <h1>{t('Notificaciones', 'Notifications')}</h1>
          <p className="muted small">
            {t(
              'Todos los mensajes enviados (o por enviar) a los usuarios, de cualquier origen y canal. Los de tipo Frontend son los que cada usuario ve en la campana.',
              'Every message sent (or to be sent) to users, from any source and channel. Frontend ones are what each user sees in the bell.',
            )}
          </p>
        </div>
        <div className="form-actions">
          <button type="button" className="button" onClick={list.refetch} disabled={list.isLoading || list.isRefreshing}>
            {list.isRefreshing ? t('Actualizando…', 'Refreshing…') : t('Actualizar', 'Refresh')}
          </button>
        </div>
      </div>

      <div className="filters">
        <label className="field">
          <span>{t('Usuario', 'Username')}</span>
          <input
            type="search"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={32}
            value={username}
            onChange={(event) => resetPage(setUsername)(event.target.value)}
            list="notification-usernames"
          />
          <datalist id="notification-usernames">
            {[...usernames.values()].map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
        </label>
        <label className="field">
          <span>{t('Tipo', 'Type')}</span>
          <select value={idTypeNotification} onChange={(event) => resetPage(setIdTypeNotification)(event.target.value)}>
            <option value="">{t('Todos', 'All')}</option>
            {Object.values(NOTIFICATION_TYPES).map((item) => (
              <option key={item.id} value={item.id}>
                {t(item.label)}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>{t('Estado', 'Status')}</span>
          <select value={idStatus} onChange={(event) => resetPage(setIdStatus)(event.target.value)}>
            <option value="">{t('Todos', 'All')}</option>
            {Object.values(NOTIFICATION_STATUSES).map((item) => (
              <option key={item.id} value={item.id}>
                {t(item.label)}
              </option>
            ))}
          </select>
        </label>
        <label className="field field--grow">
          <span>{t('Buscar', 'Search')}</span>
          <input
            type="search"
            placeholder={t('Texto del mensaje', 'Message text')}
            value={search}
            maxLength={100}
            onChange={(event) => resetPage(setSearch)(event.target.value)}
          />
        </label>
        <label className="field">
          <span>{t('Desde', 'From')}</span>
          <input
            type="date"
            value={startDate}
            max={endDate || undefined}
            onChange={(event) => resetPage(setStartDate)(event.target.value)}
          />
        </label>
        <label className="field">
          <span>{t('Hasta', 'To')}</span>
          <input
            type="date"
            value={endDate}
            min={startDate || undefined}
            onChange={(event) => resetPage(setEndDate)(event.target.value)}
          />
        </label>
        {hasFilters && (
          <button type="button" className="button button--ghost" onClick={clearFilters}>
            {t('Limpiar', 'Clear')}
          </button>
        )}
      </div>
      {invalidRange && <p className="form-field__error">{t('La fecha inicial es posterior a la final.', 'The start date is after the end date.')}</p>}

      {list.error && <ErrorBanner error={list.error} onRetry={list.refetch} stale={!!list.data} />}

      <section className="panel" aria-busy={list.isLoading || list.isRefreshing}>
        {list.isLoading ? (
          <p className="empty">{t('Cargando notificaciones…', 'Loading notifications…')}</p>
        ) : (
          list.data &&
          (list.data.notifications.length === 0 ? (
            <p className="empty">
              {hasFilters
                ? t('No hay notificaciones con estos filtros.', 'No notifications match these filters.')
                : t('Todavia no hay notificaciones.', 'There are no notifications yet.')}
            </p>
          ) : (
            <>
              <div className="table-wrap">
                <table className="table table--cards">
                  <thead>
                    <tr>
                      <th scope="col">{t('Mensaje', 'Message')}</th>
                      <th scope="col">{t('Usuario', 'User')}</th>
                      <th scope="col">{t('Tipo', 'Type')}</th>
                      <th scope="col">{t('Estado', 'Status')}</th>
                      <th scope="col">{t('Entrega', 'Delivery')}</th>
                      <th scope="col">{t('Creada', 'Created')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {list.data.notifications.map((item) => {
                      const name = usernames.get(item.idUser);
                      return (
                        <tr key={item.id} className="table__row">
                          <td className="cell--main">
                            <ClampedText className="notification-message" text={item.message} />
                            {item.comment && <div className="muted small">{item.comment}</div>}
                          </td>
                          <td data-label={t('Usuario', 'User')}>
                            {name ? (
                              <button
                                type="button"
                                className="link-button"
                                title={t('Filtrar por este usuario', 'Filter by this user')}
                                onClick={() => resetPage(setUsername)(name)}
                              >
                                {name}
                              </button>
                            ) : (
                              <code className="small">{item.idUser}</code>
                            )}
                          </td>
                          <td data-label={t('Tipo', 'Type')}>
                            {notificationTypeLabel(item.tagTypeNotification, item.nameTypeNotification)}
                          </td>
                          <td data-label={t('Estado', 'Status')}>
                            <StatusBadge tag={item.tagStatus} label={notificationStatusLabel(item.tagStatus, item.status)} />
                          </td>
                          <td data-label={t('Entrega', 'Delivery')}>
                            <Delivery item={item} />
                          </td>
                          <td data-label={t('Creada', 'Created')} title={formatDateTime(item.createdDate)}>
                            {formatRelativeTime(item.createdDate)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <Pagination
                page={page}
                limit={limit}
                total={list.data.page}
                onPageChange={setPage}
                onLimitChange={(value) => {
                  setLimit(value);
                  setPage(1);
                }}
              />
            </>
          ))
        )}
      </section>
    </main>
  );
}
