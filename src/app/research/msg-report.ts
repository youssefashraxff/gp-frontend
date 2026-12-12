import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { AGENT_ICONS } from './agent-icons';
import { scrubIds } from './reply-text';
import { AgentField, AGENTS, audienceOf } from './research.model';
import { FactValue, shortLabel } from './fact-value';
import { ResearchStore } from './research.store';
import type { GapsOutput } from '../shared/schemas/research_output.schema';
import { GapOpportunities } from './gap-opportunities';
import { SourceButton } from './source-button';

/** The full report of one agent, opened in the chat (FR-9), with edit and rerun (E7). */
@Component({
  selector: 'app-msg-report',
  imports: [SourceButton, GapOpportunities, FactValue],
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
          <p class="summary" dir="auto">{{ summary() }}</p>
        }

        @if (gaps(); as g) {
          <app-gap-opportunities [gaps]="g" />
        } @else if (audience().length) {
          @for (g of audience(); track $index) {
            <section class="group">
              <h4 dir="auto">{{ g.label }}</h4>
              <ul>
                @for (st of g.statements; track $index) {
                  <li dir="auto">{{ st }}</li>
                }
              </ul>
            </section>
          }
        } @else {
          <dl>
            @for (f of o.facts; track $index) {
              <div class="fact">
                <dt dir="auto">{{ short(f) }}</dt>
                <dd>
                  <app-fact-value [fact]="f" />
                  <app-source-button [fact]="f" [from]="label()" />
                </dd>
              </div>
            }
          </dl>
        }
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
  protected readonly short = shortLabel;
  protected readonly editing = signal(false);
  protected readonly draft = signal('');

  protected readonly out = computed(() => this.store.output(this.field()));
  protected readonly label = computed(
    () => AGENTS.find((a) => a.field === this.field())?.label ?? '',
  );
  protected readonly icon = computed(() => AGENT_ICONS[this.field()] ?? '');
  /** Gap analysis shows its ranked opportunities instead of a list of facts. */
  protected readonly gaps = computed(() => {
    const v = this.field() === 'gaps' ? this.store.fields()?.['gaps'] : null;
    return v && typeof v === 'object' && 'opportunities' in v ? (v as GapsOutput) : null;
  });
  protected readonly summary = computed(() => scrubIds(this.out()?.summary ?? ''));
  /** Segments: what it says about the audience, by group. */
  protected readonly audience = computed(() =>
    this.field() === 'segments' ? audienceOf(this.store.fields()?.['segments']) : [],
  );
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
