import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { concatMap, from, Subscription, toArray } from 'rxjs';
import type { Concept } from '../shared/schemas/concept.schema';
import type { Escalation } from '../shared/schemas/escalation.schema';
import type {
  PhaseStatus,
  ProgressEvent,
  RunEvent as LogEntry,
} from '../shared/schemas/progress_event.schema';
import type {
  RecommendedBusinessType,
  SupervisorReview,
} from '../shared/schemas/research_output.schema';
import { ChatTurn, ConceptApi } from './concept-api';
import { findPlace, goalOf } from './places';
import {
  AgentField,
  AgentOutput,
  AGENTS,
  AgentStates,
  agentsFromLog,
  activityFromLog,
  ActivityLine,
  applyProgress,
  Conversation,
  DEPENDENTS,
  entryKey,
  factSource,
  initialAgentStates,
  Message,
  outputOf,
  SiteDraft,
  SourceView,
} from './research.model';

let nextId = 0;

/**
 * The conversation and the study behind it. Components read signals; only the store talks to
 * the API. Every assistant reply is a message kind the chat knows how to draw (generative UI
 * from a fixed set of components).
 */
@Injectable({ providedIn: 'root' })
export class ResearchStore {
  private readonly api = inject(ConceptApi);
  private sub?: Subscription;

  readonly messages = signal<Message[]>([]);
  readonly concept = signal<Concept | null>(null);
  readonly starting = signal(false);
  readonly phaseStatus = signal<PhaseStatus | null>(null);
  readonly lastEvent = signal<ProgressEvent | null>(null);
  readonly agents = signal<AgentStates>(initialAgentStates());
  /** The question the composer answers: the first open one, while the run waits for it. */
  readonly escalation = computed(() => {
    const status = this.phaseStatus();
    if (status !== 'waiting_for_expert' && status !== null) return null;
    return this.openQuestions()[0] ?? null;
  });
  /** Every question the run waits on. One pause can ask several (spec 5.4). */
  readonly openQuestions = signal<Escalation[]>([]);
  /** The run log streamed by the backend, without duplicates. */
  private log: LogEntry[] = [];
  /** The free chat so far, for the assistant's context. */
  private chatLog: ChatTurn[] = [];
  /** What the person wants from the site, kept while we ask where the site is. */
  private goal = '';
  private chatSub?: Subscription;
  private logKeys = new Set<string>();
  readonly answers = signal<Record<string, string>>({});
  /** The live activity feed: what the agents are doing, oldest first. */
  readonly activity = signal<ActivityLine[]>([]);
  /** Why the run is being retried, while it is (e.g. the model provider is out of credits). */
  readonly notice = computed(() => this.lastEvent()?.message ?? null);
  readonly answering = signal(false);
  readonly fields = signal<Record<string, unknown> | null>(null);
  /** Each finished agent's chat reply (Markdown), by output field. */
  readonly replies = signal<Record<string, string>>({});
  /** The phase result is in (not only some agents' results). */
  private finished = false;
  readonly rerunning = signal<AgentField[]>([]);
  readonly chosenType = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly selectedSource = signal<SourceView | null>(null);
  /** A result section the overview asked to open: its id, and when (so the same one can reopen). */
  readonly reveal = signal<{ id: string; at: number } | null>(null);
  readonly panelTab = signal<'sources' | 'documents'>('sources');
  /** Saved conversations in the chat list, and the one that is open. */
  readonly chats = signal<Conversation[]>([]);
  /** The backend's latest studies (GET /concepts), to reopen any run. */
  readonly runs = signal<Concept[]>([]);
  readonly conversation = signal<Conversation | null>(null);
  readonly result = computed(() => this.conversation()?.result ?? null);
  readonly documents = computed(() => this.conversation()?.documents ?? []);
  /** Why answering is off in the open conversation, or null. */
  readonly readOnly = computed(() => this.conversation()?.readOnly ?? null);

  readonly running = computed(() => {
    const s = this.phaseStatus();
    return s === 'queued' || s === 'running' || this.rerunning().length > 0;
  });
  readonly doneCount = computed(
    () =>
      AGENTS.filter(
        (a) => this.agents()[a.agent].state === 'done' && !this.rerunning().includes(a.field),
      ).length,
  );

