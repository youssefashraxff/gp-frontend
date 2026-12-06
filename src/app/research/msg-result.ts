import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { bySection, humanize, numberParts, sectionOf } from './research.model';
import { ResearchStore } from './research.store';
import { SourceButton } from './source-button';

const CHEVRON = 'M9 6l6 6-6 6';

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
        <dl class="tiles">
          <div class="tile">
            <dt>Facts</dt>
            <dd>{{ r.claims.length }}</dd>
          </div>
          <div class="tile">
            <dt>Sources</dt>
            <dd>{{ store.sources().length }}</dd>
          </div>
          <div class="tile tile--accent">
            <dt>Needs your answer</dt>
            <dd>{{ r.questions }}</dd>
          </div>
          <div class="tile">
            <dt>Market gaps</dt>
            <dd>{{ r.marketGaps.length }}</dd>
          </div>
          <div class="tile">
            <dt>Research gaps</dt>
            <dd>{{ r.gaps.length }}</dd>
          </div>
        </dl>
      </section>
    }
  `,
  styleUrl: './msg-result.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MsgResult {
  protected readonly store = inject(ResearchStore);
  protected readonly more = signal(false);
  protected readonly agent = computed(() => humanize(this.store.result()?.agent ?? 'research'));
  /** The summary's first sentence is the headline; the rest is the explanation. */
  protected readonly split = computed(() => {
    const s = this.store.result()?.summary ?? '';
    const m = /^(.+?[.!?])\s+(.+)$/s.exec(s);
    return m ? { headline: m[1], rest: m[2] } : { headline: s, rest: '' };
  });
}

/** E5 findings: one card per research section; folded, it shows the first fact on one line. */
@Component({
  selector: 'app-msg-claims',
  imports: [SourceButton, NgTemplateOutlet],
  template: `
    @for (g of groups(); track g.code) {
      @let open = opened().has(g.code);
      <section class="card card--tight" [attr.aria-labelledby]="'sec-' + g.code">
        <h3 class="head">
          <button
            type="button"
            [id]="'sec-' + g.code"
            [attr.aria-expanded]="open"
            (click)="toggle(g.code)"
          >
            <span class="title">{{ g.name }}</span>
            <span class="meta"
              >{{ g.items.length }} {{ g.items.length === 1 ? 'fact' : 'facts' }}</span
            >
            <svg class="icon chev" viewBox="0 0 24 24" aria-hidden="true">
              <path [attr.d]="chevron" />
            </svg>
          </button>
        </h3>
        <ng-template #claim let-f>
          @for (p of f.parts; track $index) {
            @if (p.num) {
              <strong class="num">{{ p.text }}</strong>
            } @else {
              <!-- A span, not bare text: bare text keeps the template's line breaks as spaces. -->
              <span>{{ p.text }}</span>
            }
          }
        </ng-template>
        @if (!open) {
          <!-- The takeaway: the first fact on one line. -->
          <p class="claim takeaway" dir="auto">
            <ng-container *ngTemplateOutlet="claim; context: { $implicit: g.items[0] }" />
          </p>
        } @else {
          <ul class="facts">
            @for (f of g.items; track $index) {
              <li>
                <p class="claim" dir="auto">
                  <ng-container *ngTemplateOutlet="claim; context: { $implicit: f }" />
                </p>
                <div class="row">
                  @if (f.date) {
                    <span class="date">{{ f.date }}</span>
                  } @else {
                    <span class="tag tag--weak">Undated</span>
                  }
                  @for (s of f.sources; track s.id) {
                    <app-source-button [source]="s" [compact]="true" />
                  }
                  @for (id of f.missing; track id) {
                    <span class="tag tag--weak" title="This source id isn’t in the run"
                      >{{ id }} missing</span
                    >
                  }
                </div>
              </li>
            }
          </ul>
        }
      </section>
    } @empty {
      <p class="muted">No facts in this result.</p>
    }
  `,
  styleUrl: './msg-result.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'stack' },
})
export class MsgClaims {
  protected readonly store = inject(ResearchStore);
  protected readonly chevron = CHEVRON;
  protected readonly opened = signal(new Set<string>());

  /** Each fact joins the section of its first known source; numbers split out for emphasis. */
  protected readonly groups = computed(() => {
    const byId = this.store.sourceById();
    const facts = (this.store.result()?.claims ?? []).map((c) => {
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
  });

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
      <section class="card card--tight" aria-labelledby="gaps-title">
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
      <section class="card card--tight" aria-labelledby="mgaps-title">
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
                <span class="tag">{{ g.type }}</span>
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
