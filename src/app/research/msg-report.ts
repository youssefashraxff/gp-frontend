import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { AGENT_ICONS } from './msg-findings';
import { AgentField, AGENTS, formatValue } from './research.model';
import { ResearchStore } from './research.store';
import { SourceButton } from './source-button';

/** The full report of one agent, opened in the chat (FR-9), with edit and rerun (E7). */
@Component({
  selector: 'app-msg-report',
  imports: [SourceButton],
  template: `
    @if (out(); as o) {
      <article class="report" [attr.aria-busy]="rerunning()" [attr.aria-labelledby]="'r-' + uid">
        <header>
          <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="icon()" /></svg>
          <h3 [id]="'r-' + uid">{{ label() }} · full report</h3>
          @if (rerunning()) {
            <span class="updating" role="status">Updating…</span>
          } @else if (!editing()) {
            <button type="button" class="btn btn--outline" (click)="startEdit()">Edit</button>
          }
        </header>

        @if (editing()) {
          <form class="edit" (submit)="save($event)">
            <label [for]="'e-' + uid">Summary</label>
            <textarea
              [id]="'e-' + uid"
              rows="3"
              [value]="draft()"
              (input)="draft.set($any($event.target).value)"
            ></textarea>
            <p class="hint">Saving reruns everything that depends on {{ label() }}.</p>
            <div class="row">
              <button type="button" class="btn btn--plain" (click)="editing.set(false)">
                Cancel
              </button>
              <button type="submit" class="btn btn--primary" [disabled]="!draft().trim()">
                Save and rerun
              </button>
            </div>
          </form>
        } @else {
          <p class="summary">{{ o.summary }}</p>
        }

        <dl>
          @for (f of o.facts; track $index) {
            <div class="fact">
              <dt>{{ f.label }}</dt>
              <dd>
                <span class="value">{{ format(f) }}</span>
                <app-source-button [fact]="f" [from]="label()" />
              </dd>
            </div>
          }
        </dl>
      </article>
    }
  `,
  styleUrl: './msg-report.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MsgReport {
  readonly field = input.required<AgentField>();
  private readonly store = inject(ResearchStore);
  private static n = 0;
  protected readonly uid = ++MsgReport.n;
  protected readonly format = formatValue;
  protected readonly editing = signal(false);
  protected readonly draft = signal('');

  protected readonly out = computed(() => this.store.output(this.field()));
  protected readonly label = computed(
    () => AGENTS.find((a) => a.field === this.field())?.label ?? '',
  );
  protected readonly icon = computed(() => AGENT_ICONS[this.field()] ?? '');
  protected readonly rerunning = computed(() => this.store.rerunning().includes(this.field()));

  protected startEdit() {
    this.draft.set(this.out()?.summary ?? '');
    this.editing.set(true);
  }

  protected save(e: Event) {
    e.preventDefault();
    this.store.edit(this.field(), this.draft().trim());
    this.editing.set(false);
  }
}
