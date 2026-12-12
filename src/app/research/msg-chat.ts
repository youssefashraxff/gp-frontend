import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Avatar } from '../ui/avatar';
import { parseReply } from './reply-text';

/**
 * The assistant's answer to a free question about the run, drawn as it streams in. The
 * backend writes Markdown (short paragraphs, bold topics, bullets); it is shown like the
 * agents' replies, without a card around it, as a normal chat answer.
 */
@Component({
  selector: 'app-msg-chat',
  imports: [Avatar, NgTemplateOutlet],
  template: `
    <ng-template #line let-parts>
      @for (p of parts; track $index) {
        @if (p.bold) {
          <strong>{{ p.text }}</strong>
        } @else if (p.text) {
          <span>{{ p.text }}</span>
        }
      }
    </ng-template>
    <ng-template #items let-list>
      <ul>
        @for (item of list; track $index) {
          <li dir="auto">
            <ng-container *ngTemplateOutlet="line; context: { $implicit: item.parts }" />
            @if (item.children.length) {
              <ng-container *ngTemplateOutlet="items; context: { $implicit: item.children }" />
            }
          </li>
        }
      </ul>
    </ng-template>

    <div class="say">
      <app-avatar [state]="pending() ? 'working' : 'idle'" [size]="28" />
      <div class="answer" [attr.aria-busy]="pending()" aria-live="polite">
        @for (b of blocks(); track $index) {
          @switch (b.kind) {
            @case ('h') {
              <p dir="auto">
                <strong
                  ><ng-container *ngTemplateOutlet="line; context: { $implicit: b.parts }"
                /></strong>
              </p>
            }
            @case ('p') {
              <p dir="auto">
                <ng-container *ngTemplateOutlet="line; context: { $implicit: b.parts }" />
              </p>
            }
            @case ('ul') {
              <ng-container *ngTemplateOutlet="items; context: { $implicit: b.items }" />
            }
          }
        } @empty {
          <p class="thinking" role="status">Thinking…</p>
        }
      </div>
    </div>
  `,
  styleUrl: './msg-chat.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MsgChat {
  readonly text = input.required<string>();
  readonly pending = input(false);
  protected readonly blocks = computed(() => parseReply(this.text()));
}
