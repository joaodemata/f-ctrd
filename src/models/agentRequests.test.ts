import { describe, expect, it } from 'vitest';
import { countRecentAgentRunRequests, isAgentRunRequestOpen } from './agent';

describe('countRecentAgentRunRequests', () => {
  const now = Date.parse('2026-12-29T12:00:00Z');

  it('cuenta solo los pedidos de las ultimas 24 horas', () => {
    const requests = [
      { createdDate: '2026-12-29T11:59:00Z' },
      { createdDate: '2026-12-28T12:00:01Z' },
      { createdDate: '2026-12-28T12:00:00Z' }, // justo 24 h: C-TRD lo cuenta ($gte)
      { createdDate: '2026-12-27T08:00:00Z' },
    ];
    expect(countRecentAgentRunRequests(requests, now)).toBe(3);
  });

  it('devuelve 0 sin pedidos', () => {
    expect(countRecentAgentRunRequests([], now)).toBe(0);
  });
});

describe('isAgentRunRequestOpen', () => {
  it('abierta si esta pendiente o en ejecucion', () => {
    expect(isAgentRunRequestOpen('REQUEST-PENDING')).toBe(true);
    expect(isAgentRunRequestOpen('REQUEST-RUNNING')).toBe(true);
    expect(isAgentRunRequestOpen('REQUEST-DONE')).toBe(false);
    expect(isAgentRunRequestOpen('REQUEST-FAILED')).toBe(false);
  });
});
