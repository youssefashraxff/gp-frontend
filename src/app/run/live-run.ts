// Live mode of the run dashboard: start a research run on gp-backend and draw it as it happens.
//
// The backend's WebSocket (/ws/concept/<id>) sends a ProgressEvent whenever something changes;
// its `events` are the run-log entries new since the last message (the first message after
// connecting has all of them). They have the same shape as a recorded run's events, with a
// clock time `t` instead of `elapsed_s`, so the replay code draws a live run unchanged.

import { signal } from '@angular/core';
import { environment } from '../../environments/environment';
import type { Concept, ConceptInput } from '../shared/schemas/concept.schema';
import type { PhaseResult } from '../shared/schemas/phase_result.schema';
import type { ProgressEvent, RunEvent as LiveEvent } from '../shared/schemas/progress_event.schema';
import type { Question, RecordedRun, RunEvent, RunFact } from './run.model';

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/** A live run log entry → the dashboard's event, timed from the run's start. */
export function toRunEvent(e: LiveEvent, start: number): RunEvent {
  const elapsed_s = Math.max(0, Math.round((Date.parse(e.t) - start) / 100) / 10);
  switch (e.type) {
    case 'progress':
      return {
        type: 'progress',
        elapsed_s,
        phase_step_agent: e.phase_step_agent ?? '',
        phase_step: e.phase_step ?? '',
        phase_percent: e.phase_percent ?? 0,
      };
    case 'question':
      return { type: 'question', elapsed_s, escalation_id: e.escalation_id!, agent: e.agent ?? '' };
    case 'answer':
      return { type: 'answer', elapsed_s, escalation_id: e.escalation_id! };
    case 'run_done':
      return { type: 'run_done', elapsed_s, phase_percent: 100 };
    default:
      return { type: 'run_failed', elapsed_s, message: e.message ?? 'The run stopped.' };
  }
}

/** The questions in a run log, each with its answer once it came. */
export function questionsOf(log: LiveEvent[]): (Question & { why?: string; choices: string[] })[] {
  const answers = new Map(
    log.filter((e) => e.type === 'answer').map((e) => [e.escalation_id, e.answer ?? null]),
  );
  return log
    .filter((e) => e.type === 'question')
    .map((e) => ({
      escalation_id: e.escalation_id!,
      agent: e.agent ?? '',
      question: e.question ?? '',
      why: e.why,
      choices: e.choices ?? [],
      answer: answers.get(e.escalation_id) ?? null,
    }));
}

// --- The saved research result → the dashboard's results (same as scripts/export_run.py) ---

const val = (x: unknown) => (x && typeof x === 'object' && 'value' in x ? (x as Json)['value'] : x);
const num = (x: unknown) => {
  const v = val(x);
  return typeof v === 'number' ? v : null;
};

function facts(block: Json | undefined): RunFact[] {
  return (block?.['facts'] ?? []).map((f: Json) => {
    const src = f['evidence']?.['source'] ?? {};
    const ref: string = src['ref'] ?? '';
    return {
      label: f['label'],
      value: ['string', 'number'].includes(typeof f['value']) ? f['value'] : null,
      source: {
        type: f['evidence']?.['fact_type'] ?? null,
        title: src['title'] || ref,
        url: ref.startsWith('http') ? ref : null,
      },
    };
  });
}

const statements = (g: Json) =>
  (g['statements'] ?? []).map((s: Json) => ({
    text: s['text'],
    kind: s['kind'] ?? null,
    confidence: s['confidence'] ?? null,
  }));

function segments(seg: Json = {}): RecordedRun['results']['segments'] {
  const a = seg['audience'] ?? {};
  const groups = [];
  for (const [key, topic] of [
    ['age_groups', 'Age'],
    ['household_types', 'Households'],
    ['lifestyle_and_spending', 'Lifestyle and spending'],
  ])
    for (const g of a[key] ?? [])
      groups.push({ topic, label: g['label'] ?? null, statements: statements(g) });
  for (const [key, topic] of [
    ['gender', 'Gender'],
    ['housing_fit', 'Housing fit'],
  ]) {
    const g = a[key] ?? {};
    if (g['statements']?.length)
      groups.push({ topic, label: g['lean'] ?? g['agreement'] ?? null, statements: statements(g) });
  }
  const lean = seg['class_lean'] ?? {};
  return {
    summary: a['summary'] ?? seg['summary'] ?? null,
    groups,
    income_class: {
      class_id: lean['class_id'] ?? null,
      confidence: lean['confidence'] ?? null,
      assumptions: lean['assumptions'] ?? [],
    },
  };
}

