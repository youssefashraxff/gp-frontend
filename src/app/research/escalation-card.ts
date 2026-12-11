import {
  ChangeDetectionStrategy,
  Component,
  afterNextRender,
  computed,
  inject,
  Injector,
  input,
  signal,
} from '@angular/core';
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
  private readonly injector = inject(Injector);
  protected readonly format = formatValue;

  protected readonly draft = signal('');
  protected readonly typing = signal(false);
  /** The open question, or null once it has been answered. */
  protected readonly q = computed(() => this.store.question(this.escalationId()));
  protected readonly off = computed(() => this.store.answering() || !!this.store.readOnly());

  /** Reveals the text box and moves focus into it, since the button that had focus is gone. */
  protected type() {
    this.typing.set(true);
    afterNextRender(() => document.getElementById(`a-${this.escalationId()}`)?.focus(), {
      injector: this.injector,
    });
  }

  protected send(e: Event) {
    e.preventDefault();
    this.store.answer(this.draft(), this.escalationId());
    this.draft.set('');
  }
  protected readonly answer = computed(() => this.store.answers()[this.escalationId()]);
  protected readonly agentLabel = computed(
    () => AGENTS.find((a) => a.agent === this.q()?.agent)?.label ?? this.q()?.agent,
  );
}
