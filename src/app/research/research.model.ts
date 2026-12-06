import type { AgentOutput, Fact } from '../shared/schemas/research_output.schema';
import type { Escalation } from '../shared/schemas/escalation.schema';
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

/** One source as the Sources tab shows it. `from` is the card or subproblem it came from. */
export interface SourceView {
  id: string;
  title: string;
  url: string | null;
  date: string | null;
  snippet: string;
  from: string;
  /** Checklist section code ("MD"), or '' when unknown. */
  section: string;
}

/** The research sections, in checklist order. Checklist ids start with the code ("MD2"). */
export const SECTIONS = [
  { code: 'SF', name: 'Strategy fit' },
  { code: 'MD', name: 'Market size' },
  { code: 'AP', name: 'Area projects' },
  { code: 'DS', name: 'Demand' },
  { code: 'SU', name: 'Supply' },
  { code: 'PR', name: 'Prices' },
] as const;

/** The section a text is about: the code of its first checklist id, or ''. */
export const sectionOf = (text: string) => /\b([A-Z]{2})\d/.exec(text)?.[1] ?? '';
export const sectionName = (code: string) => SECTIONS.find((s) => s.code === code)?.name ?? 'Other';

/** Groups items by section in checklist order; anything unknown goes last, under Other. */
export function bySection<T>(items: T[], codeOf: (item: T) => string) {
  const known: string[] = SECTIONS.map((s) => s.code);
  const code = (i: T) => (known.includes(codeOf(i)) ? codeOf(i) : '');
  return [...known, '']
    .map((c) => ({ code: c, name: sectionName(c), items: items.filter((i) => code(i) === c) }))
    .filter((g) => g.items.length);
}

const MONTHS = 'Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec';
// A number with its currency or unit ("EGP 232,000", "3.6 million sq m", "6.8%"), not a day of a date.
const NUMBER = new RegExp(
  `(?:(?:EGP|USD|AED|US\\$|\\$)\\s?)?\\b\\d(?:[\\d,]*\\d)?(?:\\.\\d+)?(?![\\d,.]?\\d)(?![A-Za-z])` +
    `(?:\\s?(?:million|billion|bn))?(?:\\s?(?:%|percent|sq\\s?m|m²))?(?!\\s?(?:${MONTHS}))`,
  'g',
);

/** Splits a claim so its numbers can be emphasised. Bare years stay plain text. */
export function numberParts(text: string) {
  const parts: { text: string; num: boolean }[] = [];
  let last = 0;
  for (const m of text.matchAll(NUMBER)) {
    if (/^(19|20)\d\d$/.test(m[0])) continue;
    if (m.index > last) parts.push({ text: text.slice(last, m.index), num: false });
    parts.push({ text: m[0], num: true });
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last), num: false });
  return parts;
}

/** "https://www.bayut.eg/x" → "bayut.eg" */
export function domainOf(url: string | null) {
  try {
    return url ? new URL(url).hostname.replace(/^www\./, '') : '';
  } catch {
    return '';
  }
}

/** Why a source is weak, besides having no date: social media or a property listing. */
export function weakness(url: string | null) {
  const host = domainOf(url);
  if (/(^|\.)(facebook|instagram|linkedin|youtube)\./.test(host)) return 'Social media';
  if (/(^|\.)(bayut|propertyfinder|dubizzle)\./.test(host)) return 'Listing site';
  return null;
}

/** The first line of prose in a markdown answer, without markup: a step's one-line preview. */
export const previewOf = (md: string) =>
  (md.split('\n').find((l) => l.trim() && !l.trim().startsWith('#')) ?? '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*_`>]/g, '')
    .replace(/^\s*[-\d.]+\s+/, '')
    .trim();

/** A schema fact's evidence as a source. */
export const factSource = (fact: Fact, from: string): SourceView => ({
  id: `${from}|${fact.label}|${fact.evidence.source.ref}`,
  title: fact.evidence.source.title ?? fact.evidence.source.ref,
  url: /^https?:\/\//.test(fact.evidence.source.ref) ? fact.evidence.source.ref : null,
  date: fact.evidence.retrieved_at.slice(0, 10),
  snippet: `${fact.label}: ${formatValue(fact)}`,
  from,
  section: '',
});

/** One step an agent reports in the chat. `body` is markdown. */
export interface ProgressStep {
  agent: string;
  label: string;
  /** Checklist section code, for research steps. */
  section?: string;
  detail?: string;
  list?: string[];
  body?: string;
}

/** A sentence-level claim with the ids of the sources behind it. */
export interface Claim {
  text: string;
  sourceIds: string[];
  asOf?: string;
}

/** An agent's closing result: the summary, its claims and its gaps (with checklist ids). */
export interface AgentResult {
  agent: string;
  summary: string;
  claims: Claim[];
  questions: number;
  /** What the agent could not find out (research gaps). */
  gaps: { id: string | null; text: string }[];
  /** What the market is missing: openings for the site, with the evidence behind each. */
  marketGaps: MarketGap[];
}

/** A gap in the market (not in the research): a business the area lacks, and why we think so. */
export interface MarketGap {
  businessType: string;
  missing: string;
  basis: string;
  sourceIds: string[];
}

/** A file listed in the Documents tab. */
export interface DocView {
  name: string;
  meta: string;
  href: string;
  file: string;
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
  kind?:
    | 'text'
    | 'site'
    | 'run'
    | 'steps'
    | 'question'
    | 'findings'
    | 'result'
    | 'claims'
    | 'gaps'
    | 'market-gaps'
    | 'report'
    | 'recommendations';
  site?: SiteDraft;
  steps?: ProgressStep[];
  locked?: boolean;
  escalationId?: string;
  field?: AgentField;
}

/** A finished or recorded conversation the store can open from the chat list. */
export interface Conversation {
  id: string;
  title: string;
  subtitle: string;
  messages: Omit<Message, 'id'>[];
  sources: SourceView[];
  escalations: Escalation[];
  result: AgentResult | null;
  documents: DocView[];
  /** Why answering is off, when it is. */
  readOnly?: string;
}
