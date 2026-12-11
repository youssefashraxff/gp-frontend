import { agentAt, percentAt, RecordedRun, summarize } from './run.model';

const run = {
  minutes: 1,
  questions: [],
  events: [
    {
      elapsed_s: 0,
      type: 'progress',
      phase_step_agent: 'site_analysis',
      phase_step: 'started',
      phase_percent: 0,
    },
    { elapsed_s: 10, type: 'question', escalation_id: 'q1', agent: 'site_analysis' },
    { elapsed_s: 20, type: 'answer', escalation_id: 'q1' },
    {
      elapsed_s: 30,
      type: 'progress',
      phase_step_agent: 'site_analysis',
      phase_step: 'started',
      phase_percent: 0,
    },
    {
      elapsed_s: 40,
      type: 'progress',
      phase_step_agent: 'site_analysis',
      phase_step: 'done',
      phase_percent: 33,
    },
  ],
} as unknown as RecordedRun;

describe('run replay', () => {
  it('follows an agent through asking, resuming and finishing', () => {
    expect(agentAt(run, 'site_analysis', 5).state).toBe('running');
    expect(agentAt(run, 'site_analysis', 15).state).toBe('asking');
    expect(agentAt(run, 'site_analysis', 25).state).toBe('queued');
    const end = agentAt(run, 'site_analysis', 60);
    expect(end.state).toBe('done');
    expect(end.spans.map((s) => s.kind)).toEqual(['running', 'asking', 'running']);
    expect(percentAt(run, 60)).toBe(33);
  });

  it('summarizes competitors busiest first and skips missing ratings', () => {
    const s = summarize({
      business_type: 'clinics',
      competitors: [
        { name: 'A', kind: 'direct', rating: 4, reviews: 10, address: null, url: null },
        { name: 'B', kind: 'substitute', rating: null, reviews: 50, address: null, url: null },
      ],
    });
    expect(s.avgRating).toBe(4);
    expect(s.ranked[0].name).toBe('B');
    expect([s.direct, s.substitute, s.reviews]).toEqual([1, 1, 60]);
  });
});
