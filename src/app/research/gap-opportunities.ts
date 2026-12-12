import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { GapsOutput } from '../shared/schemas/research_output.schema';
import { plainText } from './fact-value';
import { SourceButton } from './source-button';

const CRITERIA = [
  { key: 'demand', label: 'Demand' },
  { key: 'competition', label: 'Competition' },
  { key: 'fit', label: 'Fit' },
] as const;

/**
 * Gap analysis in its full report: the ranked opportunities, best first. Each shows whether
 * the area lacks it or is saturated, its three scores (1 to 5) with the reason and the sources
 * behind each, and the total out of 15. Business types the evidence speaks against, and the
 * ideas the checks removed, are folded away below.
 */
@Component({
  selector: 'app-gap-opportunities',
  imports: [SourceButton],
  template: `
    @let g = gaps();
    <ol class="opps" aria-label="Opportunities, best first">
      @for (o of g.opportunities; track o.rank) {
        <li class="opp">
          <header>
            <span class="rank mono" aria-hidden="true">{{ o.rank }}</span>
            <span class="what">
              <span class="concept" dir="auto">{{ o.concept }}</span>
              <span class="meta">
                {{ o.business_type }} ·
                <span class="tag" [attr.data-situation]="o.situation">{{
                  o.situation === 'missing' ? 'Missing here' : 'Saturated: win by being different'
                }}</span>
                @if (o.origin === 'user') {
                  · you asked about it
                }
              </span>
            </span>
            <span class="total" [attr.aria-label]="'Total ' + o.total + ' out of 15'">
              <span class="mono">{{ o.total }}</span
              ><small>/15</small>
            </span>
          </header>
          <p class="reason" dir="auto">{{ o.reason }}</p>
          <dl class="scores">
            @for (c of criteria; track c.key) {
              @let s = o[c.key];
              <div class="score">
                <dt>
                  {{ c.label }}
                  <span class="dots" [attr.aria-label]="s.score + ' out of 5'">
                    @for (i of five; track i) {
                      <span class="dot" [class.on]="i <= s.score"></span>
                    }
                  </span>
                </dt>
                <dd>
                  <span dir="auto">{{ s.reason }}</span>
                  <span class="sources">
                    @for (f of s.evidence; track $index) {
                      <app-source-button [fact]="f" from="Gaps" />
                    }
                  </span>
                </dd>
              </div>
            }
          </dl>
          @if (o.nearest_competitor; as n) {
            <p class="nearest">
              Nearest similar place: {{ nearest(n) }}
              <app-source-button [fact]="n" from="Gaps" />
            </p>
          }
        </li>
      } @empty {
        <li class="empty">No opportunity passed the checks.</li>
      }
    </ol>

    @if (g.not_suitable.length) {
      <details class="more">
        <summary>Not a good fit here ({{ g.not_suitable.length }})</summary>
        <ul>
          @for (n of g.not_suitable; track $index) {
            <li>
              <strong>{{ n.business_type }}</strong
              >: {{ n.reason }}
              @for (f of n.evidence; track $index) {
                <app-source-button [fact]="f" from="Gaps" />
              }
            </li>
          }
        </ul>
      </details>
    }
    @if (g.dropped.length) {
      <details class="more">
        <summary>Removed by the checks ({{ g.dropped.length }})</summary>
        <ul>
          @for (d of g.dropped; track $index) {
            <li>
              <strong>{{ d.concept }}</strong> ({{ d.business_type }}): {{ d.why }}
            </li>
          }
        </ul>
      </details>
    }
  `,
  styleUrl: './gap-opportunities.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GapOpportunities {
  readonly gaps = input.required<GapsOutput>();
  protected readonly criteria = CRITERIA;
  protected readonly five = [1, 2, 3, 4, 5];
  /** "Pharmacy X, 1,500 m": the value can be a record ({name, distance_m}), not a number. */
  protected readonly nearest = (n: { value?: unknown; unit?: string }) =>
    typeof n.value === 'object' && n.value !== null
      ? plainText(n.value)
      : `${n.value}${n.unit ? ' ' + n.unit : ''}`;
}
