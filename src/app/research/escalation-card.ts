import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { AGENTS, formatValue } from './research.model';
import { ResearchStore } from './research.store';
import { SourceButton } from './source-button';

/** E6 as a chat message: the expert's question with one-tap answers. Answering resumes the run. */
@Component({
  selector: 'app-escalation-card',
  imports: [SourceButton],
  templateUrl: './escalation-card.html',
  styleUrl: './escalation-card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EscalationCard {
  readonly escalationId = input.required<string>();
  protected readonly store = inject(ResearchStore);
  protected readonly format = formatValue;

  /** The open question, or null once it has been answered. */
  protected readonly q = computed(() => {
    const e = this.store.escalation();
    return e?.escalation_id === this.escalationId() ? e : null;
  });
  protected readonly answer = computed(() => this.store.answers()[this.escalationId()]);
  protected readonly agentLabel = computed(
    () => AGENTS.find((a) => a.agent === this.q()?.agent)?.label ?? this.q()?.agent,
  );
}
