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
import { Inline, parseReply } from './reply-text';
import { AGENTS, Fact } from './research.model';
import { FactValue, shortLabel } from './fact-value';
import { ResearchStore } from './research.store';
import { SourceButton } from './source-button';

/** E6 as a chat message: the expert's question with one-tap answers. Answering resumes the run. */
@Component({
  selector: 'app-escalation-card',
  imports: [SourceButton, FactValue],
  templateUrl: './escalation-card.html',
  styleUrl: './escalation-card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EscalationCard {
  readonly escalationId = input.required<string>();
  protected readonly store = inject(ResearchStore);
  private readonly injector = inject(Injector);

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
  /** Where this question stands among the open ones: only the first is asked now. */
  private readonly index = computed(() =>
    this.store.openQuestions().findIndex((x) => x.escalation_id === this.escalationId()),
  );
  protected readonly current = computed(() => this.index() <= 0);
  protected readonly total = computed(() => this.store.openQuestions().length);
  protected readonly questionText = computed(() => splitQuestion(this.q()?.question ?? ''));
  protected readonly textOf = (parts: Inline[]) =>
    parts.map((p) => ('text' in p ? p.text : '')).join('');
  /** Lists and records go behind "Details": the label already says what they hold. */
  protected readonly short = shortLabel;
  protected readonly rich = (f: Fact) => typeof f.value === 'object' && f.value !== null;

  protected readonly agentLabel = computed(
    () => AGENTS.find((a) => a.agent === this.q()?.agent)?.label ?? this.q()?.agent,
  );
}

const COORDS = /\(?\s*-?\d{1,3}\.\d+\s*,\s*-?\d{1,3}\.\d+\s*\)?/;

/**
 * A question as a person reads it: no checklist code ("D7: ") and no raw coordinates
 * ("around 29.98, 31.53" → "around the site").
 */
/**
 * The question as a short headline and the rest as lines: the first line (or, in one long
 * line, the text up to the first question mark), then everything after it.
 */
export function splitQuestion(q: string) {
  const [first, ...more] = q.split('\n');
  let head = first;
  let rest = more.join('\n');
  const ask = first.indexOf('?');
  if (!more.length && ask > 0 && ask < first.length - 1) {
    head = first.slice(0, ask + 1);
    rest = first.slice(ask + 1);
  }
  return { head: readable(head), body: parseReply(rest.trim()) };
}

export const readable = (q: string) =>
  q
    .replace(/^[A-Z]\d+[a-z]?:\s*/, '')
    .replace(new RegExp('\\bsite\\s*' + COORDS.source, 'i'), 'site')
    .replace(COORDS, ' the site')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([?.,])/g, '$1')
    .trim();
