import { Fragment, useState } from 'react';
import { ConditionStatusTag, conditionsAlwaysMet, type Opportunity } from '../models/opportunity';
import { formatDateTime, formatPrice, formatTimeLeft } from '../utils/format';
import { OpportunityDetail } from './OpportunityDetail';
import { StatusBadge } from './StatusBadge';
import { t } from '../i18n/language';

interface OpportunitiesTableProps {
  opportunities: Opportunity[];
}

const COLUMN_COUNT = 8;

function conditionsMet(opportunity: Opportunity): string {
  const conditions = opportunity.conditions ?? [];
  if (conditions.length === 0) return '—';
  // Una condicion cumplida queda en STATUS-ACTIVE (cronjobs/check_conditions.go)
  const met = conditions.filter((condition) => condition.tagStatus === ConditionStatusTag.Active).length;
  return `${met}/${conditions.length}`;
}

// Iconos de las columnas (trazos de 16x16, color en .column-icon)
const COLUMN_ICONS = {
  asset: (
    <>
      <circle cx="8" cy="8" r="6" />
      <path d="M8 4.5 V11.5 M10 6 H7 A1 1 0 0 0 7 8 H9 A1 1 0 0 1 9 10 H6" />
    </>
  ),
  action: <path d="M5 13 V3 M2.5 5.5 L5 3 L7.5 5.5 M11 3 V13 M8.5 10.5 L11 13 L13.5 10.5" />,
  status: (
    <>
      <circle cx="8" cy="8" r="6" />
      <circle cx="8" cy="8" r="2" />
    </>
  ),
  conditions: <path d="M2 4 L3.5 5.5 L6 3 M2 11 L3.5 12.5 L6 10 M8.5 4.5 H14 M8.5 11.5 H14" />,
  price: (
    <>
      <path d="M2.5 2.5 H8 L13.5 8 L8 13.5 L2.5 8 Z" />
      <circle cx="5.5" cy="5.5" r="1" />
    </>
  ),
  created: <path d="M2.5 4 H13.5 V13.5 H2.5 Z M2.5 7 H13.5 M5.5 2.5 V5 M10.5 2.5 V5" />,
  expires: (
    <>
      <circle cx="8" cy="8" r="6" />
      <path d="M8 4.5 V8 L10.5 9.5" />
    </>
  ),
} as const;

function ColumnLabel({ icon, label }: { icon: keyof typeof COLUMN_ICONS; label: string }) {
  return (
    <span className="column-label">
      <svg className="column-icon" viewBox="0 0 16 16" aria-hidden="true">
        {COLUMN_ICONS[icon]}
      </svg>
      {label}
    </span>
  );
}

// Chevron que gira al abrir la fila (estilos en .row-chevron)
function Chevron() {
  return (
    <svg className="row-chevron" viewBox="0 0 12 12" aria-hidden="true">
      <path d="M4.5 3 L7.5 6 L4.5 9" />
    </svg>
  );
}

export function OpportunitiesTable({ opportunities }: OpportunitiesTableProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  if (opportunities.length === 0) {
    return (
      <div className="empty">
        <p>{t('No hay oportunidades con estos filtros.', 'No opportunities match these filters.')}</p>
        <p className="tagline">{t('Las buenas oportunidades toman tiempo en crecer.', 'Good opportunities take time to grow.')}</p>
      </div>
    );
  }

  return (
    <div className="table-wrap">
      <table className="table table--cards table--opportunities">
        <thead>
          <tr>
            <th scope="col" aria-label={t('Expandir', 'Expand')} />
            <th scope="col">
              <ColumnLabel icon="asset" label={t('Activo', 'Asset')} />
            </th>
            <th scope="col">
              <ColumnLabel icon="action" label={t('Accion', 'Action')} />
            </th>
            <th scope="col">
              <ColumnLabel icon="status" label={t('Estado', 'Status')} />
            </th>
            <th scope="col">
              <ColumnLabel icon="conditions" label={t('Condiciones', 'Conditions')} />
            </th>
            <th scope="col" className="num">
              <ColumnLabel icon="price" label={t('Precio disparo', 'Trigger price')} />
            </th>
            <th scope="col">
              <ColumnLabel icon="created" label={t('Creada', 'Created')} />
            </th>
            <th scope="col">
              <ColumnLabel icon="expires" label={t('Expira', 'Expires')} />
            </th>
          </tr>
        </thead>
        <tbody>
          {opportunities.map((opportunity) => {
            const expanded = expandedId === opportunity.id;
            const toggle = () => setExpandedId(expanded ? null : opportunity.id);
            return (
              <Fragment key={opportunity.id}>
                {/* Toda la fila abre el detalle; los botones (accesibles por teclado) manejan su propio click */}
                <tr
                  className="table__row table__row--expandable"
                  data-expanded={expanded}
                  data-status={opportunity.tagStatus}
                  onClick={(event) => {
                    if ((event.target as HTMLElement).closest('button, a')) return;
                    toggle();
                  }}
                >
                  <td className="cell--toggle">
                    <button
                      type="button"
                      className="icon-button icon-button--expand"
                      aria-expanded={expanded}
                      aria-label={expanded ? t('Ocultar detalle', 'Hide details') : t('Ver detalle', 'Show details')}
                      onClick={toggle}
                    >
                      <Chevron />
                    </button>
                  </td>
                  <td className="cell--main">
                    <strong>{opportunity.asset || opportunity.tagAsset}</strong>
                    <div className="muted small">{opportunity.tagTrigger}</div>
                  </td>
                  <td data-label={t('Accion', 'Action')}>{opportunity.action || opportunity.tagAction}</td>
                  <td data-label={t('Estado', 'Status')}>
                    <StatusBadge tag={opportunity.tagStatus} label={opportunity.status || opportunity.tagStatus} />
                  </td>
                  <td data-label={t('Condiciones', 'Conditions')}>
                    <button type="button" className="conditions-toggle" aria-expanded={expanded} onClick={toggle}>
                      {/* En Activa/Finalizada siempre seria N/N: solo el boton */}
                      {!conditionsAlwaysMet(opportunity.tagStatus) && (
                        <span className="conditions-toggle__count">{conditionsMet(opportunity)}</span>
                      )}
                      <span>{expanded ? t('Ocultar', 'Hide') : t('Ver condiciones', 'View conditions')}</span>
                      <Chevron />
                    </button>
                  </td>
                  <td className="num" data-label={t('Precio disparo', 'Trigger price')}>{formatPrice(opportunity.priceTriggered)}</td>
                  <td data-label={t('Creada', 'Created')}>{formatDateTime(opportunity.createdDate)}</td>
                  <td data-label={t('Expira', 'Expires')} title={formatDateTime(opportunity.expirationDate)}>{formatTimeLeft(opportunity.expirationDate)}</td>
                </tr>
                {expanded && (
                  <tr className="table__detail" data-status={opportunity.tagStatus}>
                    <td colSpan={COLUMN_COUNT}>
                      <OpportunityDetail opportunity={opportunity} />
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
