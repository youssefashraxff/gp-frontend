import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { domainOf, Fact, factSource, SourceView } from './research.model';
import { ResearchStore } from './research.store';

/** The source behind one claim. Opens it in the Sources tab (every claim links to its source). */
@Component({
  selector: 'app-source-button',
  template: `
    <button
      type="button"
      [attr.aria-pressed]="selected()"
      [attr.aria-label]="'Source: ' + view().title + (view().date ? ', ' + view().date : '')"
      [title]="view().title"
      (click)="store.selectedSource.set(view())"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
        <path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
      </svg>
      <span>{{ compact() ? domain() || view().id : view().title }}</span>
    </button>
  `,
  styles: `
    :host {
      display: inline-flex;
      max-width: 100%;
      min-width: 0;
    }
    button {
      display: inline-flex;
      align-items: center;
      gap: var(--space-1);
      max-width: min(28ch, 100%);
      min-height: var(--control-sm);
      padding: 0 var(--space-3);
      border: 0;
      border-radius: var(--radius-full);
      background: var(--bg);
      box-shadow: inset 0 0 0 1px var(--border);
      color: var(--text-muted);
      font-size: var(--text-xs);
      font-weight: var(--weight-medium);
      transition: box-shadow var(--dur-instant) var(--ease-out);
    }
    button[aria-pressed='true'] {
      box-shadow: inset 0 0 0 1.5px var(--accent);
      background: var(--accent-bg);
      color: var(--accent-text);
    }
    span {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    svg {
      width: var(--icon-sm);
      height: var(--icon-sm);
      flex: none;
      fill: none;
      stroke: currentColor;
      stroke-width: 2;
      stroke-linecap: round;
    }
    @media (hover: hover) and (pointer: fine) {
      button:hover {
        box-shadow: inset 0 0 0 1px var(--border-strong);
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SourceButton {
  /** Pass a `source`, or a schema `fact` and the card it is `from`. */
  readonly source = input<SourceView>();
  readonly fact = input<Fact>();
  readonly from = input('');
  /** Show the source's domain instead of its title (the title stays in the tooltip). */
  readonly compact = input(false);
  protected readonly store = inject(ResearchStore);
  protected readonly view = computed(
    () => this.source() ?? factSource(this.fact() as Fact, this.from()),
  );
  protected readonly domain = computed(() => domainOf(this.view().url));
  protected readonly selected = computed(() => this.store.selectedSource()?.id === this.view().id);
}
