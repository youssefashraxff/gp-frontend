import type { ProgressEvent } from '../shared/schemas/progress_event.schema';
import {
  AGENTS,
  applyProgress,
  bySection,
  DEPENDENTS,
  activityFromLog,
  agentsFromLog,
  humanize,
  initialAgentStates,
  numberParts,
  outputOf,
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

    s = applyProgress(s, ev('segments'));
    expect(s.site_analysis.state).toBe('done');
    expect(s.market_research.state).toBe('done');
    expect(s.gap_analysis.state).toBe('waiting');
  });

  it('shows the asking agent as needing the expert', () => {
    const s = applyProgress(initialAgentStates(), ev('segments', 'waiting_for_expert'));
    expect(s.segments.state).toBe('needs_you');
    expect(s.competitors.state).toBe('done');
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

describe('agentsFromLog', () => {
  const at = (s: number) => `2026-12-11T19:00:0${s}+00:00`;
  const step = (agent: string, phase_step: string, s: number) =>
    ({ type: 'progress', t: at(s), phase_step_agent: agent, phase_step }) as const;

  it('follows each parallel agent by its own entries', () => {
    const s = agentsFromLog([
      step('site_analysis', 'started', 0),
      step('market_research', 'started', 1),
      step('competitors', 'started', 2),
      step('competitors', 'done', 3),
    ]);
    expect(s.site_analysis.state).toBe('running');
    expect(s.market_research.state).toBe('running');
    expect(s.competitors.state).toBe('done');
    expect(s.segments.state).toBe('waiting');
  });

  it('shows an agent as needing you until all its questions are answered', () => {
    const asked = [
      step('site_analysis', 'started', 0),
      { type: 'question', t: at(1), escalation_id: 'e1', agent: 'site_analysis' },
      { type: 'question', t: at(1), escalation_id: 'e2', agent: 'site_analysis' },
      { type: 'answer', t: at(2), escalation_id: 'e1' },
    ] as const;
    expect(agentsFromLog([...asked]).site_analysis.state).toBe('needs_you');
    const both = [...asked, { type: 'answer', t: at(3), escalation_id: 'e2' } as const];
    expect(agentsFromLog(both).site_analysis.state).toBe('waiting');
  });
});

describe('outputOf', () => {
  it('sums up competitors as the busiest places per type, each with its source', () => {
    const out = outputOf('competitors', {
      by_business_type: [
        {
          business_type: 'café',
          competitors: [
            {
              name: 'Quiet',
              rating: { value: 4, source: 'https://maps/q' },
              review_count: { value: 3 },
            },
            {
              name: 'Busy',
              rating: { value: 4.5, source: 'https://maps/b' },
              review_count: { value: 812 },
            },
          ],
        },
      ],
    });
    expect(out?.summary).toContain('2 places nearby: café (2)');
    expect(out?.facts[0].label).toBe('Busy (café)');
    expect(out?.facts[0].value).toBe('4.5★, 812 reviews');
    expect(out?.facts[0].evidence.source.ref).toBe('https://maps/b');
  });

  it('keeps an output that already has a summary and facts', () => {
    expect(outputOf('site_analysis', { summary: 'S', facts: [] })).toEqual({
      summary: 'S',
      facts: [],
    });
  });
});

describe('outputOf gaps', () => {
  it('keeps the summary and gathers the sources behind every score once', () => {
    const fact = {
      label: 'Cafés within 1 km',
      value: 6,
      evidence: {
        fact_type: 'computable',
        source: { kind: 'function', ref: 'competitors' },
        retrieved_at: '2026-12-11',
      },
    };
    const score = { score: 4, reason: 'r', evidence: [fact] };
    const out = outputOf('gaps', {
      summary: 'Specialty coffee is missing.',
      opportunities: [{ rank: 1, demand: score, competition: score, fit: score }],
      not_suitable: [],
      dropped: [],
    });
    expect(out?.summary).toBe('Specialty coffee is missing.');
    expect(out?.facts.length).toBe(1);
  });
});

describe('the live activity feed', () => {
  it('lists starts, steps and ends, and running agents keep their latest step', () => {
    const log = [
      { type: 'progress', t: '1', phase_step_agent: 'market_research', phase_step: 'started' },
      {
        type: 'progress',
        t: '2',
        phase_step_agent: 'market_research',
        phase_step: 'Searching the web: rents',
      },
    ] as Parameters<typeof activityFromLog>[0];
    expect(activityFromLog(log).map((l) => `${l.agent}: ${l.text}`)).toEqual([
      'Market: Started',
      'Market: Searching the web: rents',
    ]);
    expect(agentsFromLog(log)['market_research']).toEqual({
      state: 'running',
      step: 'Searching the web: rents',
    });
    expect(humanize('fetching_roads')).toBe('Fetching roads');
  });
});
