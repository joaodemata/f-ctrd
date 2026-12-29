import { Fragment, useState } from 'react';
import { listAgentCompanyRuns } from '../api/agents';
import { useApiQuery } from '../hooks/useApiQuery';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import {
  AGENT_COMPANY_RUN_STATUSES,
  AgentRunStatusTag,
  agentIdeaConfidenceLabel,
  agentIdeaKindLabel,
  agentRoleLabel,
  type AgentCompanyIdea,
  type AgentCompanyRun,
} from '../models/agent';
import { formatDateTime } from '../utils/format';
import { AgentStepItem, runDuration } from './AgentStepItem';
import { CopyButton } from './CopyButton';
import { ErrorBanner } from './ErrorBanner';
import { Pagination } from './Pagination';
import { StatusBadge } from './StatusBadge';
import { t } from '../i18n/language';

const DEFAULT_LIMIT = 10;
const COLUMN_COUNT = 5;

// El memo, las ideas, los errores y las salidas los escriben agentes que leen la web: en toda la pagina van como texto
// plano, sin HTML, Markdown ni enlaces

// "1 tesis", "2 propuestas": cantidad con su nombre en singular o plural
function countLabel(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

const thesesLabel = (count: number) => countLabel(count, t('tesis', 'thesis'), t('tesis', 'theses'));
const proposalsLabel = (count: number) =>
  countLabel(count, t('propuesta', 'proposal'), t('propuestas', 'proposals'));
const errorsLabel = (count: number) => countLabel(count, t('error', 'error'), t('errores', 'errors'));

// Ideas por analista, en el orden en que las recibio el CEO
function groupByRole(ideas: readonly AgentCompanyIdea[]): [string, AgentCompanyIdea[]][] {
  const groups = new Map<string, AgentCompanyIdea[]>();
  for (const idea of ideas) {
    const group = groups.get(idea.role);
    if (group) group.push(idea);
    else groups.set(idea.role, [idea]);
  }
  return [...groups];
}

interface IdeaItemProps {
  idea: AgentCompanyIdea;
  decided: boolean; // false en una corrida fallida: el CEO no decidio nada
  discardReason: string | undefined; // undefined si no se descarto
}

function IdeaItem({ idea, decided, discardReason }: IdeaItemProps) {
  const decision = !decided ? 'none' : discardReason === undefined ? 'chosen' : 'discarded';

  return (
    <li className="run-step company-idea" data-decision={decision}>
      <div className="run-step__head">
        <strong className="company-idea__title">{idea.title}</strong>
        <span className="muted small">
          {agentIdeaKindLabel(idea.kind)} · {agentIdeaConfidenceLabel(idea.confidence)}
        </span>
        {decision !== 'none' && (
          <span className="run-step__result company-idea__decision">
            {decision === 'chosen' ? t('Elegida por el CEO', 'Chosen by the CEO') : t('Descartada', 'Discarded')}
          </span>
        )}
      </div>
      {decision === 'discarded' && (
        <p className="thesis-text company-idea__text">
          <strong>{t('Motivo:', 'Reason:')}</strong> {discardReason || '—'}
        </p>
      )}
      {idea.rationale && (
        <details className="rationale">
          <summary>{t('Por que la propone', 'Why it is proposed')}</summary>
          <p className="thesis-text">{idea.rationale}</p>
        </details>
      )}
    </li>
  );
}

function CompanyRunDetail({ run }: { run: AgentCompanyRun }) {
  const succeeded = run.tagStatus === AgentRunStatusTag.Success;
  const ideas = run.ideas ?? [];
  const errors = run.errors ?? [];
  const steps = run.steps ?? [];
  const discardReasons = new Map((run.discarded ?? []).map((item) => [item.ideaId, item.reason]));

  return (
    <div className="detail">
      <div>
        <h4>{t('Memo del CEO', 'CEO memo')}</h4>
        {run.memo ? (
          <p className="thesis-text company-memo">{run.memo}</p>
        ) : (
          <p className="muted">
            {succeeded
              ? t('La corrida no trae memo.', 'The run has no memo.')
              : t(
                  'No hay memo: la corrida fallo antes de que el CEO diera una salida valida, asi que no se eligio ninguna idea ni se crearon tesis o propuestas.',
                  'There is no memo: the run failed before the CEO gave a valid output, so no idea was chosen and no theses or proposals were created.',
                )}
          </p>
        )}
      </div>

      {errors.length > 0 && (
        <div className="error-banner" role="alert">
          <div>
            <strong>
              {t('Errores de la corrida', 'Run errors')} ({errors.length})
            </strong>
            <ul className="company-errors">
              {errors.map((error, index) => (
                <li key={index} className="run-error">
                  {error}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      <div className="detail__grid">
        <div>
          <h4>{t('Resultado', 'Result')}</h4>
          <dl className="kv">
            <dt>{t('Tesis creadas', 'Theses created')}</dt>
            <dd>
              {run.idTheses?.length ?? 0} · <a href="#/agentes/tesis">{t('Ver tesis', 'See theses')}</a>
            </dd>
            <dt>{t('Propuestas creadas', 'Proposals created')}</dt>
            <dd>
              {run.idProposals?.length ?? 0} ·{' '}
              <a href="#/agentes/propuestas">{t('Ver propuestas', 'See proposals')}</a>
            </dd>
          </dl>
        </div>
        <div>
          <h4>{t('Fechas', 'Dates')}</h4>
          <dl className="kv">
            <dt>{t('Inicio', 'Start')}</dt>
            <dd>{formatDateTime(run.startedAt)}</dd>
            <dt>{t('Fin', 'End')}</dt>
            <dd>{formatDateTime(run.finishedAt)}</dd>
          </dl>
        </div>
      </div>

      <h4>
        {t('Ideas de los analistas', 'Analyst ideas')} ({ideas.length})
      </h4>
      {ideas.length === 0 ? (
        <p className="muted">{t('Los analistas no propusieron ideas.', 'The analysts proposed no ideas.')}</p>
      ) : (
        <>
          {!succeeded && (
            <p className="muted small">
              {t('La corrida fallo: el CEO no decidio sobre estas ideas.', 'The run failed: the CEO made no decision on these ideas.')}
            </p>
          )}
          {groupByRole(ideas).map(([role, group]) => (
            <section key={role} className="company-ideas">
              <h5>
                {agentRoleLabel(role)} ({group.length})
              </h5>
              <ul className="run-steps">
                {group.map((idea) => (
                  <IdeaItem
                    key={idea.ideaId}
                    idea={idea}
                    decided={succeeded}
                    discardReason={discardReasons.get(idea.ideaId)}
                  />
                ))}
              </ul>
            </section>
          ))}
        </>
      )}

      {steps.length === 0 ? (
        <p className="muted">{t('La corrida no registro pasos.', 'The run recorded no steps.')}</p>
      ) : (
        <details className="company-steps">
          <summary>
            {t('Pasos de los agentes', 'Agent steps')} ({steps.length})
          </summary>
          <ol className="run-steps">
            {steps.map((step, index) => (
              <AgentStepItem key={index} step={step} />
            ))}
          </ol>
        </details>
      )}

      <p className="tracking copy-row">
        ID {run.id}
        <CopyButton text={run.id} />
      </p>
    </div>
  );
}

// Corridas semanales de la empresa de agentes, las mas recientes primero: el memo del CEO, las ideas de los analistas y
// lo que se eligio. Se registran ya terminadas, por eso no hay corridas en ejecucion
export function AgentCompanyRunsPage() {
  const [tagStatus, setTagStatus] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(DEFAULT_LIMIT);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const debouncedSearch = useDebouncedValue(search.trim());
  const hasFilters = tagStatus !== '' || debouncedSearch !== '';

  const list = useApiQuery(
    (signal) => listAgentCompanyRuns({ limit, page, search: debouncedSearch, tagStatus }, signal),
    [limit, page, debouncedSearch, tagStatus],
  );

  return (
    <main className="page">
      <div className="page__head">
        <div>
          <h1>{t('Empresa de agentes', 'Agents company')}</h1>
          <p className="muted small">
            {t(
              'Cada jueves en la noche, antes de la cola de tesis, tres analistas proponen ideas y un CEO elige tesis y propuestas y escribe un memo. Tambien puedes pedir una corrida o dejarle instrucciones en ',
              'Every Thursday night, before the thesis queue, three analysts propose ideas and a CEO picks theses and proposals and writes a memo. You can also request a run or leave it instructions in ',
            )}
            <a href="#/agentes/demanda">{t('Corridas a demanda', 'On-demand runs')}</a>.
          </p>
        </div>
        <div className="form-actions">
          <button type="button" className="button" onClick={list.refetch} disabled={list.isLoading || list.isRefreshing}>
            {list.isRefreshing ? t('Actualizando…', 'Refreshing…') : t('Actualizar', 'Refresh')}
          </button>
          <a className="button" href="#/agentes/tesis">
            {t('Ver tesis', 'See theses')}
          </a>
          <a className="button" href="#/agentes/propuestas">
            {t('Ver propuestas', 'See proposals')}
          </a>
        </div>
      </div>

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
            {AGENT_COMPANY_RUN_STATUSES.map((status) => (
              <option key={status.tag} value={status.tag}>
                {t(status.label)}
              </option>
            ))}
          </select>
        </label>
        <label className="field field--grow">
          <span>{t('Buscar', 'Search')}</span>
          <input
            type="search"
            placeholder={t('Texto del memo', 'Memo text')}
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

      <section className="panel" aria-busy={list.isLoading || list.isRefreshing}>
        {list.isLoading ? (
          <p className="empty">{t('Cargando corridas…', 'Loading runs…')}</p>
        ) : (
          list.data &&
          (list.data.companyRuns.length === 0 ? (
            <p className="empty">
              {hasFilters
                ? t('No hay corridas con estos filtros.', 'No runs match these filters.')
                : t(
                    'Todavia no hay corridas de la empresa de agentes. La proxima es el jueves en la noche o cuando pidas una a demanda.',
                    'There are no agents company runs yet. The next one is on Thursday night or when you request one on demand.',
                  )}
            </p>
          ) : (
            <>
              <div className="table-wrap">
                <table className="table table--cards">
                  <thead>
                    <tr>
                      <th scope="col" aria-label={t('Expandir', 'Expand')} />
                      <th scope="col">Memo</th>
                      <th scope="col">{t('Estado', 'Status')}</th>
                      <th scope="col">{t('Inicio', 'Start')}</th>
                      <th scope="col">{t('Resultado', 'Result')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {list.data.companyRuns.map((run) => {
                      const expanded = expandedId === run.id;
                      const errorCount = run.errors?.length ?? 0;
                      const duration = runDuration(run);
                      return (
                        <Fragment key={run.id}>
                          <tr className="table__row" data-status={run.tagStatus} data-expanded={expanded}>
                            <td className="cell--toggle">
                              <button
                                type="button"
                                className="icon-button"
                                aria-expanded={expanded}
                                aria-label={expanded ? t('Ocultar detalle', 'Hide details') : t('Ver detalle', 'Show details')}
                                onClick={() => setExpandedId(expanded ? null : run.id)}
                              >
                                {expanded ? '▾' : '▸'}
                              </button>
                            </td>
                            <td className="cell--main">
                              {run.memo ? (
                                <span className="thesis-text thesis-text--clamp">{run.memo}</span>
                              ) : (
                                <span className="muted">{t('Sin memo', 'No memo')}</span>
                              )}
                            </td>
                            <td data-label={t('Estado', 'Status')}>
                              <StatusBadge tag={run.tagStatus} label={run.status || run.tagStatus} />
                            </td>
                            <td data-label={t('Inicio', 'Start')}>
                              {formatDateTime(run.startedAt)}
                              {duration && <div className="muted small">{duration}</div>}
                            </td>
                            <td data-label={t('Resultado', 'Result')}>
                              {thesesLabel(run.idTheses?.length ?? 0)}
                              <div>{proposalsLabel(run.idProposals?.length ?? 0)}</div>
                              <div className={errorCount > 0 ? 'small company-error-count' : 'muted small'}>
                                {errorsLabel(errorCount)}
                              </div>
                            </td>
                          </tr>
                          {expanded && (
                            <tr className="table__detail" data-status={run.tagStatus}>
                              <td colSpan={COLUMN_COUNT}>
                                <CompanyRunDetail run={run} />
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
