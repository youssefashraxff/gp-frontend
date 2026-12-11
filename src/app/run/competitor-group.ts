import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { CompetitorGroup, summarize } from './run.model';

const TOP = 5;

/**
 * One business type's competitors, summary first: how many, how they rate, how busy they are,
 * then the 5 busiest. The full list (67 clinics, 60 offices…) opens on demand.
 */
@Component({
  selector: 'app-competitor-group',
  imports: [DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h4 class="type">{{ group().business_type }}</h4>
    <dl class="stats">
      <div>
        <dt>Places found</dt>
        <dd>{{ s().count }}</dd>
      </div>
      <div>
        <dt>Direct · substitute</dt>
        <dd>{{ s().direct }} · {{ s().substitute }}</dd>
      </div>
      <div>
        <dt>Average rating</dt>
        <dd>{{ s().avgRating === null ? '–' : (s().avgRating | number: '1.1-1') }}</dd>
      </div>
      <div>
        <dt>Reviews in total</dt>
        <dd>{{ s().reviews | number }}</dd>
      </div>
    </dl>

    @if (s().count) {
      <table [id]="listId()">
        <caption class="sr-only">
          {{
            group().business_type
          }}, busiest first
        </caption>
        <thead>
          <tr>
            <th scope="col">Name</th>
            <th scope="col">Kind</th>
            <th scope="col" class="num">Rating</th>
            <th scope="col" class="num">Reviews</th>
          </tr>
        </thead>
        <tbody>
          @for (c of shown(); track $index) {
            <tr>
              <td class="name">
                @if (c.url) {
                  <a [href]="c.url" target="_blank" rel="noopener">{{ c.name }}</a>
                } @else {
                  {{ c.name }}
                }
                @if (c.address) {
                  <span class="addr">{{ c.address }}</span>
                }
              </td>
              <td>{{ c.kind ?? '–' }}</td>
              <td class="num">{{ c.rating ?? '–' }}</td>
              <td class="num">{{ c.reviews === null ? '–' : (c.reviews | number) }}</td>
            </tr>
          }
        </tbody>
      </table>
      @if (s().count > top) {
        <button
          type="button"
          class="more"
          [attr.aria-expanded]="open()"
          [attr.aria-controls]="listId()"
          (click)="open.set(!open())"
        >
          {{ open() ? 'Show the top ' + top + ' only' : 'Show all ' + s().count }}
        </button>
      }
    } @else {
      <p class="empty">No places found for this type.</p>
    }
  `,
  styleUrl: './competitor-group.scss',
})
export class CompetitorGroupView {
  readonly group = input.required<CompetitorGroup>();
  protected readonly top = TOP;
  protected readonly open = signal(false);
  protected readonly s = computed(() => summarize(this.group()));
  protected readonly shown = computed(() =>
    this.open() ? this.s().ranked : this.s().ranked.slice(0, TOP),
  );
  protected readonly listId = computed(
    () => 'list-' + this.group().business_type.replace(/\W+/g, '-'),
  );
}