export function resultsOf(fields: Json): RecordedRun['results'] {
  const site = fields['site_analysis'] ?? {};
  const market = fields['market'] ?? {};
  const review = fields['supervisor_review'] ?? {};
  return {
    site_analysis: { summary: site['summary'] ?? '', facts: facts(site) },
    market_research: {
      summary: market['summary'] ?? '',
      facts: facts(market),
      // Not in the saved result yet (backend: research_flow_wiring "MarketOutput" mismatch).
      research_gaps: market['gaps'] ?? [],
      market_gaps: market['market_gaps'] ?? [],
    },
    competitors: (fields['competitors']?.['by_business_type'] ?? []).map((b: Json) => ({
      business_type: b['business_type'],
      competitors: (b['competitors'] ?? []).map((c: Json) => {
        const rating = c['rating'] ?? {};
        return {
          name: c['name'],
          kind: c['kind'] ?? null,
          rating: num(rating),
          reviews: num(c['review_count']),
          address: c['location']?.['address'] ?? null,
          url: String(rating['source'] ?? '').startsWith('http') ? rating['source'] : null,
        };
      }),
    })),
    segments: segments(fields['segments']),
    gap_analysis: { summary: fields['gaps']?.['summary'] ?? '', facts: facts(fields['gaps']) },
    supervisor: {
      decision: review['decision'] ?? '',
      rounds: review['rounds'] ?? 0,
      open_issues: review['open_issues'] ?? [],
    },
  };
}

// --- Talking to gp-backend ------------------------------------------------------------------

const api = environment.apiUrl;
const inputKey = (id: string) => `live-run-input:${id}`;

/** POST /concept. Keeps the input in this browser, since no route returns it yet. */
export async function startRun(input: ConceptInput): Promise<Concept> {
  const res = await fetch(`${api}/concept`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error('The research could not start. Is the backend running?');
  const concept: Concept = await res.json();
  localStorage.setItem(inputKey(concept.concept_id), JSON.stringify(input));
  return concept;
}

const RECONNECT_MS = 2000;

/** One live run: its log, status and results as signals, fed by the WebSocket. */
export class LiveRun {
  readonly log = signal<LiveEvent[]>([]);
  readonly status = signal<ProgressEvent['progress_status']>('queued');
  readonly fields = signal<Json | null>(null);
  readonly error = signal<string | null>(null);
  readonly input: RecordedRun['input'];
  private socket: WebSocket | null = null;
  private closed = false;

  constructor(readonly conceptId: string) {
    const saved = localStorage.getItem(inputKey(conceptId));
    const input: ConceptInput = saved
      ? JSON.parse(saved)
      : { site: { name: conceptId, lat: 0, lng: 0 } };
    this.input = {
      site: { name: input.site.name ?? 'Unnamed site', lat: input.site.lat, lng: input.site.lng },
      business_types: input.business_types ?? [],
      preferences: input.preferences ?? '',
    };
    this.connect();
  }

  private connect() {
    // Each new connection starts with the whole log, so it replaces what we had.
    let first = true;
    const ws = new WebSocket(`${environment.wsUrl}/ws/concept/${this.conceptId}`);
    this.socket = ws;
    ws.onmessage = (m) => {
      const event: ProgressEvent = JSON.parse(m.data);
      const entries = event.events ?? [];
      this.log.update((log) => (first ? entries : [...log, ...entries]));
      first = false;
      this.status.set(event.progress_status);
      this.error.set(null);
      if (event.progress_step === 'not_found') this.fail('No run with this id.');
      else if (event.progress_status === 'failed')
        this.fail(event.message ?? 'The research stopped because of an error.');
      else if (event.progress_status === 'done') void this.loadResults();
    };
    ws.onclose = (e) => {
      if (this.closed || e.code === 1000 || e.code === 4404) return;
      this.error.set('Lost the live connection. Reconnecting…');
      setTimeout(() => !this.closed && this.connect(), RECONNECT_MS);
    };
  }

  private fail(message: string) {
    this.error.set(message);
    this.closed = true;
  }

  private async loadResults() {
    this.closed = true; // the server closes the socket once the run is done
    const res = await fetch(`${api}/concept/${this.conceptId}/phase/research`);
    if (!res.ok) return this.error.set('The results could not be loaded. Reload to try again.');
    const result: PhaseResult = await res.json();
    this.fields.set(
      Object.fromEntries(Object.entries(result.fields).map(([k, f]) => [k, f.value as unknown])),
    );
  }

  /** POST the expert's answer; the run log shows it once the workflow has it. */
  async answer(escalationId: string, answer: string): Promise<void> {
    const res = await fetch(
      `${api}/concept/${this.conceptId}/escalation/${encodeURIComponent(escalationId)}/answer`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answer }),
      },
    );
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      throw new Error(body?.detail ?? 'The answer was not sent. Try again.');
    }
  }

  close() {
    this.closed = true;
    this.socket?.close();
  }
}
