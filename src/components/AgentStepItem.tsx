import { agentLabel, type AgentRun, type AgentRunStep } from '../models/agent';
import { formatDateTime, formatDuration, parseApiDate } from '../utils/format';
import { CopyButton } from './CopyButton';
import { t } from '../i18n/language';

// Duracion de la corrida; vacio mientras esta en ejecucion
export function runDuration(run: Pick<AgentRun, 'startedAt' | 'finishedAt'>): string {
  const start = parseApiDate(run.startedAt);
  const end = parseApiDate(run.finishedAt);
  if (!start || !end) return '';
  const minutes = Math.max(0, Math.round((end.getTime() - start.getTime()) / 60_000));
  return minutes === 0 ? t('menos de 1m', 'under 1m') : formatDuration(minutes);
}

// Un intento de un agente, en las corridas de una tesis y en las de la empresa. La salida la escribe un agente que lee la
// web: va como texto plano
export function AgentStepItem({ step }: { step: AgentRunStep }) {
  const problems = step.problems ?? [];
  const accepted = problems.length === 0;
  const output = JSON.stringify(step.output ?? {}, null, 2);

  return (
    <li className="run-step" data-accepted={accepted}>
      <div className="run-step__head">
        <strong>{agentLabel(step.agent)}</strong>
        <span className="muted small">
          {t('Intento', 'Attempt')} {step.attempt} · {formatDateTime(step.createdAt)}
        </span>
        <span className={accepted ? 'run-step__result run-step__result--ok' : 'run-step__result'}>
          {accepted
            ? t('Aceptada', 'Accepted')
            : t(
                `${problems.length} problema${problems.length === 1 ? '' : 's'}`,
                `${problems.length} problem${problems.length === 1 ? '' : 's'}`,
              )}
        </span>
      </div>
      {!accepted && (
        <ul className="run-step__problems">
          {problems.map((problem, index) => (
            <li key={index}>{problem}</li>
          ))}
        </ul>
      )}
      <details className="run-step__output">
        <summary>{t('Salida del agente', 'Agent output')}</summary>
        <div className="copy-row">
          <CopyButton text={output} />
        </div>
        <pre className="code-block">{output}</pre>
      </details>
    </li>
  );
}
