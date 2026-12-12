import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  signal,
} from '@angular/core';
import { AGENTS, humanize } from './research.model';
import { ResearchStore } from './research.store';

/**
 * The run status in the top bar: what the research is doing now, plus a meter with one segment
 * per agent. It stays visible while the chat scrolls, and opens into the agent list.
 */
@Component({
  selector: 'app-island',
  template: `
    @if (store.concept()) {
      <div class="island" [attr.data-mode]="mode()">
        <button
          type="button"
          class="pill"
          [attr.aria-expanded]="open()"
          aria-controls="island-agents"
          (click)="open.set(!open())"
        >
          <span class="dot" aria-hidden="true"></span>
          <span class="line" role="status" aria-live="polite">{{ line() }}</span>
          <span class="meter" aria-hidden="true">
            @for (a of agents; track a.agent) {
              <span
                class="seg"
                [attr.data-state]="
                  store.rerunning().includes(a.field) ? 'running' : store.agents()[a.agent].state
                "
              ></span>
            }
          </span>
          <span class="count mono">{{ store.doneCount() }}/{{ agents.length }}</span>
        </button>
        @if (open()) {
          <ol id="island-agents" class="agents">
            @for (a of agents; track a.agent) {
              @let st =
                store.rerunning().includes(a.field) ? 'running' : store.agents()[a.agent].state;
              <li [attr.data-state]="st">
                <span class="mark" aria-hidden="true"></span>
                <span class="name">{{ a.label }}</span>
                <span class="state">{{ stateLabel[st] }}</span>
              </li>
            }
          </ol>
        }
      </div>
    }
  `,
  styleUrl: './island.scss',
  // The agent list is a popover: Escape or a click outside closes it.
  host: {
    '(document:keydown.escape)': 'open.set(false)',
    '(document:click)': 'outside($event)',
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Island {
  protected readonly store = inject(ResearchStore);
  protected readonly agents = AGENTS;
  protected readonly open = signal(false);
  private readonly el = inject(ElementRef<HTMLElement>);

  protected outside(e: Event) {
    if (this.open() && !this.el.nativeElement.contains(e.target as Node)) this.open.set(false);
  }
  protected readonly stateLabel = {
    waiting: 'Waiting',
    running: 'Working',
    needs_you: 'Needs you',
    done: 'Done',
  };

  protected readonly mode = computed(() => {
    if (this.store.escalation()) return 'needs-you';
    if (this.store.running()) return 'live';
    return 'done';
  });

  protected readonly line = computed(() => {
    const rerun = this.store.rerunning();
    if (rerun.length) return `Rerunning ${rerun.length} agents`;
    const e = this.store.escalation();
    if (e) return `${AGENTS.find((a) => a.agent === e.agent)?.label ?? e.agent} needs you`;
    const s = this.store.phaseStatus();
    if (s === 'done') return 'Research done';
    if (s === 'failed') return 'Research stopped';
    const ev = this.store.lastEvent();
    if (!ev?.progress_agent) return 'Starting the research';
    const agent = AGENTS.find((a) => a.agent === ev.progress_agent)?.label ?? ev.progress_agent;
    const step = humanize(ev.progress_step);
    return `${agent} · ${/\s/.test(ev.progress_step) ? step : step.toLowerCase()}`;
  });
}
