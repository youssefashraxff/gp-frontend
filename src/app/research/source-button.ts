import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { domainOf, Fact, factSource, SourceView } from './research.model';
import { ResearchStore } from './research.store';

/** The source behind one claim. Opens it in the Sources tab (every claim links to its source). */
@Component({
  selector: 'app-source-button',
  // A footnote marker, not a pill: a small number in the line, the source's name in the
  // tooltip and for screen readers. Reading the text comes first (Youssef, 12 Dec).
  template: `
    <button
      type="button"
      [attr.aria-pressed]="selected()"
      [attr.aria-label]="
        'Source ' + (no() ?? '') + ': ' + view().title + (view().date ? ', ' + view().date : '')
      "
      [title]="view().title + (domain() ? ' · ' + domain() : '')"
      (click)="store.selectedSource.set(view())"
    >
      @if (no(); as n) {
        {{ n }}
      } @else {
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
          <path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
        </svg>
      }
    </button>
  `,
  styles: `
    :host {
      display: inline-flex;
      vertical-align: super;
      line-height: 1;
    }
    button {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: var(--icon-sm);
      height: var(--icon-sm);
      padding: 0 var(--space-1);
      border: 0;
      border-radius: var(--radius-full);
      background: var(--surface-2);
      color: var(--text-muted);
      font-family: var(--font-mono);
      font-size: var(--text-xs);
      font-variant-numeric: tabular-nums;
      transition: background-color var(--dur-instant) var(--ease-out);
    }
    button[aria-pressed='true'] {
      background: var(--accent);
      color: var(--on-accent);
    }
    svg {
      width: var(--text-xs);
      height: var(--text-xs);
      fill: none;
      stroke: currentColor;
      stroke-width: 2;
      stroke-linecap: round;
    }
    @media (hover: hover) and (pointer: fine) {
      button:hover {
        color: var(--text);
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
  /** Its number in the Sources list (1-based), or null when it isn't listed. */
  protected readonly no = computed(() => this.store.sourceNo().get(this.view().id) ?? null);
}
