import { Fragment, useState } from 'react';
import { listAgentProposals, reviewAgentProposal } from '../api/agents';
import { useApiMutation } from '../hooks/useApiMutation';
import { useApiQuery } from '../hooks/useApiQuery';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import {
  AGENT_PROPOSAL_STATUSES,
  AGENT_PROPOSAL_TYPES,
  AgentProposalStatusTag,
  ReviewDecision,
  agentFeaturePayload,
  agentRoleLabel,
  type AgentFeaturePayload,
  type AgentProposal,
} from '../models/agent';
import { formatDateTime } from '../utils/format';
import { proposalMarkdown } from '../utils/proposalText';
import { CopyButton } from './CopyButton';
import { ErrorBanner } from './ErrorBanner';
import { Pagination } from './Pagination';
import { ReviewButtons } from './ReviewButtons';
import { StatusBadge } from './StatusBadge';
import { t } from '../i18n/language';

const DEFAULT_LIMIT = 10;
const COLUMN_COUNT = 6;

interface ReviewingState {
  id: string;
  decision: ReviewDecision;
}

// Tipo en el idioma de la interfaz; uno desconocido muestra el nombre que manda C-TRD
function proposalTypeLabel(proposal: AgentProposal): string {
  const known = AGENT_PROPOSAL_TYPES.find((item) => item.tag === proposal.tagType);
  return known ? t(known.label) : proposal.type || proposal.tagType;
}

// Payload de una propuesta FEATURE en texto: que cambia, para que sirve y que hay que hacer. Lo escribe un agente que
// lee la web, por eso se muestra solo como texto plano
function FeatureDetail({ feature }: { feature: AgentFeaturePayload }) {
  return (
    <>
      <div className="detail__grid">
        <div>
          <h4>{t('Que cambia', 'What changes')}</h4>
          <p className="thesis-text">{feature.description}</p>
        </div>
        {feature.benefit && (
          <div>
            <h4>{t('Beneficio', 'Benefit')}</h4>
            <p className="thesis-text">{feature.benefit}</p>
          </div>
        )}
        {feature.work && (
          <div>
            <h4>{t('Trabajo despues de aprobarla', 'Work after approving it')}</h4>
            <p className="thesis-text">{feature.work}</p>
          </div>
        )}
      </div>

      {feature.values.length > 0 && (
        <div>
          <h4>
            {t('Valores nuevos', 'New values')} ({feature.values.length})
          </h4>
          <p className="muted small">
            {t('API', 'API')} <code>{feature.api || '—'}</code> · {t('parametro', 'parameter')}{' '}
            <code>{feature.parameter || '—'}</code>
          </p>
          <dl className="kv kv--wide">
            {feature.values.map((item, index) => (
              <Fragment key={index}>
                <dt>
                  <code>{item.value}</code>
                </dt>
                <dd className="thesis-text">{item.meaning || '—'}</dd>
              </Fragment>
            ))}
          </dl>
        </div>
      )}

      {feature.technicalNotes && (
        <div>
          <h4>{t('Notas tecnicas', 'Technical notes')}</h4>
          <p className="thesis-text">{feature.technicalNotes}</p>
        </div>
      )}
    </>
  );
}

