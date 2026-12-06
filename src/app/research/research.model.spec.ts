import type { ProgressEvent } from '../shared/schemas/progress_event.schema';
import {
  AGENTS,
  applyProgress,
  bySection,
  DEPENDENTS,
  initialAgentStates,
  numberParts,
  previewOf,
  sectionOf,
  weakness,
} from './research.model';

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

describe('numberParts', () => {
  const nums = (t: string) =>
    numberParts(t)
      .filter((p) => p.num)
      .map((p) => p.text);

  it('picks out numbers with their unit or currency', () => {
    expect(nums('Stock reached about 3.6 million sq m in Q3 2026 after 25,500 sq m.')).toEqual([
      '3.6 million sq m',
      '25,500 sq m',
    ]);
    expect(nums('Average asking price EGP 232,000 per sq m, vacancy 4.1%.')).toEqual([
      'EGP 232,000',
      '4.1%',
    ]);
  });

  it('leaves years and the day of a date as text', () => {
    expect(nums('Dated 17 Nov 2026, from 2017 to 2030, on South 90th Street.')).toEqual([]);
  });

  it('keeps the whole text', () => {
    const t = 'Grew 6.8% over 2026 to 2032.';
    expect(
      numberParts(t)
        .map((p) => p.text)
        .join(''),
    ).toBe(t);
  });
});

describe('sections', () => {
  it('reads the section from the first checklist id', () => {
    expect(sectionOf('Market size and customers (market_division): cover MD1 and MD2')).toBe('MD');
    expect(sectionOf('No checklist here')).toBe('');
  });

  it('groups in checklist order with unknowns last', () => {
    const g = bySection(['PR', 'SF', 'XX', 'SF'], (c) => c);
    expect(g.map((x) => [x.name, x.items.length])).toEqual([
      ['Strategy fit', 2],
      ['Prices', 1],
      ['Other', 1],
    ]);
  });
});

describe('source helpers', () => {
  it('flags social and listing sources', () => {
    expect(weakness('https://www.facebook.com/groups/x')).toBe('Social media');
    expect(weakness('https://www.bayut.eg/en/x')).toBe('Listing site');
    expect(weakness('https://www.jll.com/x')).toBeNull();
  });

  it('previews the first line of prose', () => {
    expect(previewOf('# Title\n\n**Status:** Ran [three](http://x) searches.')).toBe(
      'Status: Ran three searches.',
    );
  });
});
