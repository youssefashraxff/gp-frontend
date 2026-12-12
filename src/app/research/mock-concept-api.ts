import { Injectable } from '@angular/core';
import { Observable, of, Subject, throwError, timer } from 'rxjs';
import { map } from 'rxjs/operators';
import type { Concept } from '../shared/schemas/concept.schema';
import type { ConceptInput } from '../shared/schemas/concept_input.schema';
import type { Escalation } from '../shared/schemas/escalation.schema';
import type { PhaseResult } from '../shared/schemas/phase_result.schema';
import type { ProgressEvent } from '../shared/schemas/progress_event.schema';
import type { Evidence, Fact, ResearchOutput } from '../shared/schemas/research_output.schema';
import { ConceptApi } from './concept-api';
import { AgentField, DEPENDENTS } from './research.model';

type Step = [agent: string, step: string, status?: 'running' | 'waiting_for_expert' | 'done'];

const FIRST_RUN: Step[] = [
  ['site_analysis', 'fetching_roads'],
  ['market_research', 'searching'],
  ['site_analysis', 'computing_sun_path'],
  ['market_research', 'reading_sources'],
  ['market_research', 'summarizing'],
  ['gap_analysis', 'comparing'],
  ['gap_analysis', 'checking_evidence'],
  ['segments', 'searching'],
  ['competitors', 'searching_places'],
  ['segments', 'matching_to_site'],
  ['competitors', 'searching_places', 'waiting_for_expert'],
];
const AFTER_ANSWER: Step[] = [
  ['competitors', 'classifying'],
  ['supervisor', 'reviewing'],
  ['supervisor', 'recommending'],
  ['supervisor', 'done', 'done'],
];
const RERUN: Partial<Record<AgentField, Step>> = {
  gaps: ['gap_analysis', 'comparing'],
  segments: ['segments', 'matching_to_site'],
  competitors: ['competitors', 'classifying'],
  supervisor_review: ['supervisor', 'reviewing'],
};

const ESCALATION_ID = 'esc-demo-1';
const STEP_MS = 1400;

/** Demo backend: plays a scripted run, pauses for one expert question, reruns on edit. */
@Injectable()
export class MockConceptApi extends ConceptApi {
  private readonly events = new Subject<ProgressEvent>();
  private input?: ConceptInput;
  private output?: ResearchOutput;

  start(input: ConceptInput): Observable<Concept> {
    this.input = input;
    this.output = sampleOutput(input);
    const concept: Concept = {
      concept_id: `demo-${Date.now()}`,
      input,
      status: 'in_progress',
      current_phase: 'research',
      created_at: new Date().toISOString(),
    };
    // Start after the caller has subscribed to progress().
    setTimeout(() => this.play(concept.concept_id, FIRST_RUN), STEP_MS);
    return timer(400).pipe(map(() => concept));
  }

  // shortcut: the demo keeps no runs, so a reopened demo run is not found.
  concept(): Observable<Concept> {
    return throwError(() => new Error('The demo keeps no runs.'));
  }

  concepts(): Observable<Concept[]> {
    return of([]);
  }

  progress(): Observable<ProgressEvent> {
    return this.events;
  }

  research(conceptId: string): Observable<PhaseResult> {
    const out = this.output as ResearchOutput;
    const fields = Object.fromEntries(
      Object.entries(out).map(([k, v]) => [
        k,
        // shortcut: no real hashing in the demo; the backend computes content_hash.
        { value: v as Record<string, unknown>, content_hash: 'demo' },
      ]),
    );
    return of({
      concept_id: conceptId,
      phase: 'research',
      version: 1,
      status: 'done',
      built_from: [],
      fields,
    });
  }

  escalation(conceptId: string): Observable<Escalation> {
    const site = this.input?.site;
    return of({
      escalation_id: ESCALATION_ID,
      concept_id: conceptId,
      phase: 'research',
      agent: 'competitors',
      question: 'Does the plot’s entrance face the main road or the side street?',
      reason: 'Two sources disagree, and the answer decides which places count as nearby.',
      context: [
        fact(
          'Opening in the fence',
          'on the main road',
          ev('url', streetView(site), 'Street View beside the plot'),
        ),
        fact('Access point', 'on the side street', ev('url', osm(site), 'OpenStreetMap road data')),
      ],
      choices: ['Main road', 'Side street'],
      allow_free_text: true,
      scorer_score: 0.82,
      status: 'open',
      created_at: new Date().toISOString(),
    });
  }

  answer(conceptId: string, _escalationId: string, answer: string) {
    const out = this.output as ResearchOutput;
    out.competitors.facts.unshift(
      fact('Entrance (expert answer)', answer, ev('escalation', ESCALATION_ID, 'Your answer')),
    );
    setTimeout(() => this.play(conceptId, AFTER_ANSWER), 300);
    return of(null);
  }

  editField(conceptId: string, fieldPath: string, value: unknown) {
    const out = this.output as unknown as Record<string, unknown>;
    out[fieldPath] = value;
    const steps = DEPENDENTS[fieldPath as AgentField].flatMap((f) => (RERUN[f] ? [RERUN[f]] : []));
    setTimeout(() => this.play(conceptId, [...steps, ['supervisor', 'done', 'done']]), 300);
    return of(null);
  }

