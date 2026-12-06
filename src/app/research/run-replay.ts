import type { Escalation } from '../shared/schemas/escalation.schema';
import {
  AgentResult,
  Conversation,
  humanize,
  Message,
  ProgressStep,
  sectionName,
  sectionOf,
  SourceView,
} from './research.model';

// The market agent's run dump from gp-backend (runs/market/*.json). A debug file, not an API
// contract, so gp-schemas has no type for it.
interface RunSource {
  id: string;
  url: string;
  title: string;
  snippet: string;
  date: string | null;
  subproblem: string;
}
interface Run {
  task: string;
  started_at: string;
  steps: { node: string; output: Record<string, unknown> }[];
}
interface Solve {
  answers: { subproblem: string; answer: string }[];
  sources: RunSource[];
}
interface Synthesis {
  facts: { claim: string; source_ids: string[]; as_of?: string }[];
  escalations: { question: string; choices: string[] }[];
  gaps: string[];
  /** Newer runs split market gaps (openings) from research gaps (what wasn't found). */
  market_gaps?: { business_type: string; missing: string; basis: string }[];
  summary: string;
}

export const RUN_URL = 'runs/market-run.json';
// The phase's results as the backend exports them (GET /concept/{id}/phase/{phase}/pdf),
// rendered from this run with app/shared/pdf.py for the static preview.
const PDF_URL = 'runs/market-research.pdf';
/** "Site: Heaven Beach resort, Ain Sokhna (Galala …) (29.48, 32.42)\n…" → "Heaven Beach resort, Ain Sokhna". */
export const siteName = (task: string) =>
  /^Site:\s*([^(\n]+)/m
    .exec(task)?.[1]
    .trim()
    .replace(/,\s*Egypt$/, '') || 'Recorded run';
const AGENT = 'market_research';

/** "Market size and customers (market_division): …" → "Market size and customers". */
export const shortName = (subproblem: string) =>
  humanize(subproblem.split(/\s*[(:]/)[0].trim()) || 'Subproblem';

/** "MD2: text" → { id: 'MD2', text }. */
export const splitGap = (gap: string) => {
  const m = /^([A-Z]+\d+)\s*:\s*(.*)$/s.exec(gap);
  return m ? { id: m[1], text: m[2] } : { id: null, text: gap };
};

/**
 * Turns a recorded market-agent run into a conversation: the same messages, sources, questions
 * and documents a live run puts in the store, so no component knows it is a replay.
 */
export function replayRun(run: Run): Conversation {
  const out = (node: string) => run.steps.find((s) => s.node === node)?.output;
  const plan = (out('plan')?.['subproblems'] as string[] | undefined) ?? [];
  const solves = run.steps
    .filter((s) => s.node === 'solve')
    .map((s) => s.output as unknown as Solve);
  const syn = (out('synthesize')?.['output'] as Synthesis | undefined) ?? null;

  const sources: SourceView[] = solves.flatMap((s) =>
    s.sources.map((src) => ({
      id: src.id,
      title: src.title || src.url,
      url: src.url || null,
      date: src.date,
      snippet: src.snippet,
      from: shortName(src.subproblem),
      section: sectionOf(src.subproblem),
    })),
  );

  const conceptId = `replay-${run.started_at}`;
  const escalations: Escalation[] = (syn?.escalations ?? []).map((e, i) => ({
    escalation_id: `${conceptId}-q${i + 1}`,
    concept_id: conceptId,
    phase: 'research',
    agent: AGENT,
    question: e.question,
    context: [],
    // shortcut: the schema allows 2–4 choices; a run with more shows the first four.
    choices: e.choices.slice(0, 4) as Escalation['choices'],
    allow_free_text: true,
    status: 'open',
    created_at: run.started_at,
  }));

  const result: AgentResult | null = syn && {
    agent: AGENT,
    summary: syn.summary,
    claims: syn.facts.map((f) => ({ text: f.claim, sourceIds: f.source_ids, asOf: f.as_of })),
    questions: escalations.length,
    gaps: syn.gaps.map(splitGap),
    marketGaps: (syn.market_gaps ?? []).map((g) => ({
      businessType: g.business_type,
      missing: g.missing,
      // The ids move to source chips; the sentence reads without them.
      basis: g.basis.replace(/\s*\[(S\d+(?:\s*,\s*S\d+)*)\]/g, '').trim(),
      sourceIds: [...g.basis.matchAll(/S\d+/g)].map((m) => m[0]),
    })),
  };

  // A section's name when the subproblem names a checklist id, else its own short name.
  const named = (subproblem: string) =>
    sectionOf(subproblem) ? sectionName(sectionOf(subproblem)) : shortName(subproblem);
  const steps: ProgressStep[] = [
    {
      agent: AGENT,
      label: 'Planning',
      detail: `${plan.length} subproblems`,
      list: plan.map(named),
    },
    ...solves.map((s) => {
      const sub = s.answers[0]?.subproblem ?? '';
      return {
        agent: AGENT,
        label: named(sub),
        section: sectionOf(sub),
        detail: `${s.sources.length} ${s.sources.length === 1 ? 'source' : 'sources'}`,
        body: s.answers.map((a) => a.answer).join('\n\n'),
      };
    }),
    ...(syn ? [{ agent: AGENT, label: 'Writing the result' }] : []),
  ];

  const say = (kind: Message['kind'], extra: Partial<Message> = {}): Omit<Message, 'id'> => ({
    role: 'assistant',
    kind,
    text: '',
    ...extra,
  });
  // Read order: the summary, what the market lacks, each section, what is missing, how, then questions.
  const messages: Omit<Message, 'id'>[] = [
    { role: 'user', text: run.task },
    ...(result
      ? [
          say('result'),
          ...(result.marketGaps.length ? [say('market-gaps')] : []),
          say('claims'),
          say('gaps'),
        ]
      : []),
    say('steps', { steps }),
    // Last: what needs the user, once they've read what was found.
    ...escalations.map((e, i) =>
      say('question', {
        escalationId: e.escalation_id,
        text: i
          ? ''
          : `${escalations.length === 1 ? 'One question' : `${escalations.length} questions`} for you before the next phase.`,
      }),
    ),
  ];

  return {
    id: conceptId,
    title: siteName(run.task),
    subtitle: `Phase 1 · Research · ${run.started_at.slice(0, 16).replace('T', ' ')}`,
    messages,
    sources,
    escalations,
    result,
    documents: [
      {
        name: 'Market research results',
        meta: 'Summary, market gaps, facts, questions and sources',
        href: PDF_URL,
        file: 'market-research.pdf',
      },
    ],
    readOnly: 'Recorded run: answering is off',
  };
}

/** Loads the recorded run and opens it as a chat. */
export async function openReplay(open: (c: Conversation) => void, onError: (e: string) => void) {
  try {
    const res = await fetch(RUN_URL, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    open(replayRun(await res.json()));
  } catch (e) {
    onError(`Couldn’t load ${RUN_URL} (${(e as Error).message}). Check the file is valid JSON.`);
  }
}
