import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { AgentField, formatValue } from './research.model';
import { ResearchStore } from './research.store';
import { SourceButton } from './source-button';

/** E5 + E7: one agent's summary card. Facts open their source; the summary can be edited and rerun. */
@Component({
  selector: 'app-agent-card',
  imports: [SourceButton],
  template: `
    @if (output(); as out) {
      <article
        class="card"
        [attr.aria-busy]="rerunning()"
        [attr.aria-labelledby]="field() + '-title'"
      >
        <header>
          <h3 [id]="field() + '-title'">{{ label() }}</h3>
          @if (rerunning()) {
            <span class="badge" role="status">Rerunning…</span>
          } @else if (!editing()) {
            <button type="button" class="btn btn--ghost" (click)="startEdit()">Edit</button>
          }
        </header>

        @if (editing()) {
          <form class="edit" (submit)="save($event)">
            <label [for]="field() + '-edit'">Summary</label>
            <textarea
              [id]="field() + '-edit'"
              rows="3"
              [value]="draft()"
              (input)="draft.set($any($event.target).value)"
            ></textarea>
            <p class="hint">Saving reruns the steps that depend on {{ label() }}.</p>
            <div class="edit-actions">
              <button type="button" class="btn" (click)="editing.set(false)">Cancel</button>
              <button type="submit" class="btn btn--primary" [disabled]="!draft().trim()">
                Save and rerun
              </button>
            </div>
          </form>
        } @else {
          <p class="summary">{{ out.summary }}</p>
        }

        <ul class="facts">
          @for (f of shownFacts(); track $index) {
            <li>
              <span class="fact-label">{{ f.label }}</span>
              <span class="fact-value">{{ format(f) }}</span>
              <app-source-button [fact]="f" [from]="label()" />
            </li>
          }
        </ul>

        @if (out.facts.length > preview) {
          <button
            type="button"
            class="more"
            [attr.aria-expanded]="open()"
            (click)="open.set(!open())"
          >
            {{ open() ? 'Show less' : 'Full report · ' + out.facts.length + ' facts' }}
          </button>
        }
      </article>
    }
  `,
  styleUrl: './agent-card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AgentCard {
  readonly field = input.required<AgentField>();
  readonly label = input.required<string>();

  private readonly store = inject(ResearchStore);
  protected readonly preview = 2;
  protected readonly open = signal(false);
  protected readonly editing = signal(false);
  protected readonly draft = signal('');
  protected readonly format = formatValue;

  protected readonly output = computed(() => this.store.output(this.field()));
  protected readonly rerunning = computed(() => this.store.rerunning().includes(this.field()));
  protected readonly shownFacts = computed(() => {
    const facts = this.output()?.facts ?? [];
    return this.open() ? facts : facts.slice(0, this.preview);
  });

  protected startEdit() {
    this.draft.set(this.output()?.summary ?? '');
    this.editing.set(true);
  }

  protected save(e: Event) {
    e.preventDefault();
    this.store.edit(this.field(), this.draft().trim());
    this.editing.set(false);
  }
}
