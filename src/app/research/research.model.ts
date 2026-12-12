import { scrubIds } from './reply-text';
import { plainText } from './fact-value';
import type { AgentOutput, Fact } from '../shared/schemas/research_output.schema';
import type { Escalation } from '../shared/schemas/escalation.schema';
import type { ProgressEvent, RunEvent as LogEntry } from '../shared/schemas/progress_event.schema';

/**
 * The six Phase 1 agents in run order (spec 1, decided 2026-12-10). `stage` groups the ones that
 * run in parallel: Site, Market and Competitors together, then Segments, Gaps, the Supervisor.
 */
export const AGENTS = [
  { agent: 'site_analysis', field: 'site_analysis', label: 'Site', stage: 0 },
  { agent: 'market_research', field: 'market', label: 'Market', stage: 0 },
  { agent: 'competitors', field: 'competitors', label: 'Competitors', stage: 0 },
  { agent: 'segments', field: 'segments', label: 'Segments', stage: 1 },
  { agent: 'gap_analysis', field: 'gaps', label: 'Gaps', stage: 2 },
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

/**
 * The agent list from the run log the backend streams (ProgressEvent.events): each agent's own
 * started/done entries, and "needs you" while one of its questions is unanswered.
 */
export function agentsFromLog(log: LogEntry[]): AgentStates {
  const next = initialAgentStates();
  const known = (a: string | undefined): a is AgentName => AGENTS.some((x) => x.agent === a);
  const open = new Map<string, AgentName>();
  for (const e of log) {
    if (e.type === 'progress' && known(e.phase_step_agent)) {
      const step = e.phase_step === 'started' || e.phase_step === 'done' ? undefined : e.phase_step;
      next[e.phase_step_agent] = { state: e.phase_step === 'done' ? 'done' : 'running', step };
    } else if (e.type === 'question' && known(e.agent)) {
      open.set(e.escalation_id ?? '', e.agent);
      next[e.agent] = { state: 'needs_you' };
    } else if (e.type === 'answer') {
      const agent = open.get(e.escalation_id ?? '');
      open.delete(e.escalation_id ?? '');
      // Its last question answered: it waits for the run to resume it.
      if (agent && ![...open.values()].includes(agent)) next[agent] = { state: 'waiting' };
    } else if (e.type === 'run_done') {
      for (const a of AGENTS) next[a.agent] = { state: 'done' };
    }
  }
  return next;
}

/** One line of the live activity feed: what an agent did, and when. */
export interface ActivityLine {
  agent: string;
  text: string;
  t: string;
}

/**
 * The live activity feed from the run log: agents starting and finishing, and the steps they
 * report in between ("Searching the web: …"), oldest first.
 */
export function activityFromLog(log: LogEntry[]): ActivityLine[] {
  const label = (a: string | undefined) => AGENTS.find((x) => x.agent === a)?.label ?? a ?? '';
  return log.flatMap((e): ActivityLine[] => {
    if (e.type !== 'progress' || !e.phase_step) return [];
    const agent = label(e.phase_step_agent);
    const text =
      e.phase_step === 'started'
        ? 'Started'
        : e.phase_step === 'done'
          ? 'Finished'
          : humanize(e.phase_step);
    return [{ agent, text, t: e.t }];
  });
}

/** A log entry's identity, to drop the copies a reconnect sends again. */
export const entryKey = (e: LogEntry) =>
  [e.type, e.t, e.phase_step_agent, e.phase_step, e.escalation_id].join('|');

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
  title:
    fact.evidence.source.title ??
    (fact.evidence.source.kind === 'function'
      ? `Calculated by ${from}`
      : fact.evidence.source.kind === 'escalation'
        ? 'Your answer'
        : fact.evidence.source.ref),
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
  /\s/.test(step)
    ? step // already a sentence ("Searching the web: …")
    : (step.charAt(0).toUpperCase() + step.slice(1)).replaceAll('_', ' ').replace(':', ': ');

/** A fact's value as one short line of text (lists cut to the first few). Never raw JSON. */
export const formatValue = (fact: Fact) =>
  `${plainText(fact.value)}${fact.unit && typeof fact.value !== 'object' ? ' ' + fact.unit : ''}`;

export type { AgentOutput, Fact };

/** A site the user is placing: name and coordinates, null until known. */
export interface SiteDraft {
  name: string;
  lat: number | null;
  lng: number | null;
  /** What the person wants from this site, in their words (sent as `preferences`). */
  goal?: string;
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
    | 'agent'
    | 'chat'
    | 'questions'
    | 'recommendations';
  site?: SiteDraft;
  steps?: ProgressStep[];
  locked?: boolean;
  escalationId?: string;
  /** The questions of one pause, asked together in one card. */
  escalationIds?: string[];
  field?: AgentField;
  /** A chat answer still being written. */
  pending?: boolean;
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

// shortcut: research_result types the saved fields loosely; read them as plain JSON here.
type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/** A competitor's sourced value ({value, source, retrieved_at}) as a fact's evidence. */
const sourcedEvidence = (v: Json | undefined): Fact['evidence'] => ({
  fact_type: 'retrieved',
  source: { kind: 'url', ref: String(v?.['source'] ?? ''), title: 'Google Maps' },
  retrieved_at: String(v?.['retrieved_at'] ?? new Date().toISOString()),
});

/**
 * A saved research field as a card's {summary, facts}. Site, Market and Gaps already have that
 * shape. Competitors and Segments save richer outputs (CompetitorsOutput, SegmentsOutput), so
 * they are summed up here: the busiest places per business type, and the audience summary.
 */
export function outputOf(field: AgentField, value: unknown): AgentOutput | null {
  const v = value as Json | undefined;
  if (!v || typeof v !== 'object') return null;
  if (field === 'competitors' && Array.isArray(v['by_business_type'])) {
    const groups: Json[] = v['by_business_type'];
    // What the search found whatever types were asked (radius, places per category), first:
    // the chat reply's [n] references count these facts.
    const found: Fact[] = v['facts'] ?? [];
    if (!groups.length)
      return { summary: v['summary'] ?? 'No places found around the site.', facts: found };
    const all = groups.flatMap((g) => g['competitors'] ?? []);
    const reviews = (c: Json) => Number(c['review_count']?.['value']) || 0;
    const facts: Fact[] = groups.flatMap((g) =>
      [...(g['competitors'] ?? [])]
        .sort((a: Json, b: Json) => reviews(b) - reviews(a))
        .slice(0, 3)
        .map((c: Json) => ({
          label: `${c['name']} (${g['business_type']})`,
          value: [
            typeof c['rating']?.['value'] === 'number' ? `${c['rating']['value']}★` : null,
            reviews(c) ? `${reviews(c)} reviews` : null,
          ]
            .filter(Boolean)
            .join(', '),
          evidence: sourcedEvidence(c['rating']),
        })),
    );
    const types = groups.map((g) => `${g['business_type']} (${g['competitors']?.length ?? 0})`);
    return {
      summary:
        v['summary'] ??
        `${all.length} ${all.length === 1 ? 'place' : 'places'} nearby: ${types.join(', ')}. The busiest, by reviews, are in the full report.`,
      facts: [...found, ...facts],
    };
  }
  if (field === 'segments' && !('facts' in v)) {
    const lean = v['class_lean'] ?? {};
    const summary = [
      v['audience']?.['summary'],
      lean['class_id'] != null
        ? `Income class ${lean['class_id']} (${lean['confidence']} confidence).`
        : null,
    ]
      .filter(Boolean)
      .join(' ');
    return { summary: summary || 'No audience found.', facts: [] };
  }
  if (field === 'gaps' && Array.isArray(v['opportunities'])) {
    // GapsOutput: the card counts the sources behind every score; the report lists the ranking.
    const seen = new Set<string>();
    const facts: Fact[] = [
      ...v['opportunities'].flatMap((o: Json) =>
        ['demand', 'competition', 'fit'].flatMap((k) => o[k]?.['evidence'] ?? []),
      ),
      ...(v['not_suitable'] ?? []).flatMap((n: Json) => n['evidence'] ?? []),
    ].filter((f: Fact) => {
      const key = `${f.label}|${f.evidence.source.ref}`;
      return !seen.has(key) && !!seen.add(key);
    });
    return { summary: v['summary'] ?? '', facts };
  }
  return { summary: v['summary'] ?? '', facts: v['facts'] ?? [] };
}

/** The audience statements Segments makes, by group, with internal ids taken out. */
export function audienceOf(value: unknown): { label: string; statements: string[] }[] {
  const a = (value as Json | undefined)?.['audience'] as Json | undefined;
  if (!a) return [];
  const groups = (key: string): Json[] => (Array.isArray(a[key]) ? a[key] : []);
  const said = (g: Json) => (g['statements'] ?? []).map((st: Json) => scrubIds(String(st['text'])));
  return [
    ...groups('age_groups').map((g) => ({ label: `Age: ${g['label']}`, statements: said(g) })),
    ...(a['gender']
      ? [{ label: `Gender: ${a['gender']['lean']}`, statements: said(a['gender']) }]
      : []),
    ...groups('household_types').map((g) => ({ label: String(g['label']), statements: said(g) })),
    ...groups('lifestyle_and_spending').map((g) => ({
      label: String(g['label']),
      statements: said(g),
    })),
  ].filter((g) => g.statements.length);
}

/**
 * The facts a chat reply's [n] references count, in the backend's order (reply.py
 * `facts_of`): the result's own facts, then the evidence behind Gap's scores, at most 80.
 */
export function replyFacts(value: unknown): Fact[] {
  const v = value as Json | undefined;
  if (!v || typeof v !== 'object') return [];
  const facts: Json[] = [...(v['facts'] ?? [])];
  for (const o of v['opportunities'] ?? [])
    for (const k of ['demand', 'competition', 'fit']) facts.push(...(o[k]?.['evidence'] ?? []));
  for (const n of v['not_suitable'] ?? []) facts.push(...(n['evidence'] ?? []));
  return facts.filter((f) => f && typeof f === 'object' && f['label']).slice(0, 80) as Fact[];
}
