// A recorded research-phase run, as scripts/export_run.py writes it (public/runs/<id>.json).
// A debug export, not an API contract, so gp-schemas has no type for it. Progress events use
// the same names as the backend's WebSocket heartbeat, so live mode can feed the same code.

export interface RunSource {
  type: string | null;
  title: string;
  url: string | null;
}
export interface RunFact {
  label: string;
  value: string | number | null;
  source: RunSource;
}
export interface Competitor {
  name: string;
  kind: 'direct' | 'substitute' | null;
  rating: number | null;
  reviews: number | null;
  address: string | null;
  url: string | null;
}
export interface CompetitorGroup {
  business_type: string;
  competitors: Competitor[];
}
export interface Statement {
  text: string;
  kind: string | null;
  confidence: string | null;
}
export interface SegmentGroup {
  topic: string;
  label: string | null;
  statements: Statement[];
}
export interface Question {
  escalation_id: string;
  agent: string;
  question: string;
  answer: string | null;
  /** Live runs only: why the agent asks, and the choices to answer with. */
  why?: string;
  choices?: string[];
}

export type RunEvent = { elapsed_s: number } & (
  | { type: 'progress'; phase_step_agent: string; phase_step: string; phase_percent: number }
  | { type: 'question'; escalation_id: string; agent: string }
  | { type: 'answer'; escalation_id: string }
  | { type: 'run_done'; phase_percent: number }
  | { type: 'run_failed'; message: string }
);

export interface RecordedRun {
  id: string;
  started: string;
  minutes: number;
  timings_estimated: boolean;
  input: {
    site: { name: string; lat: number; lng: number };
    business_types: string[];
    preferences: string;
    pin_note?: string;
  };
  questions: Question[];
  events: RunEvent[];
  results: {
    site_analysis: { summary: string; facts: RunFact[] };
    market_research: {
      summary: string;
      facts: RunFact[];
      research_gaps: string[];
      market_gaps: { business_type: string; missing: string; basis: string }[];
    };
    competitors: CompetitorGroup[];
    segments: {
      summary: string | null;
      groups: SegmentGroup[];
      income_class: { class_id: number | null; confidence: string | null; assumptions: string[] };
    };
    gap_analysis: { summary: string; facts: RunFact[] };
    supervisor: { decision: string; rounds: number; open_issues: string[] };
  };
}

export interface RunIndexEntry {
  id: string;
  site: string;
  started: string;
}

/** The research phase in run order. `stage` groups the agents that run in parallel. */
export const STAGES = [
  {
    name: 'Stage 1 · in parallel',
    agents: [
      { id: 'site_analysis', label: 'Site' },
      { id: 'market_research', label: 'Market' },
      { id: 'competitors', label: 'Competitors' },
    ],
  },
  { name: 'Stage 2', agents: [{ id: 'segments', label: 'Segments' }] },
  {
    name: 'Stage 3 · not built yet',
    agents: [
      { id: 'gap_analysis', label: 'Gap' },
      { id: 'supervisor', label: 'Supervisor' },
    ],
  },
] as const;

export const AGENT_LABEL: Record<string, string> = Object.fromEntries(
  STAGES.flatMap((s) => s.agents.map((a) => [a.id, a.label])),
);

export type AgentState = 'queued' | 'running' | 'asking' | 'done';

export interface Span {
  from: number;
  to: number;
  kind: 'running' | 'asking';
}

/** One agent at replay time `t`: its state and the bars to draw on the timeline. */
export function agentAt(run: RecordedRun, agent: string, t: number) {
  const spans: Span[] = [];
  let state: AgentState = 'queued';
  let since = 0;
  const open = new Set<string>();
  for (const e of run.events) {
    if (e.elapsed_s > t) break;
    if (e.type === 'progress' && e.phase_step_agent === agent) {
      if (e.phase_step === 'started' && state !== 'running') {
        state = 'running';
        since = e.elapsed_s;
      } else if (e.phase_step === 'done') {
        spans.push({ from: since, to: e.elapsed_s, kind: 'running' });
        state = 'done';
      }
    } else if (e.type === 'question' && e.agent === agent) {
      if (state === 'running') spans.push({ from: since, to: e.elapsed_s, kind: 'running' });
      if (state !== 'asking') since = e.elapsed_s;
      open.add(e.escalation_id);
      state = 'asking';
    } else if (e.type === 'answer' && open.delete(e.escalation_id) && !open.size) {
      spans.push({ from: since, to: e.elapsed_s, kind: 'asking' });
      state = 'queued'; // paused until the graph resumes it
    }
  }
  if (state === 'running' || state === 'asking')
    spans.push({ from: since, to: t, kind: state === 'asking' ? 'asking' : 'running' });
  return { state, spans };
}

/** The overall percent and the event lines shown up to `t`. */
export function percentAt(run: RecordedRun, t: number): number {
  let p = 0;
  for (const e of run.events) {
    if (e.elapsed_s > t) break;
    if ('phase_percent' in e) p = e.phase_percent;
  }
  return p;
}

export interface CompetitorSummary {
  count: number;
  direct: number;
  substitute: number;
  rated: number;
  avgRating: number | null;
  reviews: number;
  /** Sorted by review count, the busiest first: the ones people actually visit. */
  ranked: Competitor[];
}

export function summarize(group: CompetitorGroup): CompetitorSummary {
  const list = group.competitors;
  const rated = list.filter((c) => c.rating != null);
  return {
    count: list.length,
    direct: list.filter((c) => c.kind === 'direct').length,
    substitute: list.filter((c) => c.kind === 'substitute').length,
    rated: rated.length,
    avgRating: rated.length ? rated.reduce((s, c) => s + (c.rating ?? 0), 0) / rated.length : null,
    reviews: list.reduce((s, c) => s + (c.reviews ?? 0), 0),
    ranked: [...list].sort((a, b) => (b.reviews ?? 0) - (a.reviews ?? 0)),
  };
}

/** 754.3 → "12:34". */
export const clock = (s: number) => {
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
};
