import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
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
 */
@Component({
  selector: 'app-root',
  imports: [RunResults, DatePipe],
  templateUrl: './run-dashboard.html',
  styleUrl: './run-dashboard.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'theme-light' },
})
export class RunDashboard {
  protected readonly run = signal<RecordedRun | null>(null);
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
      new Set(
        Object.entries(this.agents())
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
      } else {
        lines.push({ at: e.elapsed_s, text: 'Research phase finished', kind: 'done' });
      }
    }
    return lines.reverse();
  });

  private timer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.pause());
    void this.load();
  }

  private async load() {
    try {
      const index: RunIndexEntry[] = await fetch('/runs/index.json').then((r) => r.json());
      this.runs.set(index);
      const id = decodeURIComponent(location.pathname.split('/')[2] ?? '') || index[0]?.id;
      if (!id) throw new Error('No recorded runs yet.');
      const res = await fetch(`/runs/${id}.json`);
      if (!res.ok) throw new Error(`Run “${id}” was not found.`);
      this.run.set(await res.json());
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
