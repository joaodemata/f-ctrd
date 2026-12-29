import type { AgentRunStep } from './agent';

// Paso FINANCIAL_JUDGE de una corrida (agents/judge.go judgeStepOutput en C-TRD): la salida del juez
// (FinancialJudgeOutput) mas idBacktestRun, backtestStatus y, si el backtest termino, metrics y gates. Lo escribe un
// agente, asi que se lee campo por campo sin confiar en la forma

export interface JudgeGate {
  name: string; // min_closed_trades, min_average_r, ... (agents/gates.go)
  rule: string; // >=, > o <=
  threshold: number;
  value: number | null; // null si no se pudo calcular (sin operaciones)
  passed: boolean;
}

export interface JudgeRequiredChange {
  targetAgent: string; // CONDITION_DESIGNER | TRIGGER_COMPOSER | PINE_AUTHOR
  change: string;
}

export interface JudgeStepSummary {
  decision: string; // APPROVED | REJECTED | CHANGES_REQUESTED
  score: number | null;
  summary: string;
  idBacktestRun: string | null;
  backtestStatus: string | null;
  gates: JudgeGate[];
  requiredChanges: JudgeRequiredChange[];
}

const AGENT_FINANCIAL_JUDGE = 'FINANCIAL_JUDGE';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const asString = (value: unknown): string | null => (typeof value === 'string' && value !== '' ? value : null);
const asNumber = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null);

// Resumen del veredicto, null si el paso no es del juez o no trae decision
export function judgeStepSummary(step: AgentRunStep): JudgeStepSummary | null {
  if (step.agent !== AGENT_FINANCIAL_JUDGE || !isRecord(step.output)) return null;
  const output = step.output;
  const decision = asString(output.decision);
  if (!decision) return null;

  const gates = Array.isArray(output.gates)
    ? output.gates.filter(isRecord).flatMap((gate): JudgeGate[] => {
        const name = asString(gate.name);
        const threshold = asNumber(gate.threshold);
        if (!name || threshold === null) return [];
        return [
          { name, rule: asString(gate.rule) ?? '', threshold, value: asNumber(gate.value), passed: gate.passed === true },
        ];
      })
    : [];

  const requiredChanges = Array.isArray(output.requiredChanges)
    ? output.requiredChanges.filter(isRecord).flatMap((change): JudgeRequiredChange[] => {
        const text = asString(change.change);
        return text ? [{ targetAgent: asString(change.targetAgent) ?? '', change: text }] : [];
      })
    : [];

  return {
    decision,
    score: asNumber(output.score),
    summary: asString(output.summary) ?? '',
    idBacktestRun: asString(output.idBacktestRun),
    backtestStatus: asString(output.backtestStatus),
    gates,
    requiredChanges,
  };
}
