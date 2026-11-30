import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { AgentName, AGENTS, humanize } from './research.model';
import { ResearchStore } from './research.store';

/** E4 as a chat message: a live activity card with every agent and what it is doing. */
@Component({
  selector: 'app-msg-run',
  template: `
    <section class="card" aria-label="Research agents">
      <ol>
        @for (a of agents; track a.agent) {
          @let rerun = store.rerunning().includes(a.field);
          @let st = rerun ? 'running' : store.agents()[a.agent].state;
          <li [attr.data-state]="st">
            <span class="mark" aria-hidden="true">
              @if (st === 'done') {
                <svg class="icon" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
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
      </ol>
    </section>
  `,
  styleUrl: './msg-run.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MsgRun {
  protected readonly store = inject(ResearchStore);
  protected readonly agents = AGENTS;
  protected stepOf(agent: AgentName) {
    const step = this.store.agents()[agent].step;
    return step ? humanize(step) + '…' : 'Working…';
  }
}
