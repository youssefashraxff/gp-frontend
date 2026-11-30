import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { Avatar } from '../ui/avatar';
import { AGENTS, formatValue } from './research.model';
import { ResearchStore } from './research.store';
import { SourceButton } from './source-button';

/** E6: the expert's question. Answering resumes the run. */
@Component({
  selector: 'app-escalation-card',
  imports: [Avatar, SourceButton],
  templateUrl: './escalation-card.html',
  styleUrl: './escalation-card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EscalationCard {
  protected readonly store = inject(ResearchStore);
  protected readonly e = computed(() => this.store.escalation());
  protected readonly agentLabel = computed(
    () => AGENTS.find((a) => a.agent === this.e()?.agent)?.label ?? this.e()?.agent,
  );
  protected readonly draft = signal('');
  protected readonly format = formatValue;
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');

  constructor() {
    // Move focus to the question so keyboard and screen-reader users land on it.
    afterNextRender(() => this.heading()?.nativeElement.focus());
  }

  protected send(e: Event) {
    e.preventDefault();
    this.store.answer(this.draft());
  }

  protected value = (e: Event) => (e.target as HTMLInputElement).value;
}
