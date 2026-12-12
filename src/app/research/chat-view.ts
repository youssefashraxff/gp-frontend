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
import { ActivityFeed } from './activity-feed';
import { EscalationCard } from './escalation-card';
import { MsgAgent } from './msg-agent';
import { MsgChat } from './msg-chat';
import { QuestionsCard } from './questions-card';
import { MsgFindings } from './msg-findings';
import { MsgRecs } from './msg-recs';
import { MsgClaims, MsgGaps, MsgMarketGaps, MsgResult } from './msg-result';
import { MsgReport } from './msg-report';
import { MsgRun } from './msg-run';
import { MsgSite } from './msg-site';
import { MsgSteps } from './msg-step';
import { ResearchStore } from './research.store';

/** The chat: the main interface. Messages are text or one of the research components. */
@Component({
  selector: 'app-chat-view',
  imports: [
    Avatar,
    ActivityFeed,
    EscalationCard,
    MsgSite,
    MsgRun,
    MsgSteps,
    MsgFindings,
    MsgResult,
    MsgClaims,
    MsgGaps,
    MsgMarketGaps,
    MsgReport,
    MsgRecs,
    MsgAgent,
    MsgChat,
    QuestionsCard,
  ],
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
    const off = this.store.readOnly();
    if (off) return off;
    if (this.store.escalation()) return 'Answer the questions above, or ask me anything…';
    if (!this.store.concept()) return 'Enter a place, or drop the pin on the map';
    return 'Ask about this site…';
  });

  constructor() {
    // After an answer, bring the next question into view (after the reply's own scroll).
    effect(() => {
      const id = this.store.escalation()?.escalation_id;
      const prev = this.shown;
      this.shown = id;
      if (id && prev && prev !== id) setTimeout(() => this.goToQuestion(id), 400);
    });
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

  private shown?: string;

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

  protected goToQuestion(id: string | undefined) {
    document.getElementById('esc-' + id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  protected value = (e: Event) => (e.target as HTMLTextAreaElement).value;
}
