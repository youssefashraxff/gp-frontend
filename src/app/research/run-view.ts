import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Avatar, AvatarState } from '../ui/avatar';
import { AgentCard } from './agent-card';
import { EscalationCard } from './escalation-card';
import { AGENTS, humanize } from './research.model';
import { ResearchStore } from './research.store';
import { SourceButton } from './source-button';

/** E4–E7: the study in the chat. Live progress, the expert's question, then the result cards. */
@Component({
  selector: 'app-run-view',
  imports: [Avatar, AgentCard, EscalationCard, SourceButton],
  templateUrl: './run-view.html',
  styleUrl: './run-view.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RunView {
  protected readonly store = inject(ResearchStore);
  protected readonly agents = AGENTS;
  protected readonly cards = AGENTS.filter((a) => a.field !== 'supervisor_review');

  protected readonly input = computed(() => this.store.concept()?.input);

  protected readonly avatarState = computed<AvatarState>(() => {
    if (this.store.error()) return 'failed';
    switch (this.store.phaseStatus()) {
      case 'waiting_for_expert':
        return 'listening';
      case 'done':
        return this.store.rerunning().length ? 'working' : 'finished';
      case 'failed':
        return 'failed';
      default:
        return 'searching';
    }
  });

  /** One line saying what is happening now. Read out politely to screen readers. */
  protected readonly statusLine = computed(() => {
    const s = this.store.phaseStatus();
    const ev = this.store.lastEvent();
    const rerun = this.store.rerunning();
    if (rerun.length) {
      const names = AGENTS.filter((a) => rerun.includes(a.field)).map((a) => a.label);
      return `Rerunning ${names.join(', ')} with your change…`;
    }
    if (s === 'waiting_for_expert') return 'Paused for your answer.';
    if (s === 'done') return 'Research finished. Every claim below links to its source.';
    if (s === 'failed') return 'The research stopped.';
    if (!ev?.progress_agent) return 'Starting the research…';
    const agent = AGENTS.find((a) => a.agent === ev.progress_agent)?.label ?? ev.progress_agent;
    return `${agent}: ${humanize(ev.progress_step).toLowerCase()}…`;
  });

  protected readonly doneCount = computed(
    () =>
      AGENTS.filter(
        (a) =>
          this.store.agents()[a.agent].state === 'done' &&
          !this.store.rerunning().includes(a.field),
      ).length,
  );
}
