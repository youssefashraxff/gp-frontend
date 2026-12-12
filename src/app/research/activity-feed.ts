import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { ResearchStore } from './research.store';

const SHOWN = 5;

/**
 * What the agents are doing right now, as it happens: the newest line shimmers, the ones
 * before it fade out above it, and a clock counts up. It reads the run log the backend
 * streams (searches with their query, pages read, summaries being written), so the chat never
 * sits on a still picture while the agents work.
 */
@Component({
  selector: 'app-activity-feed',
  template: `
    @if (visible()) {
      <section class="feed" aria-label="What the agents are doing">
        @if (store.notice(); as n) {
          <p class="notice" role="status">{{ n }}</p>
        }
        <ol class="lines" aria-live="polite" aria-relevant="additions">
          @for (l of earlier(); track l.t + l.text) {
            <li class="line">
              <span class="agent">{{ l.agent }}</span>
              <span class="text" dir="auto">{{ l.text }}</span>
            </li>
          }
          @if (latest(); as l) {
            <li class="line line--now">
              <span class="pulse" aria-hidden="true"></span>
              <span class="agent">{{ l.agent }}</span>
              <span class="text shimmer" dir="auto">{{ l.text }}</span>
              <span class="clock mono" aria-label="Time since the research started">{{
                elapsed()
              }}</span>
            </li>
          } @else {
            <li class="line line--now">
              <span class="pulse" aria-hidden="true"></span>
              <span class="text shimmer">Starting the agents…</span>
              <span class="clock mono">{{ elapsed() }}</span>
            </li>
          }
        </ol>
      </section>
    }
  `,
  styleUrl: './activity-feed.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ActivityFeed {
  protected readonly store = inject(ResearchStore);
  private readonly now = signal(Date.now());

  constructor() {
    const tick = setInterval(() => this.now.set(Date.now()), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(tick));
  }

  /** Shown while the research runs; hidden once it is done. */
  protected readonly visible = computed(() => {
    const s = this.store.phaseStatus();
    return s === 'queued' || s === 'running' || s === 'waiting_for_expert';
  });
  private readonly lines = computed(() => this.store.activity());
  protected readonly latest = computed(() => {
    const l = this.lines();
    if (this.store.phaseStatus() === 'waiting_for_expert')
      return { agent: '', text: 'Paused: waiting for your answer', t: '' };
    return l.at(-1) ?? null;
  });
  protected readonly earlier = computed(() => {
    const l = this.lines();
    const end = this.store.phaseStatus() === 'waiting_for_expert' ? l.length : l.length - 1;
    return l.slice(Math.max(0, end - (SHOWN - 1)), end);
  });
  protected readonly elapsed = computed(() => {
    const first = this.lines()[0]?.t;
    const from = first ? Date.parse(first) : this.started;
    const s = Math.max(0, Math.round((this.now() - from) / 1000));
    return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`;
  });
  private readonly started = Date.now();
}
