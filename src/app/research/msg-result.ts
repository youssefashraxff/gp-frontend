import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { bySection, Claim, humanize, numberParts, sectionOf, SourceView } from './research.model';
import { ResearchStore } from './research.store';
import { SourceButton } from './source-button';

const CHEVRON = 'M9 6l6 6-6 6';

/** Each fact joins the section of its first known source; numbers split out for emphasis. */
function claimGroups(claims: Claim[], byId: Map<string, SourceView>) {
  const facts = claims.map((c) => {
    const sources = c.sourceIds.flatMap((id) => byId.get(id) ?? []);
    return {
      parts: numberParts(c.text),
      sources,
      missing: c.sourceIds.filter((id) => !byId.has(id)),
      section: sources.find((s) => s.section)?.section ?? '',
      date: c.asOf ?? sources.find((s) => s.date)?.date ?? null,
    };
  });
  return bySection(facts, (f) => f.section);
}

/** Opens a folded card when the overview asks for it (`store.reveal`). */
function openOn(store: ResearchStore, id: (target: string) => boolean, open: () => void) {
  effect(() => {
    const r = store.reveal();
    if (r && id(r.id)) untracked(open);
  });
}

/** E5 overview: the headline, a short summary, and the numbers that matter as tiles. */
@Component({
  selector: 'app-msg-result',
  template: `
    @if (store.result(); as r) {
      <section class="card" aria-labelledby="overview-title">
        <p class="eyebrow">{{ agent() }} · Overview</p>
        <h3 id="overview-title" class="headline" dir="auto">{{ split().headline }}</h3>
        @if (split().rest) {
          <p class="body" dir="auto" [class.clamp]="!more()">{{ split().rest }}</p>
          <button
            type="button"
            class="more"
            [attr.aria-expanded]="more()"
            (click)="more.set(!more())"
          >
            {{ more() ? 'Show less' : 'Show more' }}
          </button>
        }
        <!-- Each number opens its section below: the overview is the table of contents. -->
        <nav class="tiles" aria-label="Go to a part of the result">
          @if (r.marketGaps.length) {
            <button type="button" class="tile" (click)="store.jumpTo('mgaps')">
              <span class="n">{{ r.marketGaps.length }}</span>
              <span class="l">Market gaps</span>
            </button>
          }
          <button type="button" class="tile" (click)="store.jumpTo('findings')">
            <span class="n">{{ r.claims.length }}</span>
            <span class="l">Facts</span>
          </button>
          <button type="button" class="tile" (click)="store.jumpTo('rgaps')">
            <span class="n">{{ r.gaps.length }}</span>
            <span class="l">Research gaps</span>
          </button>
          <button type="button" class="tile" (click)="openSources()">
            <span class="n">{{ store.sources().length }}</span>
            <span class="l">Sources</span>
          </button>
          @if (r.questions) {
            <button type="button" class="tile tile--accent" (click)="toQuestions()">
              <span class="n">{{ r.questions }}</span>
              <span class="l">Need your answer</span>
            </button>
          }
        </nav>
        @if (sections().length) {
          <nav class="sections" aria-label="Sections">
            @for (g of sections(); track g.code) {
              <button
                type="button"
                class="chip"
                (click)="store.jumpTo('sec-' + (g.code || 'other'))"
              >
                {{ g.name }} <span class="c">{{ g.items.length }}</span>
              </button>
            }
          </nav>
        }
      </section>
    }
  `,
  styleUrl: './msg-result.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MsgResult {
  protected readonly store = inject(ResearchStore);
  protected readonly sections = computed(() =>
    claimGroups(this.store.result()?.claims ?? [], this.store.sourceById()),
  );

  protected openSources() {
    this.store.panelTab.set('sources');
    this.store.jumpTo('panel-sources');
  }

  protected toQuestions() {
    const first = this.store.messages().find((m) => m.kind === 'question');
    if (first?.escalationId) this.store.jumpTo('q-' + first.escalationId);
  }
  protected readonly more = signal(false);
  protected readonly agent = computed(() => humanize(this.store.result()?.agent ?? 'research'));
  /** The summary's first sentence is the headline; the rest is the explanation. */
  protected readonly split = computed(() => {
    const s = this.store.result()?.summary ?? '';
    const m = /^(.+?[.!?])\s+(.+)$/s.exec(s);
    return m ? { headline: m[1], rest: m[2] } : { headline: s, rest: '' };
  });
}

/** Line icons per research section (one style, 24px grid, stroked), like the agent rows. */
const SECTION_ICONS: Record<string, string> = {
  SF: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10z M12 13a1 1 0 1 0 0-2',
  MD: 'M4 19h16 M6 15l4-5 3 3 5-7',
  AP: 'M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z M12 7v5 M9.5 9.5h5',
  DS: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M3 20a6 6 0 0 1 12 0 M17 11a3 3 0 1 0 0-6 M21 20a6 6 0 0 0-4-5.6',
  SU: 'M4 10l2-6h12l2 6 M4 10h16v10H4z M10 20v-5h4v5',
  PR: 'M3 12l9-9h8v8l-9 9z M16 8h.01',
  '': 'M4 4h6v6H4z M14 14h6v6h-6z M14 4h6v6h-6z M4 14h6v6',
};

/**
 * E5 findings as one sheet: a row per research section (name and key number | the takeaway and
 * its numbered sources). "N facts" opens the rest of the section in place.
 */
@Component({
  selector: 'app-msg-claims',
  imports: [SourceButton, NgTemplateOutlet],
  template: `
    <ng-template #claim let-f>
      @for (p of f.parts; track $index) {
        @if (p.num) {
          <strong class="num-in">{{ p.text }}</strong>
        } @else {
          <!-- A span, not bare text: bare text keeps the template's line breaks as spaces. -->
          <span>{{ p.text }}</span>
        }
      }
    </ng-template>
    <div class="sheet" id="findings">
      @for (g of groups(); track g.code) {
        @let open = opened().has(g.code);
        @let first = g.items[0];
        <article
          class="row"
          [id]="'sec-' + (g.code || 'other')"
          [attr.aria-labelledby]="'sec-h-' + (g.code || 'other')"
        >
          <div class="lead">
            <header>
              <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
                <path [attr.d]="icons[g.code] ?? icons['']" />
              </svg>
              <h3 [id]="'sec-h-' + (g.code || 'other')">{{ g.name }}</h3>
            </header>
            @if (g.hero; as h) {
              <p class="hero">
                <span class="num mono">{{ h }}</span>
              </p>
            }
          </div>

          <div class="body">
            <p class="summary" dir="auto">
              <ng-container *ngTemplateOutlet="claim; context: { $implicit: first }" />
            </p>
            <footer>
              <span class="sources">
                @for (s of first.sources.slice(0, 2); track s.id) {
                  <app-source-button [source]="s" />
                }
              </span>
              @if (g.items.length > 1) {
                <button
                  type="button"
                  class="open"
                  [attr.aria-expanded]="open"
                  [attr.aria-controls]="'facts-' + (g.code || 'other')"
                  (click)="toggle(g.code)"
                >
                  {{ g.items.length }} facts
                  <svg class="icon chev" viewBox="0 0 24 24" aria-hidden="true">
                    <path [attr.d]="chevron" />
                  </svg>
                </button>
              } @else {
                <span class="count">1 fact</span>
              }
            </footer>
            @if (open) {
              <ul class="more-facts" [id]="'facts-' + (g.code || 'other')">
                @for (f of g.items.slice(1); track $index) {
                  <li>
                    <p class="claim" dir="auto">
                      <ng-container *ngTemplateOutlet="claim; context: { $implicit: f }" />
                    </p>
                    <div class="row-meta">
                      @if (f.date) {
                        <span class="date">{{ f.date }}</span>
                      } @else {
                        <span class="tag">Undated</span>
                      }
                      @for (s of f.sources; track s.id) {
                        <app-source-button [source]="s" />
                      }
                      @for (id of f.missing; track id) {
                        <span class="tag" title="This source id isn’t in the run"
                          >{{ id }} missing</span
                        >
                      }
                    </div>
                  </li>
                }
              </ul>
            }
          </div>
        </article>
      } @empty {
        <p class="empty">No facts in this result.</p>
      }
    </div>
  `,
  styleUrl: './msg-sheet.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MsgClaims {
  protected readonly store = inject(ResearchStore);
  protected readonly chevron = CHEVRON;
  protected readonly icons = SECTION_ICONS;
  protected readonly opened = signal(new Set<string>());

  protected readonly groups = computed(() =>
    // The row's big number: the first number in its first fact, as in the agent rows.
    claimGroups(this.store.result()?.claims ?? [], this.store.sourceById()).map((g) => ({
      ...g,
      hero: g.items[0].parts.find((p) => p.num)?.text ?? null,
    })),
  );

  constructor() {
    openOn(
      this.store,
      (id) => id.startsWith('sec-'),
      () => {
        const code = this.store.reveal()!.id.slice(4);
        this.opened.update((s) => new Set(s).add(code === 'other' ? '' : code));
      },
    );
  }

  protected toggle(code: string) {
    this.opened.update((s) => {
      const next = new Set(s);
      if (!next.delete(code)) next.add(code);
      return next;
    });
  }
}

/** What the agent could not find: folded to a count, grouped by section when opened. */
@Component({
  selector: 'app-msg-gaps',
  template: `
    @if (store.result(); as r) {
      <section class="card card--tight" id="rgaps" aria-labelledby="gaps-title">
        <h3 class="head">
          <button
            type="button"
            id="gaps-title"
            [attr.aria-expanded]="open()"
            (click)="open.set(!open())"
          >
            <span class="title">Research gaps</span>
            <span class="sub">What the agent couldn’t find out</span>
            <span class="meta">{{ r.gaps.length }} {{ r.gaps.length === 1 ? 'gap' : 'gaps' }}</span>
            <svg class="icon chev" viewBox="0 0 24 24" aria-hidden="true">
              <path [attr.d]="chevron" />
            </svg>
          </button>
        </h3>
        @if (open()) {
          @for (g of groups(); track g.code) {
            <h4 dir="auto">{{ g.name }}</h4>
            <ul class="gaps">
              @for (item of g.items; track $index) {
                <li>
                  @if (item.id) {
                    <span class="tag">{{ item.id }}</span>
                  }
                  <span dir="auto">{{ item.text }}</span>
                </li>
              }
            </ul>
          } @empty {
            <p class="muted">Nothing missing. The agent covered the whole checklist.</p>
          }
        }
      </section>
    }
  `,
  styleUrl: './msg-result.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MsgGaps {
  protected readonly store = inject(ResearchStore);
  protected readonly chevron = CHEVRON;
  protected readonly open = signal(false);

  constructor() {
    openOn(
      this.store,
      (id) => id === 'rgaps',
      () => this.open.set(true),
    );
  }
  protected readonly groups = computed(() =>
    bySection(this.store.result()?.gaps ?? [], (g) => sectionOf(g.id ?? '')),
  );
}

/** E5 market gaps: what the area lacks, a finding in its own right. Open by default. */
@Component({
  selector: 'app-msg-market-gaps',
  imports: [SourceButton],
  template: `
    @if (store.result(); as r) {
      <section class="card card--tight" id="mgaps" aria-labelledby="mgaps-title">
        <h3 class="head">
          <button
            type="button"
            id="mgaps-title"
            [attr.aria-expanded]="open()"
            (click)="open.set(!open())"
          >
            <span class="title">Market gaps</span>
            <span class="sub">What the area is missing</span>
            <span class="meta"
              >{{ r.marketGaps.length }} {{ r.marketGaps.length === 1 ? 'gap' : 'gaps' }}</span
            >
            <svg class="icon chev" viewBox="0 0 24 24" aria-hidden="true">
              <path [attr.d]="chevron" />
            </svg>
          </button>
        </h3>
        @if (open()) {
          <ul class="facts">
            @for (g of items(); track $index) {
              <li>
                <span class="tag tag--hl">{{ g.type }}</span>
                <p class="claim" dir="auto">{{ g.missing }}</p>
                <p class="basis" dir="auto">{{ g.basis }}</p>
                @if (g.sources.length) {
                  <div class="row">
                    @for (s of g.sources; track s.id) {
                      <app-source-button [source]="s" [compact]="true" />
                    }
                  </div>
                }
              </li>
            }
          </ul>
        }
      </section>
    }
  `,
  styleUrl: './msg-result.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MsgMarketGaps {
  protected readonly store = inject(ResearchStore);
  protected readonly chevron = CHEVRON;
  protected readonly open = signal(true);

  constructor() {
    openOn(
      this.store,
      (id) => id === 'mgaps',
      () => this.open.set(true),
    );
  }
  protected readonly items = computed(() => {
    const byId = this.store.sourceById();
    return (this.store.result()?.marketGaps ?? []).map((g) => ({
      type: humanize(g.businessType),
      missing: g.missing,
      basis: g.basis,
      sources: g.sourceIds.flatMap((id) => byId.get(id) ?? []),
    }));
  });
}
