import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ResearchStore } from './research.store';
import { SourceButton } from './source-button';

/** The Supervisor's close: open issues and the recommended business types to choose from. */
@Component({
  selector: 'app-msg-recs',
  imports: [SourceButton],
  template: `
    <section class="recs" aria-labelledby="recs-title">
      <h3 id="recs-title">Recommended business types</h3>
      @if (store.review()?.open_issues?.length) {
        <ul class="issues">
          @for (i of store.review()!.open_issues; track i) {
            <li>{{ i }}</li>
          }
        </ul>
      }

      <fieldset class="options" [disabled]="!!store.chosenType()">
        <legend class="sr-only">Pick a business type</legend>
        @for (r of store.recommended(); track r.business_type) {
          @let chosen = picked() === r.business_type;
          <div class="option" [class.option--on]="chosen">
            <label class="pick">
              <input
                type="radio"
                name="business-type"
                class="sr-only"
                [checked]="chosen"
                (change)="picked.set(r.business_type)"
              />
              <span class="radio" aria-hidden="true"></span>
              <span class="body">
                <span class="name">{{ r.business_type }}</span>
                <span class="reason">{{ r.reason }}</span>
              </span>
              <span class="origin">{{ r.origin === 'user' ? 'Your idea' : 'From research' }}</span>
            </label>
            <app-source-button [fact]="r.evidence[0]" from="Supervisor" />
          </div>
        }
      </fieldset>

      @if (!store.chosenType()) {
        <button
          type="button"
          class="btn btn--primary btn--lg"
          [disabled]="!picked()"
          (click)="store.choose(picked()!)"
        >
          {{ picked() ? 'Go with ' + picked() : 'Pick one to continue' }}
        </button>
      }
    </section>
  `,
  styleUrl: './msg-recs.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MsgRecs {
  protected readonly store = inject(ResearchStore);
  protected readonly picked = signal<string | null>(null);
}
