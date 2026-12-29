import { useEffect, useState, type FormEvent } from 'react';
import {
  createAgentInstruction,
  createAgentRunRequest,
  deleteAgentInstruction,
  deleteAgentRunRequest,
  listAgentInstructions,
  listAgentRunRequests,
} from '../api/agents';
import { useApiMutation } from '../hooks/useApiMutation';
import { useApiQuery } from '../hooks/useApiQuery';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import {
  AGENT_INSTRUCTION_MAX,
  AGENT_INSTRUCTION_MIN,
  AGENT_INSTRUCTION_STATUSES,
  AGENT_INSTRUCTIONS_MAX_PENDING,
  AGENT_REQUEST_FLOWS,
  AGENT_REQUEST_STATUSES,
  AGENT_RUN_REQUESTS_PER_DAY,
  AgentInstructionStatusTag,
  AgentRequestFlowTag,
  AgentRequestStatusTag,
  agentRequestFlowLabel,
  countRecentAgentRunRequests,
  isAgentRunRequestOpen,
  type AgentRunRequest,
} from '../models/agent';
import { formatDateTime } from '../utils/format';
import { ErrorBanner } from './ErrorBanner';
import { FormField } from './FormField';
import { Pagination } from './Pagination';
import { StatusBadge } from './StatusBadge';
import { t } from '../i18n/language';

const DEFAULT_LIMIT = 10;
// El runner consulta cada 5 minutos: mientras haya una corrida abierta se refresca cada 30 s
const OPEN_REQUEST_POLL_MS = 30_000;
// Pedidos recientes sin filtros para el cupo de 24 horas y los flujos abiertos. Con el maximo de 5 por ventana, 10
// alcanzan para contar toda la ventana
const RECENT_LIMIT = 10;

// Mensaje del largo de una instruccion o null si es valido (vacio cuenta como invalido)
function instructionLengthError(text: string): string | null {
  const length = text.trim().length;
  if (length < AGENT_INSTRUCTION_MIN) {
    return t(
      `La instruccion debe tener al menos ${AGENT_INSTRUCTION_MIN} caracteres.`,
      `The instruction must have at least ${AGENT_INSTRUCTION_MIN} characters.`,
    );
  }
  if (length > AGENT_INSTRUCTION_MAX) {
    return t(
      `La instruccion no puede superar ${AGENT_INSTRUCTION_MAX} caracteres.`,
      `The instruction cannot exceed ${AGENT_INSTRUCTION_MAX} characters.`,
    );
  }
  return null;
}

// Donde ver el resultado de una corrida terminada
function resultLink(request: AgentRunRequest) {
  if (request.tagStatus !== AgentRequestStatusTag.Done) return null;
  return request.tagFlow === AgentRequestFlowTag.Company ? (
    <a href="#/agentes/empresa">{t('Ver memo', 'See memo')}</a>
  ) : (
    <a href="#/agentes/corridas">{t('Ver corridas', 'See runs')}</a>
  );
}

