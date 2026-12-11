import type { RunEvent as LiveEvent } from '../shared/schemas/progress_event.schema';
import { agentAt } from './run.model';
import { questionsOf, resultsOf, toRunEvent } from './live-run';

const at = (s: number) => `2026-12-11T19:00:${String(s).padStart(2, '0')}+00:00`;
const START = Date.parse(at(0));

const LOG: LiveEvent[] = [
  {
    type: 'progress',
    t: at(0),
    phase_step_agent: 'site_analysis',
    phase_step: 'started',
    phase_percent: 0,
  },
  {
    type: 'question',
    t: at(5),
    escalation_id: 'e1',
    agent: 'site_analysis',
    question: 'Zoning?',
    why: 'No plan found',
    choices: ['Commercial', 'Residential'],
  },
  { type: 'answer', t: at(9), escalation_id: 'e1', answer: 'Commercial' },
  {
    type: 'progress',
    t: at(12),
    phase_step_agent: 'site_analysis',
    phase_step: 'done',
    phase_percent: 17,
  },
];

describe('live run', () => {
  it('times each entry from the run start', () => {
    expect(LOG.map((e) => toRunEvent(e, START).elapsed_s)).toEqual([0, 5, 9, 12]);
  });

  it('draws a live log with the replay code', () => {
    const run = { events: LOG.map((e) => toRunEvent(e, START)) } as never;
    const site = agentAt(run, 'site_analysis', 12);
    expect(site.state).toBe('done');
    expect(site.spans.map((s) => s.kind)).toEqual(['running', 'asking', 'running']);
  });

  it('pairs each question with its answer', () => {
    expect(questionsOf(LOG)).toEqual([
      {
        escalation_id: 'e1',
        agent: 'site_analysis',
        question: 'Zoning?',
        why: 'No plan found',
        choices: ['Commercial', 'Residential'],
        answer: 'Commercial',
      },
    ]);
    expect(questionsOf(LOG.slice(0, 2))[0].answer).toBeNull();
  });

  it('turns the saved research result into readable sections', () => {
    const r = resultsOf({
      site_analysis: {
        summary: 'Corner plot',
        facts: [
          {
            label: 'Nearest main road',
            value: 'El Teseen',
            evidence: {
              fact_type: 'retrieved',
              source: { ref: 'https://osm.org/w/1', title: 'OSM' },
            },
          },
        ],
      },
      competitors: {
        by_business_type: [
          {
            business_type: 'café',
            competitors: [
              {
                name: 'Bean',
                rating: { value: 4.5, source: 'https://maps' },
                review_count: { value: 120 },
              },
            ],
          },
        ],
      },
      supervisor_review: { decision: 'approve', open_issues: [] },
    });
    expect(r.site_analysis.facts[0]).toEqual({
      label: 'Nearest main road',
      value: 'El Teseen',
      source: { type: 'retrieved', title: 'OSM', url: 'https://osm.org/w/1' },
    });
    expect(r.competitors[0].competitors[0]).toMatchObject({
      name: 'Bean',
      rating: 4.5,
      reviews: 120,
      url: 'https://maps',
    });
    expect(r.market_research.facts).toEqual([]);
    expect(r.supervisor.decision).toBe('approve');
  });
});
