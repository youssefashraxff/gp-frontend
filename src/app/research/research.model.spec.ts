import type { ProgressEvent } from '../shared/schemas/progress_event.schema';
import { AGENTS, applyProgress, DEPENDENTS, initialAgentStates } from './research.model';

const ev = (
  agent: string | undefined,
  status: ProgressEvent['progress_status'] = 'running',
): ProgressEvent => ({
  concept_id: 'c1',
  progress_phase: 'research',
  progress_status: status,
  progress_step: 'step',
  progress_agent: agent,
  timestamp: '2026-11-30T00:00:00Z',
});

describe('applyProgress', () => {
  it('runs parallel agents side by side and marks earlier stages done', () => {
    let s = applyProgress(initialAgentStates(), ev('site_analysis'));
    s = applyProgress(s, ev('market_research'));
    expect(s.site_analysis.state).toBe('running');
    expect(s.market_research.state).toBe('running');

    s = applyProgress(s, ev('gap_analysis'));
    expect(s.site_analysis.state).toBe('done');
    expect(s.market_research.state).toBe('done');
    expect(s.segments.state).toBe('waiting');
  });

  it('shows the asking agent as needing the expert', () => {
    const s = applyProgress(initialAgentStates(), ev('competitors', 'waiting_for_expert'));
    expect(s.competitors.state).toBe('needs_you');
    expect(s.gap_analysis.state).toBe('done');
  });

  it('marks every agent done when the phase is done', () => {
    const s = applyProgress(initialAgentStates(), ev(undefined, 'done'));
    expect(AGENTS.every((a) => s[a.agent].state === 'done')).toBe(true);
  });
});

describe('DEPENDENTS (spec 5.5)', () => {
  it('reruns segments, competitors and supervisor after a gaps edit, not site or market', () => {
    expect(DEPENDENTS.gaps).toEqual(['segments', 'competitors', 'supervisor_review']);
    expect(DEPENDENTS.gaps).not.toContain('site_analysis');
  });
});
