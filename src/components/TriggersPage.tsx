import { useCallback, useState } from 'react';
import { deleteTrigger, listTriggers, reviveTrigger } from '../api/triggers';
import { useApiMutation } from '../hooks/useApiMutation';
import { useApiQuery } from '../hooks/useApiQuery';
import { TriggerStatusTag, type Trigger } from '../models/trigger';
import { ErrorBanner } from './ErrorBanner';
import { Filters, type FilterValues } from './Filters';
import { LifecycleButtons, type LifecycleAction } from './LifecycleButtons';
import { Pagination } from './Pagination';
import { TriggerEdit } from './TriggerEdit';
import { TriggersTable } from './TriggersTable';
import { t, type Localized } from '../i18n/language';

const DEFAULT_LIMIT = 10;

// Activos (sin tagStatus) o eliminados (STATUS-DEAD se acepta sin showReferences para poder revivirlos)
type ViewTag = typeof TriggerStatusTag.Active | typeof TriggerStatusTag.Dead;
const VIEWS: { tag: ViewTag; label: Localized }[] = [
  { tag: TriggerStatusTag.Active, label: { es: 'Activos', en: 'Active' } },
  { tag: TriggerStatusTag.Dead, label: { es: 'Eliminados', en: 'Deleted' } },
];
const EMPTY_FILTERS: FilterValues = { search: '', startDate: '', endDate: '' };

