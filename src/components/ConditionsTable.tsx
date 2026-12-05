import { useState } from 'react';
import { deleteCondition, listConditions, reviveCondition } from '../api/conditions';
import { useApiMutation } from '../hooks/useApiMutation';
import { useApiQuery } from '../hooks/useApiQuery';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import type { Condition } from '../models/condition';
import { formatDateTime, formatDuration } from '../utils/format';
import { ConditionPineCode } from './ConditionPineCode';
import { CopyButton } from './CopyButton';
import { ErrorBanner } from './ErrorBanner';
import { LifecycleButtons, type LifecycleAction } from './LifecycleButtons';
import { Pagination } from './Pagination';
import { StatusBadge } from './StatusBadge';
import { t } from '../i18n/language';

const DEFAULT_LIMIT = 10;

// Valores con los que se configuro el callback (ej: umbrales); nada si no tiene
export function CallbackParametersList({ parameters }: { parameters: Condition['parametersCallback'] }) {
  const entries = Object.entries(parameters ?? {});
  if (entries.length === 0) return null;
  return (
    <div className="muted small">
      {entries.map(([name, value]) => (
        <div key={name}>
          {name}: <code>{String(value)}</code>
        </div>
      ))}
    </div>
  );
}

// Frecuencia: cada cuanto la evalua el cronjob, o cuanto dura el status activo de una condicion de webhook
function conditionInterval(condition: Condition): string {
  const duration = condition.intervalSeconds ? formatDuration(Math.round(condition.intervalSeconds / 60)) : null;
  if (condition.isWebhookOnly) {
    return duration ? t(`Webhook · vence tras ${duration}`, `Webhook · expires after ${duration}`) : 'Webhook';
  }
  return duration ?? '—';
}

