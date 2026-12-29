import { describe, expect, it } from 'vitest';
import type { AgentRunStep } from './agent';
import { judgeStepSummary } from './agentJudge';

const step = (agent: string, output: Record<string, unknown> | null): AgentRunStep => ({
  agent,
  attempt: 1,
  output,
  problems: [],
  createdAt: '2026-12-29T10:00:00Z',
});

describe('judgeStepSummary', () => {
  it('ignora pasos de otros agentes o sin decision', () => {
    expect(judgeStepSummary(step('PINE_AUTHOR', { decision: 'APPROVED' }))).toBeNull();
    expect(judgeStepSummary(step('FINANCIAL_JUDGE', {}))).toBeNull();
    expect(judgeStepSummary(step('FINANCIAL_JUDGE', null))).toBeNull();
  });

  it('lee decision, puntaje, gates y cambios', () => {
    const summary = judgeStepSummary(
      step('FINANCIAL_JUDGE', {
        decision: 'CHANGES_REQUESTED',
        score: 40,
        summary: 'Pocas operaciones',
        idBacktestRun: 'abc',
        backtestStatus: 'BACKTEST-SUCCESS',
        gates: [
          { name: 'min_closed_trades', rule: '>=', threshold: 10, value: 4, passed: false },
          { name: 'min_average_r', rule: '>', threshold: 0, value: null, passed: false },
          { rule: '>' },
        ],
        requiredChanges: [{ targetAgent: 'PINE_AUTHOR', change: 'Relajar la entrada' }, { change: '' }],
      }),
    );
    expect(summary).toEqual({
      decision: 'CHANGES_REQUESTED',
      score: 40,
      summary: 'Pocas operaciones',
      idBacktestRun: 'abc',
      backtestStatus: 'BACKTEST-SUCCESS',
      gates: [
        { name: 'min_closed_trades', rule: '>=', threshold: 10, value: 4, passed: false },
        { name: 'min_average_r', rule: '>', threshold: 0, value: null, passed: false },
      ],
      requiredChanges: [{ targetAgent: 'PINE_AUTHOR', change: 'Relajar la entrada' }],
    });
  });

  it('sin metricas (backtest fallido) no trae gates', () => {
    const summary = judgeStepSummary(step('FINANCIAL_JUDGE', { decision: 'REJECTED', backtestStatus: 'BACKTEST-FAILED' }));
    expect(summary?.gates).toEqual([]);
    expect(summary?.score).toBeNull();
  });
});
