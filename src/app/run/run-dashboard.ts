import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { environment } from '../../environments/environment';
import { LiveRun, questionsOf, resultsOf, startRun, toRunEvent } from './live-run';
import { RunResults } from './run-results';
import {
  AGENT_LABEL,
  agentAt,
  clock,
  percentAt,
  RecordedRun,
  RunIndexEntry,
  STAGES,
} from './run.model';

const TICK_MS = 100;
const SPEEDS = [30, 60, 120] as const;

/**
 * Replays a recorded research run as a dashboard: the request, each agent's progress on a
 * timeline, the expert's questions and answers, and each agent's results once it finishes.
 * Open it at /run (latest run) or /run/<run id>.
 *
 * Live mode draws a real run on gp-backend the same way: /run/live starts one, and
 * /run/live/<concept id> follows it over the WebSocket, with the expert's questions answerable
 * on the page.
 */
@Component({
  selector: 'app-root',
  imports: [RunResults, DatePipe, FormsModule],
  templateUrl: './run-dashboard.html',
  styleUrls: ['./run-dashboard.scss', './live-run.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'theme-light' },
})
export class RunDashboard {
  private readonly path = location.pathname.split('/').map(decodeURIComponent);
  /** 'start': the live-run form; 'live': following a run; 'replay': a recorded run. */
  protected readonly mode: 'start' | 'live' | 'replay' =
    this.path[2] === 'live' ? (this.path[3] ? 'live' : 'start') : 'replay';
  protected readonly live = this.mode === 'live' ? new LiveRun(this.path[3]) : null;
  private readonly recorded = signal<RecordedRun | null>(null);

  /** The run on screen: the recorded one, or the live one as far as it has got. */
  protected readonly run = computed<RecordedRun | null>(() => {
    const live = this.live;
    if (!live) return this.recorded();
    const log = live.log();
    const start = this.liveStart();
    const fields = live.fields();
    return {
      id: live.conceptId,
      started: new Date(start).toISOString(),
      minutes: Math.round(this.t() / 6) / 10,
      timings_estimated: false,
      input: live.input,
      questions: questionsOf(log),
      events: log.map((e) => toRunEvent(e, start)),
      results: resultsOf(fields ?? {}),
    };
  });
  private readonly opened = Date.now();
  private readonly liveStart = computed(() => {
    const first = this.live?.log()[0];
    return first ? Date.parse(first.t) : this.opened;
  });
  private readonly liveEnded = computed(() =>
    ['run_done', 'run_failed'].includes(this.live?.log().at(-1)?.type ?? ''),
  );
  protected readonly liveFailed = computed(() => this.live?.status() === 'failed');
  protected readonly liveDone = computed(() => !!this.live?.fields());
  /** Answers being sent, and the last error, by question. */
  protected readonly sending = signal<Record<string, 'sending' | 'sent'>>({});
  protected readonly answerError = signal<Record<string, string>>({});
  protected readonly draft: Record<string, string> = {};
  protected readonly form = {
    name: '',
    lat: null as number | null,
    lng: null as number | null,
    types: '',
    preferences: '',
  };
  protected readonly startError = signal<string | null>(null);
  protected readonly apiUrl = environment.apiUrl;
  protected readonly startingRun = signal(false);
  protected readonly runs = signal<RunIndexEntry[]>([]);
  protected readonly error = signal<string | null>(null);
  protected readonly t = signal(0);
  protected readonly playing = signal(false);
  protected readonly speed = signal<number>(60);

  protected readonly stages = STAGES;
  protected readonly speeds = SPEEDS;
  protected readonly label = AGENT_LABEL;
  protected readonly clock = clock;

  protected readonly total = computed(() => {
    // Live: the timeline grows with the run (at least a minute wide), then fits it once it ends.
    if (this.live) return Math.max(this.t(), this.liveEnded() ? 1 : 60);
    const r = this.run();
    return r ? Math.max(r.minutes * 60, r.events.at(-1)?.elapsed_s ?? 0) : 1;
  });
  protected readonly percent = computed(() => {
    const r = this.run();
    return r ? percentAt(r, this.t()) : 0;
  });
  protected readonly agents = computed(() => {
    const r = this.run();
    const t = this.t();
    return Object.fromEntries(
      Object.keys(AGENT_LABEL).map((a) => [a, r ? agentAt(r, a, t) : null]),
    );
  });
  /** Agents whose results can show: the ones finished by replay time. */
  protected readonly doneAgents = computed(
    () =>
      // A live run's results come in one piece once the whole phase is saved.
      new Set(
        this.live && !this.liveDone()
          ? []
          : Object.entries(this.agents())
              .filter(([, a]) => a?.state === 'done')
              .map(([id]) => id),
      ),
  );
  /** Questions asked so far, with the answer once it came in. */
  protected readonly asked = computed(() => {
    const r = this.run();
    if (!r) return [];
    const t = this.t();
    const at = (type: string, id: string) =>
      r.events.find((e) => e.type === type && 'escalation_id' in e && e.escalation_id === id)
        ?.elapsed_s;
    return r.questions
      .map((q) => ({
        ...q,
        askedAt: at('question', q.escalation_id),
        answeredAt: at('answer', q.escalation_id),
      }))
      .filter((q) => q.askedAt != null && q.askedAt <= t)
      .map((q) => ({ ...q, answered: q.answeredAt != null && q.answeredAt <= t }));
  });

  /** The live feed: one plain line per event so far, newest first. */
  protected readonly feed = computed(() => {
    const r = this.run();
    if (!r) return [];
    const q = new Map(r.questions.map((x) => [x.escalation_id, x]));
    const seen = new Set<string>();
    const lines: { at: number; text: string; kind: string }[] = [];
    for (const e of r.events) {
      if (e.elapsed_s > this.t()) break;
      if (e.type === 'progress') {
        const name = AGENT_LABEL[e.phase_step_agent] ?? e.phase_step_agent;
        const again = e.phase_step === 'started' && seen.has(e.phase_step_agent);
        seen.add(e.phase_step_agent);
        const text =
          e.phase_step === 'done'
            ? `${name} finished`
            : again
              ? `${name} resumed`
              : `${name} started`;
        lines.push({ at: e.elapsed_s, text, kind: e.phase_step });
      } else if (e.type === 'question') {
        const name = AGENT_LABEL[e.agent] ?? e.agent;
        lines.push({
          at: e.elapsed_s,
          text: `${name} asked: ${q.get(e.escalation_id)?.question}`,
          kind: 'question',
        });
      } else if (e.type === 'answer') {
        lines.push({
          at: e.elapsed_s,
          text: `Expert answered: ${q.get(e.escalation_id)?.answer}`,
          kind: 'answer',
        });
      } else if (e.type === 'run_failed') {
        lines.push({ at: e.elapsed_s, text: `Run stopped: ${e.message}`, kind: 'failed' });
      } else {
        lines.push({ at: e.elapsed_s, text: 'Research phase finished', kind: 'done' });
      }
    }
    return lines.reverse();
  });

  private timer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.pause();
      this.live?.close();
    });
    if (this.live) this.follow();
    else if (this.mode === 'replay') void this.load();
  }

  /** Live mode: the clock runs until the run ends, then stops at its last event. */
  private follow() {
    const live = this.live!;
    this.timer = setInterval(() => {
      const last = this.run()?.events.at(-1);
      const ended = last?.type === 'run_done' || last?.type === 'run_failed';
      this.t.set(ended ? last.elapsed_s : (Date.now() - this.liveStart()) / 1000);
      if (ended && (live.fields() || this.liveFailed())) this.pause();
    }, 1000);
  }

  protected async start() {
    const f = this.form;
    if (f.lat == null || f.lng == null) return this.startError.set('Add the pin’s lat and lng.');
    this.startingRun.set(true);
    this.startError.set(null);
    try {
      const concept = await startRun({
        site: { lat: f.lat, lng: f.lng, ...(f.name.trim() ? { name: f.name.trim() } : {}) },
        business_types: f.types
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean),
        ...(f.preferences.trim() ? { preferences: f.preferences.trim() } : {}),
      });
      location.assign(`/run/live/${encodeURIComponent(concept.concept_id)}`);
    } catch (e) {
      this.startingRun.set(false);
      this.startError.set(e instanceof Error ? e.message : 'The research could not start.');
    }
  }

  protected async answer(escalationId: string, value: string) {
    const answer = value.trim();
    if (!answer || !this.live) return;
    const without = <T>(record: Record<string, T>) => {
      const { [escalationId]: dropped, ...rest } = record; // eslint-disable-line @typescript-eslint/no-unused-vars
      return rest;
    };
    const mark = (state?: 'sending' | 'sent') =>
      this.sending.update((s) => (state ? { ...s, [escalationId]: state } : without(s)));
    mark('sending');
    this.answerError.update(without);
    try {
      await this.live.answer(escalationId, answer);
      mark('sent'); // the question shows the answer once the run has it
    } catch (e) {
      mark();
      const message = e instanceof Error ? e.message : 'The answer was not sent.';
      this.answerError.update((s) => ({ ...s, [escalationId]: message }));
    }
  }

  private async load() {
    try {
      const index: RunIndexEntry[] = await fetch('/runs/index.json').then((r) => r.json());
      this.runs.set(index);
      const id = decodeURIComponent(location.pathname.split('/')[2] ?? '') || index[0]?.id;
      if (!id) throw new Error('No recorded runs yet.');
      const res = await fetch(`/runs/${id}.json`);
      if (!res.ok) throw new Error(`Run “${id}” was not found.`);
      this.recorded.set(await res.json());
      this.play();
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'The run could not be loaded.');
    }
  }

  protected play() {
    if (this.t() >= this.total()) this.t.set(0);
    this.playing.set(true);
    this.timer ??= setInterval(() => {
      const next = this.t() + (TICK_MS / 1000) * this.speed();
      this.t.set(Math.min(next, this.total()));
      if (next >= this.total()) this.pause();
    }, TICK_MS);
  }

  protected pause() {
    this.playing.set(false);
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  protected seek(value: string) {
    this.t.set(Number(value));
  }

  protected skipToEnd() {
    this.pause();
    this.t.set(this.total());
  }

  protected left(from: number) {
    return (from / this.total()) * 100;
  }
  protected width(from: number, to: number) {
    return Math.max(((to - from) / this.total()) * 100, 0.6);
  }
}
