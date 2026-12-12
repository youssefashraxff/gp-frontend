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
import type { Escalation } from '../shared/schemas/escalation.schema';
import { splitQuestion } from './escalation-card';
import { Inline } from './reply-text';
import { AGENTS } from './research.model';
import { ResearchStore } from './research.store';

/**
 * All the questions of one pause in one card, like a chat assistant asks them: a tab per
 * question, the choices as options, "Other" to type your own, and one Submit at the end.
 * Nothing is sent until Submit, so you can go back and change an answer.
 */
@Component({
  selector: 'app-questions-card',
  templateUrl: './questions-card.html',
  styleUrl: './questions-card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class QuestionsCard {
  /** The questions this card asks, in the order the agents asked them. */
  readonly ids = input.required<string[]>();
  protected readonly store = inject(ResearchStore);
  private readonly injector = inject(Injector);
  private static n = 0;
  protected readonly uid = ++QuestionsCard.n;

  /** The questions still open (loaded), in the card's order. */
  protected readonly questions = computed(() =>
    this.ids()
      .map((id) => this.store.openQuestions().find((q) => q.escalation_id === id))
      .filter((q): q is Escalation => !!q),
  );
  /** Sent answers, shown once the card is done. */
  protected readonly sent = computed(() =>
    this.ids()
      .map((id) => ({ id, answer: this.store.answers()[id], q: this.store.question(id) }))
      .filter((x) => !!x.answer),
  );
  protected readonly tab = signal(0);
  protected readonly current = computed(() => {
    const qs = this.questions();
    return qs[Math.min(this.tab(), qs.length - 1)] ?? null;
  });
  /** The picked choice, or the typed "Other" answer, per question. */
  protected readonly picked = signal<Record<string, string>>({});
  protected readonly other = signal<Record<string, string>>({});
  protected readonly typing = signal<Record<string, boolean>>({});

  protected readonly answerOf = (id: string) =>
    this.typing()[id] ? (this.other()[id] ?? '').trim() : (this.picked()[id] ?? '');
  protected readonly ready = computed(() =>
    this.questions().every((q) => !!this.answerOf(q.escalation_id)),
  );
  protected readonly answeredCount = computed(
    () => this.questions().filter((q) => !!this.answerOf(q.escalation_id)).length,
  );
  protected readonly off = computed(() => this.store.answering() || !!this.store.readOnly());

  protected readonly text = (q: Escalation) => splitQuestion(q.question);
  protected readonly textOf = (parts: Inline[]) =>
    parts.map((p) => ('text' in p ? p.text : '')).join('');
  protected readonly agentLabel = (q: Escalation) =>
    AGENTS.find((a) => a.agent === q.agent)?.label ?? q.agent;

  protected pick(q: Escalation, choice: string) {
    const id = q.escalation_id;
    this.picked.update((p) => ({ ...p, [id]: choice }));
    this.typing.update((t) => ({ ...t, [id]: false }));
    // One tap answers it: move on to the next unanswered question.
    const next = this.questions().findIndex(
      (x, i) => i > this.tab() && !this.answerOf(x.escalation_id),
    );
    if (next > 0) this.tab.set(next);
  }

  protected typeOwn(q: Escalation) {
    this.typing.update((t) => ({ ...t, [q.escalation_id]: true }));
    afterNextRender(() => document.getElementById(`o-${this.uid}-${q.escalation_id}`)?.focus(), {
      injector: this.injector,
    });
  }

  protected setOther(q: Escalation, e: Event) {
    const value = (e.target as HTMLTextAreaElement).value;
    this.other.update((o) => ({ ...o, [q.escalation_id]: value }));
  }

  protected submit() {
    if (!this.ready() || this.off()) return;
    const answers = Object.fromEntries(
      this.questions().map((q) => [q.escalation_id, this.answerOf(q.escalation_id)]),
    );
    this.store.submitAnswers(answers);
  }
}