// Listado paginado de condiciones registradas (solo super usuario: ve todos los estados, tambien las eliminadas, y
// puede eliminarlas o revivirlas). `refreshKey` cambia cuando se crea una condicion nueva
export function ConditionsTable({ refreshKey }: { refreshKey: number }) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(DEFAULT_LIMIT);
  const debouncedSearch = useDebouncedValue(search.trim());

  const list = useApiQuery(
    (signal) => listConditions({ limit, page, search: debouncedSearch }, signal),
    [limit, page, debouncedSearch, refreshKey],
  );

  const removal = useApiMutation(deleteCondition);
  const revival = useApiMutation(reviveCondition);
  const [processing, setProcessing] = useState<{ id: string; action: LifecycleAction } | null>(null);
  const [lastAction, setLastAction] = useState<string | null>(null);

  const handleLifecycle = async (condition: Condition, action: LifecycleAction) => {
    removal.reset();
    revival.reset();
    setLastAction(null);
    setProcessing({ id: condition.id, action });
    if (action === 'delete') {
      const result = await removal.run(condition.id);
      setProcessing(null);
      if (!result.ok) return;
      const { deadTriggers, canceledOpportunities } = result.data;
      setLastAction(
        t(
          `Condicion "${condition.name}" eliminada: se eliminaron ${deadTriggers} triggers que la usaban y se cancelaron ${canceledOpportunities} oportunidades en curso.`,
          `Condition "${condition.name}" deleted: ${deadTriggers} triggers using it were deleted and ${canceledOpportunities} ongoing opportunities were canceled.`,
        ),
      );
    } else {
      const result = await revival.run(condition.id);
      setProcessing(null);
      if (!result.ok) return;
      setLastAction(
        t(
          `Condicion "${condition.name}" revivida: queda Inactiva. Sus triggers se reviven aparte, desde Triggers > Eliminados.`,
          `Condition "${condition.name}" revived: it is Inactive. Its triggers are revived separately, from Triggers > Deleted.`,
        ),
      );
    }
    list.refetch();
  };

  const lifecycleError = removal.error ?? revival.error;

  return (
    <section className="stack" aria-labelledby="conditions-title">
      <div className="page__head">
        <h2 id="conditions-title">{t('Condiciones registradas', 'Registered conditions')}</h2>
        <input
          type="search"
          placeholder={t('Buscar condicion', 'Search condition')}
          value={search}
          maxLength={100}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
          }}
          aria-label={t('Buscar condicion', 'Search condition')}
        />
      </div>

      {list.error && <ErrorBanner error={list.error} onRetry={list.refetch} stale={!!list.data} />}
      {lifecycleError && <ErrorBanner error={lifecycleError} />}
      {lastAction && (
        <div className="success-banner" role="status">
          <span>{lastAction}</span>
        </div>
      )}

      <div className="panel" aria-busy={list.isLoading || list.isRefreshing}>
        {list.isLoading ? (
          <p className="empty">{t('Cargando condiciones…', 'Loading conditions…')}</p>
        ) : (
          list.data &&
          (list.data.conditions.length === 0 ? (
            <p className="empty">
              {debouncedSearch
                ? t('No hay condiciones con esta busqueda.', 'No conditions match this search.')
                : t('No hay condiciones.', 'There are no conditions.')}
            </p>
          ) : (
            <>
              <div className="table-wrap">
                <table className="table table--cards">
                  <thead>
                    <tr>
                      <th scope="col">{t('Condicion', 'Condition')}</th>
                      <th scope="col">{t('Tipo', 'Type')}</th>
                      <th scope="col">{t('Proveedor', 'Provider')}</th>
                      <th scope="col">Callback</th>
                      <th scope="col">{t('Cada', 'Every')}</th>
                      <th scope="col">{t('Estado', 'Status')}</th>
                      <th scope="col">{t('Ultima evaluacion', 'Last evaluation')}</th>
                      <th scope="col">{t('Acciones', 'Actions')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {list.data.conditions.map((condition) => (
                      <tr key={condition.id} className="table__row" data-status={condition.tagStatus}>
                        <td className="cell--main">
                          <strong>{condition.name}</strong>
                          {condition.tag && <div className="muted small">{condition.tag}</div>}
                          {condition.description && <div className="muted small">{condition.description}</div>}
                        </td>
                        <td data-label={t('Tipo', 'Type')}>{condition.nameTypeCondition || '—'}</td>
                        <td data-label={t('Proveedor', 'Provider')}>{condition.nameProvider || '—'}</td>
                        <td data-label="Callback">
                          {condition.isWebhookOnly ? (
                            condition.idWebhook ? (
                              <>
                                <span className="copy-row" title={t('ID del webhook', 'Webhook ID')}>
                                  <code className="small">{condition.idWebhook}</code>
                                  <CopyButton text={condition.idWebhook} />
                                </span>
                                <ConditionPineCode pineCode={condition.pineCode} />
                              </>
                            ) : (
                              '—'
                            )
                          ) : (
                            <>
                              <code className="small">{condition.callbackFunction}</code>
                              <CallbackParametersList parameters={condition.parametersCallback} />
                            </>
                          )}
                        </td>
                        <td data-label={t('Cada', 'Every')}>{conditionInterval(condition)}</td>
                        <td data-label={t('Estado', 'Status')}>
                          <StatusBadge tag={condition.tagStatus} label={condition.status || condition.tagStatus} />
                        </td>
                        <td data-label={t('Ultima evaluacion', 'Last evaluation')}>{formatDateTime(condition.lastExecutedAt)}</td>
                        <td data-label={t('Acciones', 'Actions')}>
                          <LifecycleButtons
                            tagStatus={condition.tagStatus}
                            pendingAction={processing?.id === condition.id ? processing.action : null}
                            disabled={processing !== null}
                            onAction={(action) => handleLifecycle(condition, action)}
                            deleteWarning={t(
                              'Tambien se eliminan los triggers que la usan y se cancelan sus oportunidades en curso.',
                              'The triggers using it are deleted too and their ongoing opportunities are canceled.',
                            )}
                            reviveHint={t(
                              'Vuelve a Inactiva; sus triggers se reviven aparte',
                              'Becomes Inactive; its triggers are revived separately',
                            )}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination
                page={page}
                limit={limit}
                total={list.data.page}
                onPageChange={setPage}
                onLimitChange={(next) => {
                  setLimit(next);
                  setPage(1);
                }}
              />
            </>
          ))
        )}
      </div>
    </section>
  );
}
