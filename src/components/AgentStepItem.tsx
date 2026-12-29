import { agentLabel, type AgentRun, type AgentRunStep } from '../models/agent';
import { judgeStepSummary, type JudgeStepSummary } from '../models/agentJudge';
import { formatDateTime, formatDuration, parseApiDate } from '../utils/format';
import { CopyButton } from './CopyButton';
import { t, type Localized } from '../i18n/language';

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
  // Solo el veredicto aceptado del Financial Judge trae decision y numeros; los intentos rechazados van como JSON
  const judge = accepted ? judgeStepSummary(step) : null;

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
      {judge && <JudgeVerdict judge={judge} />}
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

// Gates que calcula el runner en Go (agents/gates.go), con el nombre que guarda en el paso del juez
const GATE_LABELS: Readonly<Record<string, Localized>> = {
  min_closed_trades: { es: 'Operaciones cerradas', en: 'Closed trades' },
  min_average_r: { es: 'R promedio', en: 'Average R' },
  min_out_of_sample_average_r: { es: 'R promedio fuera de muestra (ultimo 30%)', en: 'Out-of-sample average R (last 30%)' },
  max_drawdown_r: { es: 'Caida maxima (R)', en: 'Max drawdown (R)' },
  max_top_trades_profit_pct: { es: '% de la ganancia del 10% mejor', en: '% of profit from the best 10%' },
};

const DECISION_LABELS: Readonly<Record<string, Localized>> = {
  APPROVED: { es: 'Aprobado', en: 'Approved' },
  REJECTED: { es: 'Rechazado', en: 'Rejected' },
  CHANGES_REQUESTED: { es: 'Pide cambios', en: 'Changes requested' },
};

function formatGateNumber(value: number | null): string {
  if (value === null) return '—';
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

// Resumen del veredicto del Financial Judge: decision, puntaje, gates y el backtest juzgado. Texto plano: lo escribe un
// agente
function JudgeVerdict({ judge }: { judge: JudgeStepSummary }) {
  const decision = DECISION_LABELS[judge.decision];
  return (
    <div className="judge-verdict">
      <dl className="kv">
        <dt>{t('Veredicto', 'Verdict')}</dt>
        <dd>
          <strong>{decision ? t(decision) : judge.decision}</strong>
          {judge.score !== null && ` · ${t('puntaje', 'score')} ${judge.score}/100`}
        </dd>
        {judge.idBacktestRun && (
          <>
            <dt>Backtest</dt>
            <dd>
              <a href={`#/backtesting/corrida?id=${judge.idBacktestRun}`}>{judge.idBacktestRun}</a>
              {judge.backtestStatus && <span className="muted small"> · {judge.backtestStatus}</span>}
            </dd>
          </>
        )}
      </dl>
      {judge.summary && <p className="thesis-text">{judge.summary}</p>}
      {judge.gates.length > 0 && (
        <ul className="judge-verdict__gates">
          {judge.gates.map((gate) => {
            const label = GATE_LABELS[gate.name];
            return (
              <li key={gate.name} data-passed={gate.passed}>
                <span>{gate.passed ? '✓' : '✗'}</span> {label ? t(label) : gate.name}:{' '}
                <strong>{formatGateNumber(gate.value)}</strong>{' '}
                <span className="muted small">
                  ({gate.rule} {formatGateNumber(gate.threshold)})
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {judge.requiredChanges.length > 0 && (
        <>
          <p className="small">
            <strong>{t('Cambios pedidos', 'Requested changes')}</strong>
          </p>
          <ul className="help-list small">
            {judge.requiredChanges.map((change, index) => (
              <li key={index}>
                <strong>{agentLabel(change.targetAgent)}</strong>: {change.change}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
