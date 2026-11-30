import type { AgentOutput, Fact } from '../shared/schemas/research_output.schema';
import type { ProgressEvent } from '../shared/schemas/progress_event.schema';

/** The six Phase 1 agents in run order (spec 1). `stage` groups the ones that run in parallel. */
export const AGENTS = [
  { agent: 'site_analysis', field: 'site_analysis', label: 'Site', stage: 0 },
  { agent: 'market_research', field: 'market', label: 'Market', stage: 0 },
  { agent: 'gap_analysis', field: 'gaps', label: 'Gaps', stage: 1 },
  { agent: 'segments', field: 'segments', label: 'Segments', stage: 2 },
  { agent: 'competitors', field: 'competitors', label: 'Competitors', stage: 2 },
  { agent: 'supervisor', field: 'supervisor_review', label: 'Supervisor', stage: 3 },
] as const;

export type AgentName = (typeof AGENTS)[number]['agent'];
export type AgentField = (typeof AGENTS)[number]['field'];
export type AgentRunState = 'waiting' | 'running' | 'needs_you' | 'done';

/** What reruns when a field is edited (spec 5.5). */
export const DEPENDENTS: Record<AgentField, AgentField[]> = {
  site_analysis: ['gaps', 'segments', 'competitors', 'supervisor_review'],
  market: ['gaps', 'segments', 'competitors', 'supervisor_review'],
  gaps: ['segments', 'competitors', 'supervisor_review'],
  segments: ['supervisor_review'],
  competitors: ['supervisor_review'],
  supervisor_review: [],
};

export type AgentStates = Record<AgentName, { state: AgentRunState; step?: string }>;

export const initialAgentStates = (): AgentStates =>
  Object.fromEntries(AGENTS.map((a) => [a.agent, { state: 'waiting' }])) as AgentStates;

/**
 * Applies one progress event to the agent list. The spec has no "agent finished" event, so an
 * agent counts as done once an agent of a later stage starts, or the phase is done.
 */
export function applyProgress(prev: AgentStates, event: ProgressEvent): AgentStates {
  const next = { ...prev };
  if (event.progress_status === 'done') {
    for (const a of AGENTS) next[a.agent] = { state: 'done' };
    return next;
  }
  const current = AGENTS.find((a) => a.agent === event.progress_agent);
  if (!current) return next;
  for (const a of AGENTS) {
    if (a.stage < current.stage) next[a.agent] = { state: 'done' };
  }
  next[current.agent] = {
    state: event.progress_status === 'waiting_for_expert' ? 'needs_you' : 'running',
    step: event.progress_step,
  };
  return next;
}

/** A fact plus the card it belongs to, for the Sources tab. */
export interface SourcedFact {
  fact: Fact;
  from: string;
}

/** "fetching_roads" → "Fetching roads" */
export const humanize = (step: string) =>
  (step.charAt(0).toUpperCase() + step.slice(1)).replaceAll('_', ' ').replace(':', ': ');

export const formatValue = (fact: Fact) =>
  `${typeof fact.value === 'object' ? JSON.stringify(fact.value) : String(fact.value)}${
    fact.unit ? ' ' + fact.unit : ''
  }`;

export type { AgentOutput, Fact };

/** A site the user is placing: name and coordinates, null until known. */
export interface SiteDraft {
  name: string;
  lat: number | null;
  lng: number | null;
}

/**
 * One chat message. Assistant messages carry a `kind`: the component the chat draws for it.
 * Live data (agents, findings) is read from the store, so messages stay small.
 */
export interface Message {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  kind?: 'text' | 'site' | 'run' | 'question' | 'findings' | 'report' | 'recommendations';
  site?: SiteDraft;
  locked?: boolean;
  escalationId?: string;
  field?: AgentField;
}