  /** Every source in the conversation and the findings, in order: the Sources tab. */
  readonly sources = computed<SourceView[]>(() => [
    ...(this.conversation()?.sources ?? []),
    ...AGENTS.flatMap((a) =>
      (this.output(a.field)?.facts ?? []).map((fact) => factSource(fact, a.label)),
    ),
  ]);
  readonly sourceById = computed(() => new Map(this.sources().map((s) => [s.id, s])));
  /** Each source's number in the Sources list (1-based), like a footnote. */
  readonly sourceNo = computed(() => new Map(this.sources().map((s, i) => [s.id, i + 1])));

  /** Opens a result section (cards listen to `reveal`) and scrolls it into view. */
  jumpTo(id: string) {
    this.reveal.set({ id, at: Date.now() });
    requestAnimationFrame(() => {
      const el = document.getElementById(id);
      (el?.closest('section, article') ?? el)?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    });
  }

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.sub?.unsubscribe();
      this.chatSub?.unsubscribe();
    });
  }

  // shortcut: PhaseResult.fields is typed as plain objects; cast to the research_output shapes.
  output(field: AgentField): AgentOutput | null {
    if (field === 'supervisor_review') return null;
    return outputOf(field, this.fields()?.[field]);
  }
  review = () => (this.fields()?.['supervisor_review'] as SupervisorReview | undefined) ?? null;
  recommended = () =>
    (this.fields()?.['recommended_business_types'] as RecommendedBusinessType[] | undefined) ?? [];

  /** The question for an escalation message, or null once it is answered. */
  question(escalationId: string) {
    const e = this.openQuestions().find((x) => x.escalation_id === escalationId);
    if (e) return e;
    if (this.answers()[escalationId]) return null;
    return this.conversation()?.escalations.find((x) => x.escalation_id === escalationId) ?? null;
  }

  /** Adds a conversation to the chat list and opens it. */
  addChat(c: Conversation) {
    this.listChat(c);
    this.open(c);
  }

  /** Adds a conversation to the chat list without opening it. */
  listChat(c: Conversation) {
    this.chats.update((cs) => [...cs.filter((x) => x.id !== c.id), c]);
  }

  open(c: Conversation) {
    remember(null);
    this.reset();
    this.conversation.set(c);
    for (const m of c.messages) this.add(m);
  }

  /** The composer. What a message means depends on where the conversation is. */
  send(raw: string) {
    const text = raw.trim();
    if (!text || this.readOnly()) return;
    this.add({ role: 'user', text });
    if (!this.concept()) {
      // Plain chat: a message with a place starts the study; without one, we ask where.
      const place = findPlace(text);
      // Words that aren't a place are the person's goal, not the site's name.
      const goal = (place ? goalOf(text) : text) || this.goal;
      this.goal = goal;
      if (!place)
        return this.reply(
          'Sure. Where is the place? Paste its Google Maps link or coordinates here, or drop the pin on the map.',
          { kind: 'site', site: { name: '', lat: null, lng: null, goal } },
        );
      this.reply(
        'Got it. I’ll study this location for you: the area and the roads around it, the local market, similar places nearby, the people who live here, and which businesses are missing. It takes about 15 to 20 minutes.',
        { kind: 'site', site: { ...place, goal }, locked: true },
      );
      return this.start(this.messages().at(-1)!.id, { ...place, goal }, []);
    }
    this.ask(text);
  }

  /** The free chat: the assistant answers from the run's results, during the run or after. */
  private ask(text: string) {
    const c = this.concept();
    if (!c) return;
    const history = this.chatLog.slice(-12);
    this.reply('', { kind: 'chat', pending: true });
    const id = this.messages().at(-1)!.id;
    const set = (answer: string, pending: boolean) =>
      this.messages.update((ms) =>
        ms.map((m) => (m.id === id ? { ...m, text: answer, pending } : m)),
      );
    let answer = '';
    this.chatSub?.unsubscribe();
    this.chatSub = this.api.chat(c.concept_id, text, history).subscribe({
      next: (sofar) => set((answer = sofar), true),
      complete: () => {
        set(answer, false);
        this.chatLog.push({ role: 'user', text }, { role: 'assistant', text: answer });
      },
      error: () => set('Sorry, I couldn’t reach the assistant. Try again in a moment.', false),
    });
  }

  /** The pin button: opens a site card without typing. */
  pinOnMap() {
    if (this.concept()) return;
    this.reply('Drop the pin on the site.', {
      kind: 'site',
      site: { name: '', lat: null, lng: null },
    });
  }

  start(messageId: string, site: SiteDraft, businessTypes: string[]) {
    if (site.lat === null || site.lng === null) return;
    this.setLocked(messageId, true);
    this.starting.set(true);
    this.error.set(null);
    this.api
      .start({
        site: { lat: site.lat, lng: site.lng, ...(site.name ? { name: site.name } : {}) },
        business_types: businessTypes,
        ...(site.goal ? { preferences: site.goal } : {}),
      })
      .subscribe({
        next: (concept) => {
          this.starting.set(false);
          this.concept.set(concept);
          this.phaseStatus.set('queued');
          this.reply(
            'Starting now. Each part appears here as soon as it’s ready, and I’ll ask you if I need anything.',
            { kind: 'run' },
          );
          remember(concept.concept_id);
          this.listen(concept.concept_id);
          this.loadRuns();
        },
        error: () => {
          this.starting.set(false);
          this.setLocked(messageId, false);
          this.error.set('The research could not start. Check the connection and try again.');
        },
      });
  }

  /**
   * Reopens a run after a refresh (its id is in the link). The backend keeps the run: the
   * concept gives the site, and the WebSocket's first message carries the whole run log, so
   * the agents, the activity feed and the open questions come back as they were.
   */
  resume(conceptId: string) {
    this.reset();
    this.api.concept(conceptId).subscribe({
      next: (concept) => {
        this.concept.set(concept);
        const site = concept.input.site;
        this.add({
          role: 'user',
          text: concept.input.preferences || site.name || `${site.lat}, ${site.lng}`,
        });
        this.reply('', {
          kind: 'site',
          site: {
            name: site.name ?? '',
            lat: site.lat,
            lng: site.lng,
            goal: concept.input.preferences,
          },
          locked: true,
        });
        this.reply('Picking up this research where it is.', { kind: 'run' });
        this.listen(concept.concept_id);
      },
      error: () => {
        remember(null);
        this.error.set('That research could not be found. Start a new one.');
      },
    });
  }

  /** Lists the backend's studies (the chat's sidebar). */
  loadRuns() {
    // An older backend without the route: no list, the open run still works.
    this.api
      .concepts()
      .subscribe({ next: (cs) => this.runs.set(cs), error: () => this.runs.set([]) });
  }

  /** Opens one of the backend's studies and keeps its id in the link. */
  openRun(conceptId: string) {
    if (this.concept()?.concept_id === conceptId) return;
    remember(conceptId);
    this.resume(conceptId);
  }

  /**
   * Puts a question in the open questions card, or starts a new card when there is none: the
   * questions of one pause share a card, a later pause gets its own card at the bottom.
   */
  private askInCard(id: string) {
    const card = [...this.messages()].reverse().find((m) => m.kind === 'questions');
    const open = card?.escalationIds?.every((x) => !this.answers()[x]);
    if (card && open) {
      if (card.escalationIds!.includes(id)) return;
      this.messages.update((ms) =>
        ms.map((m) => (m.id === card.id ? { ...m, escalationIds: [...m.escalationIds!, id] } : m)),
      );
    } else {
      this.reply('', { kind: 'questions', escalationIds: [id] });
    }
  }

  /** Sends every answer of a questions card, in order; the run goes on after the last one. */
  submitAnswers(answers: Record<string, string>) {
    const c = this.concept();
    const ids = Object.keys(answers);
    if (!c || !ids.length || this.readOnly()) return;
    this.answering.set(true);
    this.error.set(null);
    from(ids)
      .pipe(
        concatMap((id) => this.api.answer(c.concept_id, id, answers[id])),
        toArray(),
      )
      .subscribe({
        next: () => {
          this.answering.set(false);
          this.answers.update((a) => ({ ...a, ...answers }));
          this.openQuestions.update((qs) => qs.filter((q) => !(q.escalation_id in answers)));
          this.reply('Thanks. The research goes on with your answers.');
        },
        error: () => {
          this.answering.set(false);
          this.error.set('Your answers were not all sent. Submit again.');
        },
      });
  }

  /** Answers one question: the card's own, or (from the composer) the first open one. */
  answer(text: string, escalationId?: string) {
    const c = this.concept();
    const e = escalationId
      ? this.openQuestions().find((x) => x.escalation_id === escalationId)
      : this.escalation();
    const value = text.trim();
    if (!c || !e || !value || this.readOnly()) return;
    this.add({ role: 'user', text: value });
    this.answering.set(true);
    this.api.answer(c.concept_id, e.escalation_id, value).subscribe({
      next: () => {
        this.answering.set(false);
        this.answers.update((a) => ({ ...a, [e.escalation_id]: value }));
        this.openQuestions.update((qs) => qs.filter((q) => q.escalation_id !== e.escalation_id));
        const left = this.openQuestions().length;
        this.reply(
          left
            ? `Got it. ${left === 1 ? 'One more question' : `${left} more questions`} before the research goes on.`
            : 'Thanks. Continuing with your answers.',
        );
      },
      error: () => {
        this.answering.set(false);
        this.error.set('Your answer was not sent. Try again.');
      },
    });
  }

  openReport(field: AgentField) {
    this.reply('', { kind: 'report', field });
  }

  edit(field: AgentField, summary: string) {
    const c = this.concept();
    const current = this.output(field);
    if (!c || !current) return;
    const label = AGENTS.find((a) => a.field === field)?.label;
    this.add({ role: 'user', text: `Change ${label}: “${summary}”` });
    const deps = DEPENDENTS[field];
    this.rerunning.set(deps);
    const names = AGENTS.filter((a) => deps.includes(a.field)).map((a) => a.label);
    this.reply(
      names.length
        ? `Saved. Rerunning ${names.join(', ')}, which depend on ${label}.`
        : `Saved. Nothing else depends on ${label}.`,
    );
    this.api.editField(c.concept_id, field, { ...current, summary }).subscribe({
      error: () => {
        this.rerunning.set([]);
        this.error.set('The change was not saved. Try again.');
      },
    });
  }

  choose(type: string) {
    this.chosenType.set(type);
    this.add({ role: 'user', text: `Go with ${type}.` });
    // shortcut: no route stores the choice yet (research_result.chosen_business_type); kept in the UI.
    this.reply(`Noted: ${type}. Brand & design will start from it once Phase 2 is built.`);
  }

  /** The "New research" button: an empty chat, and the link no longer names a run. */
  newResearch() {
    remember(null);
    this.reset();
  }

  reset() {
    this.sub?.unsubscribe();
    this.conversation.set(null);
    this.messages.set([]);
    this.concept.set(null);
    this.phaseStatus.set(null);
    this.lastEvent.set(null);
    this.agents.set(initialAgentStates());
    this.openQuestions.set([]);
    this.log = [];
    this.logKeys = new Set();
    this.chatSub?.unsubscribe();
    this.chatLog = [];
    this.goal = '';
    this.answers.set({});
    this.activity.set([]);
    this.fields.set(null);
    this.replies.set({});
    this.finished = false;
    this.rerunning.set([]);
    this.chosenType.set(null);
    this.error.set(null);
    this.selectedSource.set(null);
  }

  private add(m: Partial<Message>) {
    this.messages.update((ms) => [...ms, { text: '', ...m, id: `m${++nextId}` } as Message]);
  }

  private reply(text: string, extra: Partial<Message> = {}) {
    this.add({ role: 'assistant', kind: 'text', text, ...extra });
  }

  private setLocked(messageId: string, locked: boolean) {
    this.messages.update((ms) => ms.map((m) => (m.id === messageId ? { ...m, locked } : m)));
  }

  private listen(conceptId: string) {
    this.sub = this.api.progress(conceptId).subscribe({
      next: (event) => this.onEvent(event),
      error: () => this.error.set('Lost the live connection to the research.'),
    });
  }

  /**
   * An agent finished: its result joins the fields at once and gets its own message in the
   * chat (the run doesn't have to end first). Its chat reply follows a few seconds later.
   */
  private takeOutputs(event: ProgressEvent) {
    const outputs = event.outputs ?? {};
    const fresh = Object.keys(outputs).filter((f) => !(this.fields() ?? {})[f]);
    if (Object.keys(outputs).length) this.fields.update((f) => ({ ...(f ?? {}), ...outputs }));
    // In the order the agents finished (a reopened run gets every result at once).
    const doneAt = (field: string) => {
      const agent = AGENTS.find((a) => a.field === field)?.agent;
      const i = this.log.findIndex(
        (e) => e.type === 'progress' && e.phase_step_agent === agent && e.phase_step === 'done',
      );
      return i < 0 ? Infinity : i;
    };
    for (const field of fresh.sort((x, y) => doneAt(x) - doneAt(y)))
      if (AGENTS.some((a) => a.field === field))
        this.reply('', { kind: 'agent', field: field as AgentField });
    if (event.replies) this.replies.update((r) => ({ ...r, ...event.replies }));
  }

  private onEvent(event: ProgressEvent) {
    this.lastEvent.set(event);
    this.phaseStatus.set(event.progress_status);
    const c = this.concept();
    // A reconnect resends the whole log: keep only the entries not seen yet.
    const fresh = (event.events ?? []).filter((e) => !this.logKeys.has(entryKey(e)));
    fresh.forEach((e) => this.logKeys.add(entryKey(e)));
    this.log.push(...fresh);
    if (fresh.length) this.activity.set(activityFromLog(this.log));
    // A question answered (here, in another tab, or before a refresh) is no longer open.
    const answeredIds = new Set(
      this.log.filter((e) => e.type === 'answer').map((e) => e.escalation_id),
    );
    if (this.openQuestions().some((q) => answeredIds.has(q.escalation_id)))
      this.openQuestions.update((qs) => qs.filter((q) => !answeredIds.has(q.escalation_id)));
    // During a rerun the earlier, finished agents stay done.
    if (!this.rerunning().length)
      this.agents.update((a) =>
        this.log.length ? agentsFromLog(this.log) : applyProgress(a, event),
      );
    if (!c) return;
    this.takeOutputs(event);
    // Every question in the log gets its card, once; the backend sends one entry per question.
    const asked = fresh.filter((e) => e.type === 'question' && e.escalation_id);
    if (asked.length) {
      const answered = new Set(
        this.log.filter((e) => e.type === 'answer').map((e) => e.escalation_id),
      );
      for (const a of fresh.filter((e) => e.type === 'answer' && e.escalation_id && e.answer))
        this.answers.update((x) => ({ ...x, [a.escalation_id!]: a.answer! }));
      for (const q of asked) {
        if (answered.has(q.escalation_id)) continue;
        // The card's place in the chat is kept in log order; the fetches can come back in any order.
        this.askInCard(q.escalation_id!);
        this.api.escalation(c.concept_id, q.escalation_id!).subscribe((e) => {
          if (e.status !== 'open' && e.status !== 'reminded') return;
          if (this.answers()[e.escalation_id]) return; // answered while it was loading
          const at = (x: Escalation) =>
            this.log.findIndex((l) => l.escalation_id === x.escalation_id);
          this.openQuestions.update((qs) => [...qs, e].sort((a, b) => at(a) - at(b)));
        });
      }
    } else if (
      // A backend without the run log (or the demo): the event names the first open question.
      !event.events &&
      event.progress_status === 'waiting_for_expert' &&
      event.escalation_id &&
      !this.openQuestions().some((q) => q.escalation_id === event.escalation_id) &&
      !this.answers()[event.escalation_id]
    ) {
      this.api.escalation(c.concept_id, event.escalation_id).subscribe((e) => {
        this.openQuestions.update((qs) => [...qs, e]);
        this.askInCard(e.escalation_id);
      });
    }
    if (event.progress_status === 'done') {
      const firstTime = !this.finished;
      const rerun = this.rerunning().length > 0;
      this.api.research(c.concept_id).subscribe({
        next: (r) => {
          this.fields.set(
            Object.fromEntries(Object.entries(r.fields).map(([k, f]) => [k, f.value])),
          );
          this.rerunning.set([]);
          this.finished = true;
          if (firstTime) {
            // Each agent already posted its result as it finished: no overview repeating them.
            if (this.messages().some((m) => m.kind === 'agent'))
              this.reply('All agents are done. Every result is above.');
            else
              this.reply('Done. Here’s what the agents found. Every number links to its source.', {
                kind: 'findings',
              });
            if (this.recommended().length) this.reply('', { kind: 'recommendations' });
          } else if (rerun) {
            this.reply('Updated. The findings above now use your change.');
          }
        },
        error: () => this.error.set('The results could not be loaded. Reload to try again.'),
      });
    }
    if (event.progress_status === 'failed') {
      this.error.set(event.message ?? 'The research stopped because of an error.');
    }
  }
}

/** Keeps the open run's id in the link (?run=…), so a refresh reopens it. */
export function remember(conceptId: string | null) {
  const url = new URL(location.href);
  if (conceptId) url.searchParams.set('run', conceptId);
  else url.searchParams.delete('run');
  history.replaceState(history.state, '', url);
}

/** The run id in the link, if any. */
export const rememberedRun = () => new URL(location.href).searchParams.get('run');