export function TriggersPage() {
  const [filters, setFilters] = useState<FilterValues>(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(DEFAULT_LIMIT);
  // El listado se conserva mientras se edita para volver a la misma pagina y filtros
  const [editing, setEditing] = useState<Trigger | null>(null);
  const [view, setView] = useState<ViewTag>(TriggerStatusTag.Active);
  const deadView = view === TriggerStatusTag.Dead;
  const removal = useApiMutation(deleteTrigger);
  const revival = useApiMutation(reviveTrigger);
  const [processing, setProcessing] = useState<{ id: string; action: LifecycleAction } | null>(null);
  const [lastAction, setLastAction] = useState<string | null>(null);

  const invalidRange = filters.startDate !== '' && filters.endDate !== '' && filters.startDate > filters.endDate;
  const dateRange = invalidRange ? {} : { startDate: filters.startDate, endDate: filters.endDate };
  // La busqueda es literal en C-TRD (nombre, tag, descripcion, asset, accion y estado): se envia tal cual
  const search = filters.search.trim();

  const list = useApiQuery(
    // Solo los activos; las versiones anteriores se ven en el detalle de versiones de cada trigger
    (signal) =>
      listTriggers(
        { limit, page, search, ...dateRange, ...(deadView ? { tagStatus: TriggerStatusTag.Dead } : {}) },
        signal,
      ),
    [limit, page, search, dateRange.startDate, dateRange.endDate, deadView],
  );

  const handleLifecycle = async (trigger: Trigger, action: LifecycleAction) => {
    removal.reset();
    revival.reset();
    setLastAction(null);
    setProcessing({ id: trigger.id, action });
    if (action === 'delete') {
      const result = await removal.run(trigger.id);
      setProcessing(null);
      if (!result.ok) return;
      const canceled = result.data.canceledOpportunities;
      setLastAction(
        t(
          `Trigger "${trigger.name}" eliminado: el webhook ya no lo dispara y se cancelaron ${canceled} oportunidades en curso.`,
          `Trigger "${trigger.name}" deleted: the webhook no longer fires it and ${canceled} ongoing opportunities were canceled.`,
        ),
      );
    } else {
      const result = await revival.run(trigger.id);
      setProcessing(null);
      if (!result.ok) return;
      setLastAction(
        t(
          `Trigger "${trigger.name}" revivido: queda Activo y el webhook lo dispara de nuevo.`,
          `Trigger "${trigger.name}" revived: it is Active again and the webhook fires it.`,
        ),
      );
    }
    list.refetch();
  };

  const lifecycleError = removal.error ?? revival.error;

  const handleFilters = useCallback((next: FilterValues) => {
    setFilters(next);
    setPage(1);
  }, []);

  if (editing) {
    return (
      <main className="page page--narrow">
        <div className="page__head">
          <div>
            <h1>{t('Editar trigger', 'Edit trigger')}</h1>
            <p className="muted small">
              {editing.name} · <code>{editing.tag}</code>
            </p>
          </div>
        </div>
        <TriggerEdit
          trigger={editing}
          onClose={(updated) => {
            setEditing(null);
            if (updated) list.refetch();
          }}
        />
      </main>
    );
  }

  return (
    <main className="page">
      <div className="page__head">
        <div>
          <h1>Triggers</h1>
          <p className="muted small">
            {deadView
              ? t(
                  'Triggers eliminados: el webhook no los dispara. Revivir uno lo deja Activo si sus condiciones estan vivas y aprobadas.',
                  'Deleted triggers: the webhook does not fire them. Reviving one makes it Active if its conditions are alive and approved.',
                )
              : t(
                  'Triggers activos. Despliega uno para ver su detalle, sus versiones, editarlo o eliminarlo.',
                  'Active triggers. Expand one to see its details and versions, or to edit or delete it.',
                )}
          </p>
        </div>
        <div className="form-actions">
          <span className="segmented" role="group" aria-label={t('Estado', 'Status')}>
            {VIEWS.map((item) => (
              <button
                key={item.tag}
                type="button"
                className="button"
                aria-pressed={view === item.tag}
                onClick={() => {
                  setView(item.tag);
                  setPage(1);
                  setLastAction(null);
                }}
              >
                {t(item.label)}
              </button>
            ))}
          </span>
          <button type="button" className="button" onClick={list.refetch} disabled={list.isLoading || list.isRefreshing}>
            {list.isRefreshing ? t('Actualizando…', 'Refreshing…') : t('Actualizar', 'Refresh')}
          </button>
          <a className="button button--primary" href="#/triggers/nuevo">
            {t('Nuevo trigger', 'New trigger')}
          </a>
        </div>
      </div>

      <Filters value={filters} onChange={handleFilters} placeholder={t('Nombre, tag, descripcion, asset, accion o estado', 'Name, tag, description, asset, action or status')} />

      {list.error && <ErrorBanner error={list.error} onRetry={list.refetch} stale={!!list.data} />}
      {lifecycleError && <ErrorBanner error={lifecycleError} />}
      {lastAction && (
        <div className="success-banner" role="status">
          <span>{lastAction}</span>
        </div>
      )}

      <section className="panel" aria-busy={list.isLoading || list.isRefreshing}>
        {list.isLoading ? (
          <p className="empty">{t('Cargando triggers…', 'Loading triggers…')}</p>
        ) : (
          list.data && (
            <>
              <TriggersTable
                triggers={list.data.triggers}
                onEdit={setEditing}
                emptyMessage={
                  deadView
                    ? t('No hay triggers eliminados con estos filtros.', 'No deleted triggers match these filters.')
                    : undefined
                }
                detailActions={(trigger) => (
                  <LifecycleButtons
                    tagStatus={trigger.tagStatus}
                    pendingAction={processing?.id === trigger.id ? processing.action : null}
                    disabled={processing !== null}
                    onAction={(action) => handleLifecycle(trigger, action)}
                    deleteWarning={t(
                      'Se cancelan sus oportunidades en curso y el webhook deja de dispararlo.',
                      'Its ongoing opportunities are canceled and the webhook stops firing it.',
                    )}
                    reviveHint={t(
                      'Vuelve a Activo; sus condiciones deben estar vivas y aprobadas',
                      'Becomes Active again; its conditions must be alive and approved',
                    )}
                  />
                )}
              />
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
          )
        )}
      </section>
    </main>
  );
}