  private play(conceptId: string, steps: Step[]) {
    steps.forEach(([agent, step, status = 'running'], i) =>
      setTimeout(
        () =>
          this.events.next({
            concept_id: conceptId,
            progress_phase: 'research',
            progress_status: status,
            progress_agent: status === 'done' ? undefined : agent,
            progress_step: step,
            escalation_id: status === 'waiting_for_expert' ? ESCALATION_ID : undefined,
            timestamp: new Date().toISOString(),
          }),
        i * STEP_MS,
      ),
    );
  }

  chat() {
    return of('In the demo I can’t answer questions. Run a study on the backend to chat about it.');
  }
}

const ev = (kind: Evidence['source']['kind'], ref: string, title: string): Evidence => ({
  fact_type: kind === 'function' ? 'computable' : kind === 'escalation' ? 'expert' : 'retrieved',
  source: { kind, ref, title: `${title} (demo)` },
  retrieved_at: new Date().toISOString(),
});
const fact = (label: string, value: unknown, evidence: Evidence, unit?: string): Fact => ({
  label,
  value,
  unit,
  evidence,
});
const osm = (s?: { lat: number; lng: number }) =>
  `https://www.openstreetmap.org/#map=18/${s?.lat ?? 30}/${s?.lng ?? 31}`;
const streetView = (s?: { lat: number; lng: number }) =>
  `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${s?.lat ?? 30},${s?.lng ?? 31}`;

/** Sample research output. Clearly demo data: every source title says so. */
function sampleOutput(input: ConceptInput): ResearchOutput {
  const s = input.site;
  const types = input.business_types?.length ? input.business_types : ['Café'];
  const places = ev(
    'api',
    `Google Places nearby search · ${s.lat},${s.lng} · 1500 m`,
    'Google Places',
  );
  return {
    site_analysis: {
      summary:
        'A corner plot with frontage on two streets. The main-road side gets the afternoon sun.',
      facts: [
        fact('Frontage', 'two streets', ev('url', osm(s), 'OpenStreetMap road data')),
        fact(
          'Afternoon sun',
          'main-road side',
          ev('function', 'sun_path(lat, lng)', 'Sun path model'),
        ),
        fact(
          'Zoning',
          'not checked yet',
          ev('escalation', 'esc-zoning', 'Zoning, asked of the expert'),
        ),
      ],
    },
    market: {
      summary:
        'Residents nearby look for quiet places to work outside home; specialty coffee is growing.',
      facts: [
        fact(
          'Remote-work demand',
          'mentioned often',
          ev('url', 'https://www.facebook.com/groups/', 'Residents group'),
        ),
        fact(
          'Specialty-coffee trend',
          'growing',
          ev('url', 'https://www.google.com/search?q=specialty+coffee+egypt', 'Web search'),
        ),
      ],
    },
    gaps: {
      summary: 'No co-working space within a ten-minute walk, and cafés nearby close early.',
      opportunities: [
        {
          rank: 1,
          business_type: 'co-working',
          concept: 'Café with quiet work space',
          situation: 'missing',
          origin: 'research',
          reason: 'Residents ask for places to work, and none is within a ten-minute walk.',
          demand: {
            score: 4,
            reason: 'Remote work is mentioned often in the residents group.',
            evidence: [fact('Co-working spaces within 800 m', 0, places)],
          },
          competition: {
            score: 5,
            reason: 'No co-working space nearby.',
            evidence: [fact('Co-working spaces within 800 m', 0, places)],
          },
          fit: {
            score: 3,
            reason: 'Ground-floor unit on a quiet street.',
            evidence: [fact('Cafés open after 11 pm', 1, places)],
          },
          total: 12,
        },
      ],
      not_suitable: [],
      dropped: [],
    },
    segments: {
      summary: 'Remote workers from nearby compounds on weekdays; families in the evening.',
      facts: [
        fact(
          'Remote workers',
          'weekday daytime',
          ev('url', 'https://www.facebook.com/groups/', 'Residents group'),
        ),
      ],
    },
    competitors: {
      summary: 'Four cafés in the search radius; none offers work space.',
      facts: [
        fact(
          'Search radius',
          1500,
          ev('function', 'competitor_radius(lat, lng)', 'Radius by area density'),
          'm',
        ),
        fact('Cafés in the radius', 4, places),
      ],
    },
    supervisor_review: {
      decision: 'finish',
      rounds: 1,
      open_issues: ['Zoning is still unconfirmed.'],
    },
    recommended_business_types: [
      ...types.map((t) => ({
        business_type: t,
        origin: 'user' as const,
        reason: 'You asked for it; demand matches the gaps found.',
        evidence: [fact('Co-working spaces within 800 m', 0, places)] as [Fact],
      })),
      {
        business_type: 'Café with work space',
        origin: 'research' as const,
        reason: 'Joins the two gaps: late hours and somewhere to work.',
        evidence: [fact('Cafés open after 11 pm', 1, places)] as [Fact],
      },
    ],
  };
}
