import { ChangeDetectionStrategy, Component, computed, effect, inject } from '@angular/core';
import { environment } from '../environments/environment';
import { ChatView } from './research/chat-view';
import { Island } from './research/island';
import type { Concept } from './shared/schemas/concept.schema';
import { Conversation } from './research/research.model';
import { ResearchStore } from './research/research.store';
import { SidePanel } from './research/side-panel';
import { Avatar } from './ui/avatar';
import { LayoutStore, LEFT, RIGHT } from './ui/layout.store';
import { Resizer } from './ui/resizer';

/** Line icons (24px grid, stroked) used in the shell. */
const I = {
  sidebar: 'M4 5h16v14H4z M9 5v14',
  inspector: 'M4 5h16v14H4z M15 5v14',
  plus: 'M12 5v14 M5 12h14',
  research: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z M20 20l-4-4',
  brand: 'M12 3l2.6 5.5 5.9.8-4.3 4.1 1 5.9L12 16.6 6.8 19.3l1-5.9L3.5 9.3l5.9-.8z',
  visuals: 'M4 6h16v12H4z M4 15l5-5 4 4 2-2 5 5',
  investment: 'M4 19h16 M7 16v-5 M12 16V8 M17 16v-8',
  sources:
    'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1 M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  documents: 'M7 3h7l5 5v13H7z M14 3v5h5',
};

/** E2: the shell. Sidebar, top bar + chat, and the Sources/Documents inspector. */
@Component({
  selector: 'app-root',
  imports: [Avatar, ChatView, Island, SidePanel, Resizer],
  templateUrl: './app.html',
  styleUrl: './app.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'closeMenu()' },
})
export class App {
  protected readonly store = inject(ResearchStore);
  protected readonly layout = inject(LayoutStore);
  protected readonly demo = environment.useMock;
  protected readonly user = environment.user;
  protected readonly initials = environment.user.name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2);
  protected readonly icons = I;
  protected readonly LEFT = LEFT;
  protected readonly RIGHT = RIGHT;

  protected readonly phases = [
    { name: 'Research', icon: I.research, ready: true },
    { name: 'Brand & design', icon: I.brand, ready: false },
    { name: 'Visuals', icon: I.visuals, ready: false },
    { name: 'Investment', icon: I.investment, ready: false },
  ];

  protected readonly title = computed(() => {
    const open = this.store.conversation();
    if (open) return open.title;
    const c = this.store.concept();
    return c ? c.input.site.name || 'Pinned site' : 'New research';
  });
  protected readonly subtitle = computed(() => {
    const open = this.store.conversation();
    if (open) return open.subtitle;
    const c = this.store.concept();
    if (!c) return 'Phase 1 · Research';
    return `${c.input.site.lat.toFixed(4)}, ${c.input.site.lng.toFixed(4)}`;
  });
  protected readonly studyStatus = computed(() => {
    if (this.store.escalation()) return 'Needs your answer';
    if (this.store.running()) return `Researching · ${this.store.doneCount()}/6`;
    if (this.store.phaseStatus() === 'done') return 'Research done';
    return 'Starting';
  });

  constructor() {
    // Opening a source opens the inspector.
    effect(() => {
      if (this.store.selectedSource()) this.layout.rightOpen.set(true);
    });
  }

  /** The backend's studies, except the one that is open (it is listed above them). */
  protected readonly otherRuns = computed(() =>
    this.store.runs().filter((r) => r.concept_id !== this.store.concept()?.concept_id),
  );

  protected runTitle(r: Concept) {
    const s = r.input.site;
    return r.input.preferences || s.name || `${s.lat.toFixed(4)}, ${s.lng.toFixed(4)}`;
  }

  protected runStatus(r: Concept) {
    const day = new Date(r.created_at).toLocaleDateString(undefined, {
      day: 'numeric',
      month: 'short',
    });
    const state = {
      created: 'Starting',
      in_progress: 'Researching',
      awaiting_approval: 'Research done',
      completed: 'Research done',
      failed: 'Stopped',
    }[r.status];
    return `${state} · ${day}`;
  }

  protected openRun(r: Concept) {
    this.store.openRun(r.concept_id);
    this.layout.menuOpen.set(false);
  }

  protected chatStatus(c: Conversation) {
    const n = c.escalations.length;
    return n ? `${n} ${n === 1 ? 'question' : 'questions'} for you` : 'Research done';
  }

  protected openLibrary(tab: 'sources' | 'documents') {
    this.store.panelTab.set(tab);
    this.layout.rightOpen.set(true);
    this.layout.menuOpen.set(false);
  }

  /** Phones: open the drawer and move focus into it (the chat behind is inert). */
  protected openMenu() {
    this.layout.menuOpen.set(true);
    setTimeout(() => document.querySelector<HTMLElement>('#sidebar .new')?.focus());
  }

  /** Escape closes the phone menu and returns focus to the button that opened it. */
  protected closeMenu() {
    if (!this.layout.menuOpen()) return;
    this.layout.menuOpen.set(false);
    document.querySelector<HTMLElement>('.topbar .menu')?.focus();
  }
}