// Corridas a demanda e instrucciones del super usuario para la empresa de agentes. C-TRD solo deja los pedidos
// pendientes; el agent_runner del host los toma cada 5 minutos, ejecuta el flujo y los cierra
export function AgentOnDemandPage() {
  // ---------- Pedidos recientes: cupo y flujos abiertos ----------
  const [hasOpen, setHasOpen] = useState(false);
  const [requestsVersion, setRequestsVersion] = useState(0);
  const recent = useApiQuery(
    (signal) => listAgentRunRequests({ limit: RECENT_LIMIT, page: 1 }, signal),
    [requestsVersion],
    { pollIntervalMs: hasOpen ? OPEN_REQUEST_POLL_MS : 0 },
  );
  const recentRequests = recent.data?.requests;
  useEffect(
    () => setHasOpen(!!recentRequests?.some((request) => isAgentRunRequestOpen(request.tagStatus))),
    [recentRequests],
  );
  const openFlows = new Set(
    (recentRequests ?? []).filter((request) => isAgentRunRequestOpen(request.tagStatus)).map((request) => request.tagFlow),
  );
  const usedToday = recentRequests ? countRecentAgentRunRequests(recentRequests, Date.now()) : 0;
  const quotaFull = usedToday >= AGENT_RUN_REQUESTS_PER_DAY;
  // Cambia cuando un pedido cambia de estado: refresca el listado y las instrucciones (una corrida de la empresa que
  // termina bien las consume)
  const recentKey = (recentRequests ?? []).map((request) => `${request.id}:${request.tagStatus}`).join(',');

  // ---------- Pedir una corrida ----------
  const [flow, setFlow] = useState<AgentRequestFlowTag>(AgentRequestFlowTag.Company);
  const [runInstruction, setRunInstruction] = useState('');
  const [runInstructionError, setRunInstructionError] = useState<string | null>(null);
  const requestRun = useApiMutation(createAgentRunRequest);
  const isCompany = flow === AgentRequestFlowTag.Company;
  const flowOpen = openFlows.has(flow);

  const handleRequestRun = async (event: FormEvent) => {
    event.preventDefault();
    const text = runInstruction.trim();
    const error = isCompany && text !== '' ? instructionLengthError(text) : null;
    setRunInstructionError(error);
    if (error) return;

    const result = await requestRun.run({ tagFlow: flow, ...(isCompany && text !== '' ? { instruction: text } : {}) });
    if (result.ok) {
      setRunInstruction('');
      setRequestsVersion((version) => version + 1);
    }
  };

  // ---------- Listado de pedidos ----------
  const [requestStatus, setRequestStatus] = useState('');
  const [requestFlow, setRequestFlow] = useState('');
  const [requestPage, setRequestPage] = useState(1);
  const [requestLimit, setRequestLimit] = useState(DEFAULT_LIMIT);
  const requests = useApiQuery(
    (signal) =>
      listAgentRunRequests(
        { limit: requestLimit, page: requestPage, tagStatus: requestStatus, tagFlow: requestFlow },
        signal,
      ),
    [requestLimit, requestPage, requestStatus, requestFlow, recentKey],
  );
  const cancelRun = useApiMutation(deleteAgentRunRequest);
  const [cancelingId, setCancelingId] = useState<string | null>(null);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);

  const handleCancelRun = async (idRequest: string) => {
    setConfirmCancelId(null);
    setCancelingId(idRequest);
    const result = await cancelRun.run({ idRequest });
    setCancelingId(null);
    if (result.ok) setRequestsVersion((version) => version + 1);
  };

  // ---------- Instrucciones ----------
  const [instructionsVersion, setInstructionsVersion] = useState(0);
  const [instruction, setInstruction] = useState('');
  const [instructionError, setInstructionError] = useState<string | null>(null);
  const createInstruction = useApiMutation(createAgentInstruction);
  const pendingInstructions = useApiQuery(
    (signal) => listAgentInstructions({ limit: 1, page: 1, tagStatus: AgentInstructionStatusTag.Pending }, signal),
    [instructionsVersion, recentKey],
  );
  const pendingCount = pendingInstructions.data?.page ?? 0;
  const instructionsFull = pendingCount >= AGENT_INSTRUCTIONS_MAX_PENDING;

  const [instructionStatus, setInstructionStatus] = useState<string>(AgentInstructionStatusTag.Pending);
  const [instructionSearch, setInstructionSearch] = useState('');
  const [instructionPage, setInstructionPage] = useState(1);
  const [instructionLimit, setInstructionLimit] = useState(DEFAULT_LIMIT);
  const debouncedInstructionSearch = useDebouncedValue(instructionSearch.trim());
  const instructions = useApiQuery(
    (signal) =>
      listAgentInstructions(
        {
          limit: instructionLimit,
          page: instructionPage,
          search: debouncedInstructionSearch,
          tagStatus: instructionStatus,
        },
        signal,
      ),
    [instructionLimit, instructionPage, debouncedInstructionSearch, instructionStatus, instructionsVersion, recentKey],
  );
  const removeInstruction = useApiMutation(deleteAgentInstruction);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const handleCreateInstruction = async (event: FormEvent) => {
    event.preventDefault();
    const error = instructionLengthError(instruction);
    setInstructionError(error);
    if (error) return;

    const result = await createInstruction.run({ instruction: instruction.trim() });
    if (result.ok) {
      setInstruction('');
      setInstructionsVersion((version) => version + 1);
    }
  };

  const handleDeleteInstruction = async (idInstruction: string) => {
    setConfirmDeleteId(null);
    setDeletingId(idInstruction);
    const result = await removeInstruction.run({ idInstruction });
    setDeletingId(null);
    if (result.ok) setInstructionsVersion((version) => version + 1);
  };

  const runInstructionLength = runInstruction.trim().length;
  const instructionLength = instruction.trim().length;

  return (
    <main className="page">
      <div className="page__head">
        <div>
          <h1>{t('Corridas a demanda', 'On-demand runs')}</h1>
          <p className="muted small">
            {t(
              `Ademas de la corrida del jueves, puedes pedir que corra la empresa de agentes o los agentes de las tesis ahora. El runner revisa los pedidos cada 5 minutos y ejecuta uno a la vez. Maximo ${AGENT_RUN_REQUESTS_PER_DAY} pedidos en 24 horas y uno abierto por flujo: gastan el mismo plan de Claude que la corrida semanal.`,
              `Besides the Thursday run, you can ask the agents company or the thesis agents to run now. The runner checks the requests every 5 minutes and runs one at a time. At most ${AGENT_RUN_REQUESTS_PER_DAY} requests in 24 hours and one open per flow: they spend the same Claude plan as the weekly run.`,
            )}
          </p>
        </div>
        <div className="form-actions">
          <a className="button" href="#/agentes/empresa">
            {t('Empresa de agentes', 'Agents company')}
          </a>
          <a className="button" href="#/agentes/tesis">
            {t('Ver tesis', 'See theses')}
          </a>
        </div>
      </div>

      {requestRun.data && (
        <div className="success-banner" role="status">
          <span>
            <strong>{t('Corrida pedida.', 'Run requested.')}</strong>{' '}
            {requestRun.data.idInstruction
              ? t(
                  'El runner la toma en los proximos minutos; la instruccion quedo pendiente para la empresa.',
                  'The runner picks it up in the next minutes; the instruction is pending for the company.',
                )
              : t('El runner la toma en los proximos minutos.', 'The runner picks it up in the next minutes.')}
          </span>
        </div>
      )}

      <form className="panel panel--padded form" onSubmit={handleRequestRun} noValidate>
        <h2>{t('Pedir una corrida', 'Request a run')}</h2>
        <fieldset className="flow-choice">
          <legend className="form-field__label">{t('Flujo', 'Flow')}</legend>
          {AGENT_REQUEST_FLOWS.map((option) => (
            <label key={option.tag} className="flow-choice__option" data-checked={flow === option.tag}>
              <input
                type="radio"
                name="agent-request-flow"
                value={option.tag}
                checked={flow === option.tag}
                onChange={() => {
                  setFlow(option.tag);
                  setRunInstructionError(null);
                }}
              />
              <span>
                <strong>{t(option.label)}</strong>
                <span className="muted small"> {t(option.description)}</span>
                {openFlows.has(option.tag) && (
                  <span className="form-field__hint">
                    {' '}
                    {t('Ya hay una pendiente o en ejecucion.', 'There is already one pending or running.')}
                  </span>
                )}
              </span>
            </label>
          ))}
        </fieldset>

        {isCompany && (
          <FormField
            label={t('Instruccion (opcional)', 'Instruction (optional)')}
            error={runInstructionError ?? requestRun.error?.fieldErrors.instruction}
            hint={t(
              `Se guarda como instruccion pendiente y la lee esta corrida. ${runInstructionLength} / ${AGENT_INSTRUCTION_MAX} caracteres (minimo ${AGENT_INSTRUCTION_MIN}).`,
              `It is saved as a pending instruction and this run reads it. ${runInstructionLength} / ${AGENT_INSTRUCTION_MAX} characters (minimum ${AGENT_INSTRUCTION_MIN}).`,
            )}
          >
            <textarea
              value={runInstruction}
              onChange={(event) => setRunInstruction(event.target.value)}
              rows={3}
              maxLength={AGENT_INSTRUCTION_MAX}
              placeholder={t(
                'Ej: estudien el oro frente a la inflacion de EE.UU. de este mes.',
                'E.g.: study gold against this month’s US inflation.',
              )}
            />
          </FormField>
        )}

        {recent.data && (
          <p className="muted small">
            {t(
              `${usedToday} de ${AGENT_RUN_REQUESTS_PER_DAY} pedidos usados en las ultimas 24 horas.`,
              `${usedToday} of ${AGENT_RUN_REQUESTS_PER_DAY} requests used in the last 24 hours.`,
            )}
          </p>
        )}
        {recent.error && <ErrorBanner error={recent.error} onRetry={recent.refetch} stale={!!recent.data} />}
        {requestRun.error && <ErrorBanner error={requestRun.error} />}

        <div className="form-actions">
          <button
            type="submit"
            className="button button--primary"
            disabled={requestRun.isPending || flowOpen || quotaFull}
          >
            {requestRun.isPending ? t('Pidiendo…', 'Requesting…') : t('Pedir corrida', 'Request run')}
          </button>
        </div>
      </form>

      <section className="stack" aria-labelledby="requests-title">
        <div className="page__head">
          <h2 id="requests-title">{t('Corridas pedidas', 'Requested runs')}</h2>
          <div className="filters">
            <label className="field">
              <span>{t('Flujo', 'Flow')}</span>
              <select
                value={requestFlow}
                onChange={(event) => {
                  setRequestFlow(event.target.value);
                  setRequestPage(1);
                }}
              >
                <option value="">{t('Todos', 'All')}</option>
                {AGENT_REQUEST_FLOWS.map((option) => (
                  <option key={option.tag} value={option.tag}>
                    {t(option.label)}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>{t('Estado', 'Status')}</span>
              <select
                value={requestStatus}
                onChange={(event) => {
                  setRequestStatus(event.target.value);
                  setRequestPage(1);
                }}
              >
                <option value="">{t('Todos', 'All')}</option>
                {AGENT_REQUEST_STATUSES.map((status) => (
                  <option key={status.tag} value={status.tag}>
                    {t(status.label)}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        {requests.error && <ErrorBanner error={requests.error} onRetry={requests.refetch} stale={!!requests.data} />}
        {cancelRun.error && <ErrorBanner error={cancelRun.error} />}

        <div className="panel" aria-busy={requests.isLoading || requests.isRefreshing}>
          {requests.isLoading ? (
            <p className="empty">{t('Cargando corridas…', 'Loading runs…')}</p>
          ) : (
            requests.data &&
            (requests.data.requests.length === 0 ? (
              <p className="empty">
                {requestStatus || requestFlow
                  ? t('No hay corridas con estos filtros.', 'No runs match these filters.')
                  : t('Todavia no pediste ninguna corrida.', 'You have not requested any run yet.')}
              </p>
            ) : (
              <>
                <div className="table-wrap">
                  <table className="table table--cards">
                    <thead>
                      <tr>
                        <th scope="col">{t('Flujo', 'Flow')}</th>
                        <th scope="col">{t('Estado', 'Status')}</th>
                        <th scope="col">{t('Pedida', 'Requested')}</th>
                        <th scope="col">{t('Inicio', 'Start')}</th>
                        <th scope="col">{t('Fin', 'End')}</th>
                        <th scope="col">{t('Resultado', 'Result')}</th>
                        <th scope="col" aria-label={t('Acciones', 'Actions')} />
                      </tr>
                    </thead>
                    <tbody>
                      {requests.data.requests.map((request) => {
                        const pending = request.tagStatus === AgentRequestStatusTag.Pending;
                        return (
                          <tr key={request.id} className="table__row" data-status={request.tagStatus}>
                            <td className="cell--main">
                              {agentRequestFlowLabel(request.tagFlow, request.flow)}
                              {request.idInstruction && (
                                <div className="muted small">{t('con instruccion', 'with instruction')}</div>
                              )}
                            </td>
                            <td data-label={t('Estado', 'Status')}>
                              <StatusBadge tag={request.tagStatus} label={request.status || request.tagStatus} />
                            </td>
                            <td data-label={t('Pedida', 'Requested')}>{formatDateTime(request.createdDate)}</td>
                            <td data-label={t('Inicio', 'Start')}>{formatDateTime(request.startedAt)}</td>
                            <td data-label={t('Fin', 'End')}>{formatDateTime(request.finishedAt)}</td>
                            <td data-label={t('Resultado', 'Result')}>
                              {request.error ? <span className="thesis-text">{request.error}</span> : resultLink(request)}
                            </td>
                            <td className="cell--actions">
                              {pending &&
                                (confirmCancelId === request.id ? (
                                  <span className="review-buttons">
                                    <button
                                      type="button"
                                      className="button button--danger button--small"
                                      onClick={() => void handleCancelRun(request.id)}
                                    >
                                      {t('Confirmar', 'Confirm')}
                                    </button>
                                    <button
                                      type="button"
                                      className="button button--ghost button--small"
                                      onClick={() => setConfirmCancelId(null)}
                                    >
                                      {t('Volver', 'Back')}
                                    </button>
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    className="button button--small"
                                    onClick={() => setConfirmCancelId(request.id)}
                                    disabled={cancelingId !== null}
                                  >
                                    {cancelingId === request.id ? t('Cancelando…', 'Canceling…') : t('Cancelar', 'Cancel')}
                                  </button>
                                ))}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <Pagination
                  page={requestPage}
                  limit={requestLimit}
                  total={requests.data.page}
                  onPageChange={setRequestPage}
                  onLimitChange={(next) => {
                    setRequestLimit(next);
                    setRequestPage(1);
                  }}
                />
              </>
            ))
          )}
        </div>
      </section>

      <section className="stack" aria-labelledby="instructions-title">
        <div>
          <h2 id="instructions-title">{t('Instrucciones para la empresa', 'Instructions for the company')}</h2>
          <p className="muted small">
            {t(
              `Ideas, assets o riesgos que quieres que estudie la empresa de agentes. No inician ninguna corrida: las lee la siguiente corrida de la empresa (la del jueves o una a demanda) y el CEO dice en el memo que hizo con cada una. Quedan leidas solo si esa corrida termina bien. Maximo ${AGENT_INSTRUCTIONS_MAX_PENDING} pendientes.`,
              `Ideas, assets or risks you want the agents company to study. They start no run: the next company run (Thursday or on demand) reads them and the CEO says in the memo what it did with each one. They are marked read only if that run succeeds. At most ${AGENT_INSTRUCTIONS_MAX_PENDING} pending.`,
            )}
          </p>
        </div>

        {createInstruction.data && (
          <div className="success-banner" role="status">
            <span>
              <strong>{t('Instruccion guardada.', 'Instruction saved.')}</strong>{' '}
              {t('La leera la siguiente corrida de la empresa.', 'The next company run will read it.')}
            </span>
          </div>
        )}

        <form className="panel panel--padded form" onSubmit={handleCreateInstruction} noValidate>
          <FormField
            label={t('Instruccion', 'Instruction')}
            required
            error={instructionError ?? createInstruction.error?.fieldErrors.instruction}
            hint={t(
              `${instructionLength} / ${AGENT_INSTRUCTION_MAX} caracteres (minimo ${AGENT_INSTRUCTION_MIN}). ${pendingCount} de ${AGENT_INSTRUCTIONS_MAX_PENDING} pendientes.`,
              `${instructionLength} / ${AGENT_INSTRUCTION_MAX} characters (minimum ${AGENT_INSTRUCTION_MIN}). ${pendingCount} of ${AGENT_INSTRUCTIONS_MAX_PENDING} pending.`,
            )}
          >
            <textarea
              value={instruction}
              onChange={(event) => setInstruction(event.target.value)}
              rows={3}
              maxLength={AGENT_INSTRUCTION_MAX}
              placeholder={t(
                'Ej: miren si las acciones de semiconductores siguen al Nasdaq despues de resultados.',
                'E.g.: check whether semiconductor stocks follow the Nasdaq after earnings.',
              )}
              aria-invalid={!!instructionError}
            />
          </FormField>

          {pendingInstructions.error && <ErrorBanner error={pendingInstructions.error} />}
          {createInstruction.error && <ErrorBanner error={createInstruction.error} />}

          <div className="form-actions">
            <button
              type="submit"
              className="button button--primary"
              disabled={createInstruction.isPending || instructionsFull}
            >
              {createInstruction.isPending ? t('Guardando…', 'Saving…') : t('Guardar instruccion', 'Save instruction')}
            </button>
          </div>
        </form>

        <div className="filters">
          <label className="field">
            <span>{t('Estado', 'Status')}</span>
            <select
              value={instructionStatus}
              onChange={(event) => {
                setInstructionStatus(event.target.value);
                setInstructionPage(1);
              }}
            >
              <option value="">{t('Todas', 'All')}</option>
              {AGENT_INSTRUCTION_STATUSES.map((status) => (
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
              placeholder={t('Texto de la instruccion', 'Instruction text')}
              value={instructionSearch}
              maxLength={100}
              onChange={(event) => {
                setInstructionSearch(event.target.value);
                setInstructionPage(1);
              }}
            />
          </label>
        </div>

        {instructions.error && (
          <ErrorBanner error={instructions.error} onRetry={instructions.refetch} stale={!!instructions.data} />
        )}
        {removeInstruction.error && <ErrorBanner error={removeInstruction.error} />}

        <div className="panel" aria-busy={instructions.isLoading || instructions.isRefreshing}>
          {instructions.isLoading ? (
            <p className="empty">{t('Cargando instrucciones…', 'Loading instructions…')}</p>
          ) : (
            instructions.data &&
            (instructions.data.instructions.length === 0 ? (
              <p className="empty">{t('No hay instrucciones con estos filtros.', 'No instructions match these filters.')}</p>
            ) : (
              <>
                <div className="table-wrap">
                  <table className="table table--cards">
                    <thead>
                      <tr>
                        <th scope="col">{t('Instruccion', 'Instruction')}</th>
                        <th scope="col">{t('Estado', 'Status')}</th>
                        <th scope="col">{t('Creada', 'Created')}</th>
                        <th scope="col">{t('Leida', 'Read')}</th>
                        <th scope="col" aria-label={t('Acciones', 'Actions')} />
                      </tr>
                    </thead>
                    <tbody>
                      {instructions.data.instructions.map((item) => {
                        const pending = item.tagStatus === AgentInstructionStatusTag.Pending;
                        return (
                          <tr key={item.id} className="table__row" data-status={item.tagStatus}>
                            <td className="cell--main">
                              <span className="thesis-text">{item.instruction}</span>
                            </td>
                            <td data-label={t('Estado', 'Status')}>
                              <StatusBadge tag={item.tagStatus} label={item.status || item.tagStatus} />
                            </td>
                            <td data-label={t('Creada', 'Created')}>{formatDateTime(item.createdDate)}</td>
                            <td data-label={t('Leida', 'Read')}>
                              {item.consumedAt ? (
                                <>
                                  {formatDateTime(item.consumedAt)}
                                  <div className="small">
                                    <a href="#/agentes/empresa">{t('Ver memo', 'See memo')}</a>
                                  </div>
                                </>
                              ) : null}
                            </td>
                            <td className="cell--actions">
                              {pending &&
                                (confirmDeleteId === item.id ? (
                                  <span className="review-buttons">
                                    <button
                                      type="button"
                                      className="button button--danger button--small"
                                      onClick={() => void handleDeleteInstruction(item.id)}
                                    >
                                      {t('Confirmar', 'Confirm')}
                                    </button>
                                    <button
                                      type="button"
                                      className="button button--ghost button--small"
                                      onClick={() => setConfirmDeleteId(null)}
                                    >
                                      {t('Cancelar', 'Cancel')}
                                    </button>
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    className="button button--small"
                                    onClick={() => setConfirmDeleteId(item.id)}
                                    disabled={deletingId !== null}
                                  >
                                    {deletingId === item.id ? t('Borrando…', 'Deleting…') : t('Borrar', 'Delete')}
                                  </button>
                                ))}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <Pagination
                  page={instructionPage}
                  limit={instructionLimit}
                  total={instructions.data.page}
                  onPageChange={setInstructionPage}
                  onLimitChange={(next) => {
                    setInstructionLimit(next);
                    setInstructionPage(1);
                  }}
                />
              </>
            ))
          )}
        </div>
      </section>
    </main>
  );
}