function ProposalDetail({ proposal }: { proposal: AgentProposal }) {
  const evidence = proposal.evidence ?? [];
  const payload = proposal.payload && Object.keys(proposal.payload).length > 0 ? proposal.payload : null;
  const feature = agentFeaturePayload(proposal);
  const payloadText = payload ? JSON.stringify(payload, null, 2) : '';

  return (
    <div className="detail">
      <div className="copy-row">
        <CopyButton
          text={proposalMarkdown(proposal)}
          label={t('Copiar propuesta', 'Copy proposal')}
          copiedLabel={t('Propuesta copiada', 'Proposal copied')}
        />
        <span className="muted small">
          {t(
            'En Markdown, para pegarla en Claude o en otro sistema.',
            'As Markdown, to paste it into Claude or another system.',
          )}
        </span>
      </div>

      {feature && <FeatureDetail feature={feature} />}

      <div className="detail__grid">
        <div>
          <h4>{t('Por que se propone', 'Why it is proposed')}</h4>
          <p className="thesis-text">{proposal.rationale || '—'}</p>
        </div>
        <div>
          <h4>{t('Datos', 'Data')}</h4>
          <dl className="kv">
            <dt>{t('Propuesta por', 'Proposed by')}</dt>
            <dd>{proposal.proposedBy ? agentRoleLabel(proposal.proposedBy) : '—'}</dd>
            <dt>{t('Creada', 'Created')}</dt>
            <dd>{formatDateTime(proposal.createdDate)}</dd>
            {proposal.idCondition && (
              <>
                <dt>{t('Condicion', 'Condition')}</dt>
                <dd>
                  <code className="small">{proposal.idCondition}</code>
                </dd>
              </>
            )}
          </dl>
        </div>
        {(proposal.reviewComment || proposal.reviewedAt) && (
          <div>
            <h4>{t('Revision', 'Review')}</h4>
            <dl className="kv">
              <dt>{t('Fecha', 'Date')}</dt>
              <dd>{formatDateTime(proposal.reviewedAt)}</dd>
              <dt>{t('Motivo', 'Reason')}</dt>
              <dd className="thesis-text">{proposal.reviewComment || '—'}</dd>
            </dl>
          </div>
        )}
      </div>

      <h4>
        {t('Evidencia', 'Evidence')} ({evidence.length})
      </h4>
      {evidence.length === 0 ? (
        <p className="muted">{t('Sin evidencia.', 'No evidence.')}</p>
      ) : (
        <ul className="gap-list">
          {evidence.map((item, index) => (
            <li key={index} className="thesis-text">
              {item}
            </li>
          ))}
        </ul>
      )}

      {feature ? (
        <details className="rationale">
          <summary>{t('Detalle original (payload)', 'Original detail (payload)')}</summary>
          <div className="copy-row">
            <CopyButton text={payloadText} />
          </div>
          <pre className="code-block">{payloadText}</pre>
        </details>
      ) : (
        <>
          <h4>{t('Detalle (payload)', 'Detail (payload)')}</h4>
          {payload ? (
            <>
              <div className="copy-row">
                <CopyButton text={payloadText} />
              </div>
              <pre className="code-block">{payloadText}</pre>
            </>
          ) : (
            <p className="muted">{t('Sin detalle.', 'No detail.')}</p>
          )}
        </>
      )}

      {proposal.spec && (
        <>
          <h4>{t('Especificacion tecnica (CTO)', 'Technical spec (CTO)')}</h4>
          <div className="copy-row">
            <CopyButton text={proposal.spec} />
          </div>
          <pre className="code-block">{proposal.spec}</pre>
        </>
      )}

      <p className="tracking copy-row">
        ID {proposal.id}
        <CopyButton text={proposal.id} />
      </p>
    </div>
  );
}

