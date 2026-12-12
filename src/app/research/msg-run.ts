import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { AgentName, AGENTS, humanize } from './research.model';
import { ResearchStore } from './research.store';
import { ActivityFeed } from './activity-feed';

/** AGENTS grouped by `stage`: agents in one stage run side by side, stages run in order. */
const STAGES = [...new Set(AGENTS.map((a) => a.stage))].map((stage) =>
  AGENTS.filter((a) => a.stage === stage),
);

/**
 * E4 as a chat message: the research as a pipeline. One column per stage, so you see what runs
 * together, what waits for what, and where the expert is needed.
 */
@Component({
  selector: 'app-msg-run',
  imports: [ActivityFeed],
  template: `
    <section class="pipeline" aria-label="Research agents">
      <ol class="stages">
        @for (stage of stages; track $index; let s = $index) {
          <li class="stage" [attr.aria-label]="'Stage ' + (s + 1)">
            <p class="stage-no" aria-hidden="true">Stage {{ s + 1 }}</p>
            <ul class="agents">
              @for (a of stage; track a.agent) {
                @let rerun = store.rerunning().includes(a.field);
                @let st = rerun ? 'running' : store.agents()[a.agent].state;
                <li class="agent" [attr.data-state]="st">
                  <span class="mark" aria-hidden="true">
                    @if (st === 'done') {
                      <svg class="icon" viewBox="0 0 24 24">
                        <path d="M5 12.5l4.5 4.5L19 7.5" />
                      </svg>
                    } @else if (st === 'needs_you') {
                      ?
                    }
                  </span>
                  <span class="text">
                    <span class="name">{{ a.label }}</span>
                    <span class="step">
                      @switch (st) {
                        @case ('running') {
                          {{ rerun ? 'Rerunning with your change' : stepOf(a.agent) }}
                        }
                        @case ('needs_you') {
                          Waiting for your answer
                        }
                        @case ('done') {
                          Done
                        }
                        @default {
                          Waiting
                        }
                      }
                    </span>
                  </span>
                </li>
              }
            </ul>
          </li>
        }
      </ol>
      <app-activity-feed />
    </section>
  `,
  styleUrl: './msg-run.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MsgRun {
  protected readonly store = inject(ResearchStore);
  protected readonly stages = STAGES;
  protected stepOf(agent: AgentName) {
    const step = this.store.agents()[agent].step;
    return step ? humanize(step) : 'Working…';
  }
}
