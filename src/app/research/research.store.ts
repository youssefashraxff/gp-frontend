import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { Subscription } from 'rxjs';
import type { Concept } from '../shared/schemas/concept.schema';
import type { ConceptInput } from '../shared/schemas/concept_input.schema';
import type { Escalation } from '../shared/schemas/escalation.schema';
import type { PhaseStatus, ProgressEvent } from '../shared/schemas/progress_event.schema';
import type {
  RecommendedBusinessType,
  SupervisorReview,
} from '../shared/schemas/research_output.schema';
import { ConceptApi } from './concept-api';
import {
  AgentField,
  AgentOutput,
  AGENTS,
  AgentStates,
  applyProgress,
  DEPENDENTS,
  initialAgentStates,
  SourcedFact,
} from './research.model';

/** State of the one study on screen. Signals only; components read, the store talks to the API. */
@Injectable({ providedIn: 'root' })
export class ResearchStore {
  private readonly api = inject(ConceptApi);
  private sub?: Subscription;

  readonly concept = signal<Concept | null>(null);
  readonly starting = signal(false);
  readonly phaseStatus = signal<PhaseStatus | null>(null);
  readonly lastEvent = signal<ProgressEvent | null>(null);
  readonly agents = signal<AgentStates>(initialAgentStates());
  readonly escalation = signal<Escalation | null>(null);
  readonly answering = signal(false);
  readonly fields = signal<Record<string, unknown> | null>(null);
  readonly rerunning = signal<AgentField[]>([]);
  readonly error = signal<string | null>(null);
  readonly selectedSource = signal<SourcedFact | null>(null);

  readonly running = computed(() => {
    const s = this.phaseStatus();
    return s === 'queued' || s === 'running';
  });

  /** Every fact on the cards, in card order: the Sources tab. */
  readonly sources = computed<SourcedFact[]>(() =>
    AGENTS.flatMap((a) =>
      (this.output(a.field)?.facts ?? []).map((fact) => ({ fact, from: a.label })),
    ),
  );

  constructor() {
    inject(DestroyRef).onDestroy(() => this.sub?.unsubscribe());
  }

  // shortcut: PhaseResult.fields is typed as plain objects; cast to the research_output shapes.
  output(field: AgentField): AgentOutput | null {
    if (field === 'supervisor_review') return null;
    return (this.fields()?.[field] as AgentOutput | undefined) ?? null;
  }
  review = () => (this.fields()?.['supervisor_review'] as SupervisorReview | undefined) ?? null;
  recommended = () =>
    (this.fields()?.['recommended_business_types'] as RecommendedBusinessType[] | undefined) ?? [];

  start(input: ConceptInput) {
    this.reset();
    this.starting.set(true);
    this.api.start(input).subscribe({
      next: (concept) => {
        this.starting.set(false);
        this.concept.set(concept);
        this.phaseStatus.set('queued');
        this.listen(concept.concept_id);
      },
      error: () => {
        this.starting.set(false);
        this.error.set('The research could not start. Check the connection and try again.');
      },
    });
  }

  answer(text: string) {
    const c = this.concept();
    const e = this.escalation();
    if (!c || !e || !text.trim()) return;
    this.answering.set(true);
    this.api.answer(c.concept_id, e.escalation_id, text.trim()).subscribe({
      next: () => {
        this.answering.set(false);
        this.escalation.set(null);
      },
      error: () => {
        this.answering.set(false);
        this.error.set('Your answer was not sent. Try again.');
      },
    });
  }

  edit(field: AgentField, summary: string) {
    const c = this.concept();
    const current = this.output(field);
    if (!c || !current) return;
    this.rerunning.set(DEPENDENTS[field]);
    this.api.editField(c.concept_id, field, { ...current, summary }).subscribe({
      error: () => {
        this.rerunning.set([]);
        this.error.set('The change was not saved. Try again.');
      },
    });
  }

  reset() {
    this.sub?.unsubscribe();
    this.concept.set(null);
    this.phaseStatus.set(null);
    this.lastEvent.set(null);
    this.agents.set(initialAgentStates());
    this.escalation.set(null);
    this.fields.set(null);
    this.rerunning.set([]);
    this.error.set(null);
    this.selectedSource.set(null);
  }

  private listen(conceptId: string) {
    this.sub = this.api.progress(conceptId).subscribe({
      next: (event) => this.onEvent(event),
      error: () => this.error.set('Lost the live connection to the research.'),
    });
  }

  private onEvent(event: ProgressEvent) {
    this.lastEvent.set(event);
    this.phaseStatus.set(event.progress_status);
    // During a rerun the earlier, finished agents stay done.
    if (!this.rerunning().length) this.agents.update((a) => applyProgress(a, event));
    const c = this.concept();
    if (!c) return;
    if (event.progress_status === 'waiting_for_expert' && event.escalation_id) {
      this.api
        .escalation(c.concept_id, event.escalation_id)
        .subscribe((e) => this.escalation.set(e));
    }
    if (event.progress_status === 'done') {
      this.api.research(c.concept_id).subscribe({
        next: (r) => {
          this.fields.set(
            Object.fromEntries(Object.entries(r.fields).map(([k, f]) => [k, f.value])),
          );
          this.rerunning.set([]);
        },
        error: () => this.error.set('The results could not be loaded. Reload to try again.'),
      });
    }
    if (event.progress_status === 'failed') {
      this.error.set(event.message ?? 'The research stopped because of an error.');
    }
  }
}