// Propuestas de la empresa de agentes que no son tesis (asset nuevo, ajustar o retirar una condicion, callback,
// feature), las mas recientes primero. El super usuario las aprueba o las rechaza con motivo; aprobar solo cambia el
// status, nada se ejecuta
export function AgentProposalsPage() {
  const [tagStatus, setTagStatus] = useState<string>(AgentProposalStatusTag.Pending);
  const [tagType, setTagType] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(DEFAULT_LIMIT);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const debouncedSearch = useDebouncedValue(search.trim());

  const list = useApiQuery(
    (signal) => listAgentProposals({ limit, page, search: debouncedSearch, tagType, tagStatus }, signal),
    [limit, page, debouncedSearch, tagType, tagStatus],
  );

  const review = useApiMutation(reviewAgentProposal);
  const [reviewing, setReviewing] = useState<ReviewingState | null>(null);
  const [lastReview, setLastReview] = useState<string | null>(null);

  const handleReview = async (proposal: AgentProposal, decision: ReviewDecision, comment?: string) => {
    setLastReview(null);
    setReviewing({ id: proposal.id, decision });
    const result = await review.run({ idProposal: proposal.id, decision, comment });
    setReviewing(null);
    if (result.ok) {
      setLastReview(
        decision === ReviewDecision.Approve
          ? t(
              `Propuesta "${proposal.title}" aprobada. No se ejecuto nada: implementarla sigue siendo manual.`,
              `Proposal "${proposal.title}" approved. Nothing was executed: implementing it is still manual.`,
            )
          : t(
              `Propuesta "${proposal.title}" rechazada. Los agentes leeran el motivo.`,
              `Proposal "${proposal.title}" rejected. The agents will read the reason.`,
            ),
      );
      list.refetch();
    }
  };

  return (
    <main className="page">
      <div className="page__head">
        <div>
          <h1>{t('Propuestas de agentes', 'Agent proposals')}</h1>
          <p className="muted small">
            {t(
              'Ideas de la empresa de agentes que no son tesis: assets nuevos, ajustar o retirar condiciones, callbacks y features. Rechazar exige un motivo, que los agentes leen.',
              'Ideas from the agents company that are not theses: new assets, adjusting or retiring conditions, callbacks and features. Rejecting requires a reason, which the agents read.',
            )}
          </p>
        </div>
        <div className="form-actions">
          <button type="button" className="button" onClick={list.refetch} disabled={list.isLoading || list.isRefreshing}>
            {list.isRefreshing ? t('Actualizando…', 'Refreshing…') : t('Actualizar', 'Refresh')}
          </button>
          <a className="button" href="#/agentes/empresa">
            {t('Empresa de agentes', 'Agents company')}
          </a>
        </div>
      </div>

      <p className="notice">
        {t(
          'Aprobar una propuesta solo cambia su estado: no crea assets, no modifica condiciones ni ejecuta codigo.',
          'Approving a proposal only changes its status: it does not create assets, modify conditions or run code.',
        )}
      </p>

      {lastReview && (
        <div className="success-banner" role="status">
          <span>{lastReview}</span>
        </div>
      )}

      <div className="filters">
        <label className="field">
          <span>{t('Estado', 'Status')}</span>
          <select
            value={tagStatus}
            onChange={(event) => {
              setTagStatus(event.target.value);
              setPage(1);
            }}
          >
            <option value="">{t('Todos', 'All')}</option>
            {AGENT_PROPOSAL_STATUSES.map((status) => (
              <option key={status.tag} value={status.tag}>
                {t(status.label)}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>{t('Tipo', 'Type')}</span>
          <select
            value={tagType}
            onChange={(event) => {
              setTagType(event.target.value);
              setPage(1);
            }}
          >
            <option value="">{t('Todos', 'All')}</option>
            {AGENT_PROPOSAL_TYPES.map((type) => (
              <option key={type.tag} value={type.tag}>
                {t(type.label)}
              </option>
            ))}
          </select>
        </label>
        <label className="field field--grow">
          <span>{t('Buscar', 'Search')}</span>
          <input
            type="search"
            placeholder={t('Titulo o motivo', 'Title or rationale')}
            value={search}
            maxLength={100}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
          />
        </label>
      </div>

      {list.error && <ErrorBanner error={list.error} onRetry={list.refetch} stale={!!list.data} />}
      {review.error && <ErrorBanner error={review.error} />}

      <section className="panel" aria-busy={list.isLoading || list.isRefreshing}>
        {list.isLoading ? (
          <p className="empty">{t('Cargando propuestas…', 'Loading proposals…')}</p>
        ) : (
          list.data &&
          (list.data.proposals.length === 0 ? (
            <p className="empty">{t('No hay propuestas con estos filtros.', 'No proposals match these filters.')}</p>
          ) : (
            <>
              <div className="table-wrap">
                <table className="table table--cards">
                  <thead>
                    <tr>
                      <th scope="col" aria-label={t('Expandir', 'Expand')} />
                      <th scope="col">{t('Propuesta', 'Proposal')}</th>
                      <th scope="col">{t('Tipo', 'Type')}</th>
                      <th scope="col">{t('Estado', 'Status')}</th>
                      <th scope="col">{t('Creada', 'Created')}</th>
                      <th scope="col" aria-label={t('Acciones', 'Actions')} />
                    </tr>
                  </thead>
                  <tbody>
                    {list.data.proposals.map((proposal) => {
                      const expanded = expandedId === proposal.id;
                      const pending = proposal.tagStatus === AgentProposalStatusTag.Pending;
                      return (
                        <Fragment key={proposal.id}>
                          <tr className="table__row" data-status={proposal.tagStatus} data-expanded={expanded}>
                            <td className="cell--toggle">
                              <button
                                type="button"
                                className="icon-button"
                                aria-expanded={expanded}
                                aria-label={
                                  expanded ? t('Ocultar detalle', 'Hide details') : t('Ver detalle', 'Show details')
                                }
                                onClick={() => setExpandedId(expanded ? null : proposal.id)}
                              >
                                {expanded ? '▾' : '▸'}
                              </button>
                            </td>
                            <td className="cell--main">
                              {proposal.proposedBy && (
                                <span className="role-badge">{agentRoleLabel(proposal.proposedBy)}</span>
                              )}
                              <strong>{proposal.title}</strong>
                              <div className="thesis-text thesis-text--clamp muted small">{proposal.rationale}</div>
                            </td>
                            <td data-label={t('Tipo', 'Type')}>{proposalTypeLabel(proposal)}</td>
                            <td data-label={t('Estado', 'Status')}>
                              <StatusBadge tag={proposal.tagStatus} label={proposal.status || proposal.tagStatus} />
                            </td>
                            <td data-label={t('Creada', 'Created')}>{formatDateTime(proposal.createdDate)}</td>
                            <td className="cell--actions">
                              {pending && (
                                <ReviewButtons
                                  pendingDecision={reviewing?.id === proposal.id ? reviewing.decision : null}
                                  disabled={reviewing !== null}
                                  approveHint={t(
                                    'Solo cambia el estado a Aprobada; no se ejecuta nada.',
                                    'Only changes the status to Approved; nothing is executed.',
                                  )}
                                  onDecision={(decision, comment) => void handleReview(proposal, decision, comment)}
                                />
                              )}
                            </td>
                          </tr>
                          {expanded && (
                            <tr className="table__detail" data-status={proposal.tagStatus}>
                              <td colSpan={COLUMN_COUNT}>
                                <ProposalDetail proposal={proposal} />
                              </td>
                            </tr>
                          )}
                        </Fragment>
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
                onLimitChange={(next) => {
                  setLimit(next);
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
