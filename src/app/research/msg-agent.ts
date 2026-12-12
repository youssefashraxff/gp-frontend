import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { AGENT_ICONS } from './agent-icons';
import { MsgReport } from './msg-report';
import { parseReply, scrubIds } from './reply-text';
import { AgentField, AGENTS, replyFacts } from './research.model';
import { ResearchStore } from './research.store';
import { SourceButton } from './source-button';

/**
 * One agent finished: its result as a chat reply, the moment it is done. The reply is the
 * agent's result reworded by the backend (short topics and bullets, each with its sources);
 * until it arrives, the summary stands in. "Show details" opens the full report right here.
 */
@Component({
  selector: 'app-msg-agent',
  imports: [MsgReport, SourceButton, NgTemplateOutlet],
  template: `
    <ng-template #line let-parts>
      @for (p of parts; track $index) {
        @if (p.ref) {
          @if (fact(p.ref); as f) {
            <app-source-button class="ref" [fact]="f" [from]="label()" [compact]="true" />
          }
        } @else if (p.bold) {
          <strong>{{ p.text }}</strong>
        } @else {
          <span>{{ p.text }}</span>
        }
      }
    </ng-template>
    <ng-template #items let-list>
      <ul>
        @for (item of list; track $index) {
          <li dir="auto">
            <ng-container *ngTemplateOutlet="line; context: { $implicit: item.parts }" />
            @if (item.children.length) {
              <ng-container *ngTemplateOutlet="items; context: { $implicit: item.children }" />
            }
          </li>
        }
      </ul>
    </ng-template>

    <article class="agent" [attr.aria-labelledby]="'a-' + uid">
      <header>
        <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="icon()" /></svg>
        <h3 [id]="'a-' + uid">{{ label() }} is done</h3>
      </header>

      @if (blocks(); as bs) {
        <div class="reply">
          @for (b of bs; track $index) {
            @switch (b.kind) {
              @case ('h') {
                <h4 dir="auto">
                  <ng-container *ngTemplateOutlet="line; context: { $implicit: b.parts }" />
                </h4>
              }
              @case ('p') {
                <p dir="auto">
                  <ng-container *ngTemplateOutlet="line; context: { $implicit: b.parts }" />
                </p>
              }
              @case ('ul') {
                <ng-container *ngTemplateOutlet="items; context: { $implicit: b.items }" />
              }
            }
          }
        </div>
      } @else {
        <p class="summary" dir="auto">{{ summary() }}</p>
        <p class="writing" role="status">Writing a short summary…</p>
      }

      @if (field() !== 'supervisor_review') {
        <button
          type="button"
          class="details"
          [attr.aria-expanded]="open()"
          [attr.aria-controls]="'d-' + uid"
          (click)="open.set(!open())"
        >
          {{ open() ? 'Hide details' : 'Show details' }}
          <svg class="icon chev" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M9 6l6 6-6 6" />
          </svg>
        </button>
        @if (open()) {
          <div class="more" [id]="'d-' + uid">
            <app-msg-report [field]="field()" />
            <button type="button" class="details" (click)="close()">Hide details</button>
          </div>
        }
      }
    </article>
  `,
  styleUrl: './msg-agent.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MsgAgent {
  readonly field = input.required<AgentField>();
  private readonly store = inject(ResearchStore);
  private static n = 0;
  protected readonly uid = ++MsgAgent.n;
  protected readonly open = signal(false);

  protected readonly label = computed(
    () => AGENTS.find((a) => a.field === this.field())?.label ?? '',
  );
  protected readonly icon = computed(() => AGENT_ICONS[this.field()] ?? AGENT_ICONS['gaps']);
  private readonly value = computed(() => this.store.fields()?.[this.field()]);
  protected readonly summary = computed(() =>
    scrubIds(String((this.value() as { summary?: string } | undefined)?.summary ?? '')),
  );
  protected readonly blocks = computed(() => {
    const text = this.store.replies()[this.field()];
    return text ? parseReply(text) : null;
  });
  private readonly facts = computed(() => replyFacts(this.value()));
  protected fact = (n: number) => this.facts()[n - 1] ?? null;

  /** Closing from the bottom brings the reply's header back into view. */
  protected close() {
    this.open.set(false);
    document.getElementById('a-' + this.uid)?.scrollIntoView({ block: 'nearest' });
  }
}
