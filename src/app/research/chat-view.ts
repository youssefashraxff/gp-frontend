import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Avatar } from '../ui/avatar';
import { EscalationCard } from './escalation-card';
import { Island } from './island';
import { MsgFindings } from './msg-findings';
import { MsgRecs } from './msg-recs';
import { MsgReport } from './msg-report';
import { MsgRun } from './msg-run';
import { MsgSite } from './msg-site';
import { ResearchStore } from './research.store';

/** The chat: the main interface. Messages are text or one of the research components. */
@Component({
  selector: 'app-chat-view',
  imports: [Avatar, Island, EscalationCard, MsgSite, MsgRun, MsgFindings, MsgReport, MsgRecs],
  templateUrl: './chat-view.html',
  styleUrl: './chat-view.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.empty]': 'store.messages().length === 0' },
})
export class ChatView {
  protected readonly store = inject(ResearchStore);
  protected readonly draft = signal('');
  protected readonly examples = ['New Cairo, 5th Settlement', 'Sahl Hasheesh', 'Zamalek'];
  private readonly scroller = viewChild<ElementRef<HTMLElement>>('scroller');

  protected readonly placeholder = computed(() => {
    if (this.store.escalation()) return 'Type your answer…';
    if (!this.store.concept()) return 'Enter a place, or drop the pin on the map';
    return 'Ask about this site…';
  });

  constructor() {
    // Follow the conversation: scroll to the newest message.
    effect(() => {
      this.store.messages();
      untracked(() =>
        requestAnimationFrame(() => {
          const el = this.scroller()?.nativeElement;
          el?.scrollTo?.({ top: el.scrollHeight, behavior: 'smooth' });
        }),
      );
    });
  }

  protected submit(e?: Event) {
    e?.preventDefault();
    this.store.send(this.draft());
    this.draft.set('');
  }

  protected keydown(e: KeyboardEvent) {
    // Enter sends, Shift+Enter adds a line (as in Messages).
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      this.submit();
      (e.target as HTMLTextAreaElement).value = '';
    }
  }

  protected example(text: string) {
    this.store.send(text);
  }

  protected value = (e: Event) => (e.target as HTMLTextAreaElement).value;
}
