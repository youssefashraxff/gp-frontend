import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { marked } from 'marked';
import { previewOf, ProgressStep } from './research.model';

const CHEVRON = 'M9 6l6 6-6 6';

/** E4: one step an agent took. A step with an answer shows a one-line preview and opens to it. */
@Component({
  selector: 'app-msg-step',
  imports: [NgTemplateOutlet],
  template: `
    @let s = step();
    @if (s.body) {
      <button type="button" class="row" [attr.aria-expanded]="open()" (click)="open.set(!open())">
        <ng-container *ngTemplateOutlet="content" />
        <svg class="icon chev" viewBox="0 0 24 24" aria-hidden="true">
          <path [attr.d]="chevron" />
        </svg>
      </button>
    } @else {
      <div class="row"><ng-container *ngTemplateOutlet="content" /></div>
    }
    <ng-template #content>
      <span class="mark" aria-hidden="true">
        <svg class="icon" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
      </span>
      <span class="text">
        <span class="label" dir="auto">{{ s.label }}</span>
        @if (preview()) {
          <span class="preview" dir="auto">{{ preview() }}</span>
        }
      </span>
      @if (s.detail) {
        <span class="detail">{{ s.detail }}</span>
      }
    </ng-template>
    @if (s.list?.length) {
      <ol class="list">
        @for (item of s.list; track $index) {
          <li dir="auto">{{ item }}</li>
        }
      </ol>
    }
    @if (open()) {
      <!-- [innerHTML] is sanitized by Angular: scripts and event handlers are removed. -->
      <div class="md" [innerHTML]="html()"></div>
    }
  `,
  styleUrl: './msg-step.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MsgStep {
  readonly step = input.required<ProgressStep>();
  protected readonly chevron = CHEVRON;
  protected readonly open = signal(false);
  protected readonly preview = computed(() => previewOf(this.step().body ?? ''));
  // dir="auto" on every block, so each Arabic paragraph reads right to left on its own.
  protected readonly html = computed(() =>
    (marked.parse(this.step().body ?? '', { async: false }) as string).replace(
      /<(p|li|h[1-6]|blockquote|td|th)>/g,
      '<$1 dir="auto">',
    ),
  );
}

/** "How this was researched": the plan and every step, folded into one accordion. */
@Component({
  selector: 'app-msg-steps',
  imports: [MsgStep],
  template: `
    <section class="card" aria-labelledby="how-title">
      <h3 class="head">
        <button
          type="button"
          id="how-title"
          [attr.aria-expanded]="open()"
          (click)="open.set(!open())"
        >
          <span class="title">How this was researched</span>
          <span class="detail">{{ steps().length }} steps</span>
          <svg class="icon chev" viewBox="0 0 24 24" aria-hidden="true">
            <path [attr.d]="chevron" />
          </svg>
        </button>
      </h3>
      @if (open()) {
        <ol class="steps">
          @for (s of steps(); track $index) {
            <li><app-msg-step [step]="s" /></li>
          }
        </ol>
      }
    </section>
  `,
  styleUrl: './msg-step.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MsgSteps {
  readonly steps = input.required<ProgressStep[]>();
  protected readonly chevron = CHEVRON;
  protected readonly open = signal(false);
}
