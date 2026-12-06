import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  signal,
  untracked,
} from '@angular/core';
import { bySection, DocView, domainOf, weakness } from './research.model';
import { ResearchStore } from './research.store';

type Tab = 'sources' | 'documents';

/** E5 + E8: the right panel. Sources grouped by research section, and Documents. */
@Component({
  selector: 'app-side-panel',
  templateUrl: './side-panel.html',
  styleUrl: './side-panel.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SidePanel {
  protected readonly store = inject(ResearchStore);
  protected readonly tab = inject(ResearchStore).panelTab;
  protected readonly sel = computed(() => this.store.selectedSource());
  /** "market-research.pdf" → "PDF". */
  protected readonly ext = (file: string) => file.split('.').pop()?.toUpperCase() ?? '';
  protected readonly no = (id: string) => this.store.sourceNo().get(id) ?? '';
  protected readonly groups = computed(() => bySection(this.store.sources(), (s) => s.section));
  protected readonly opened = signal(new Set<string>());
  protected readonly expanded = signal<string | null>(null);
  protected readonly domain = domainOf;
  protected readonly weak = weakness;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  protected readonly docs = computed(() => {
    const c = this.store.concept();
    const fields = this.store.fields();
    const json = (x: unknown) =>
      'data:application/json,' + encodeURIComponent(JSON.stringify(x, null, 2));
    const list: DocView[] = [...this.store.documents()];
    if (c)
      list.push({
        name: 'Site input',
        meta: 'What you submitted',
        href: json(c.input),
        file: 'site-input.json',
      });
    if (c && fields)
      list.push({
        name: 'Research result',
        meta: 'All findings with their sources',
        href: json(fields),
        file: `research-${c.concept_id}.json`,
      });
    return list;
  });

  constructor() {
    // Clicking a source opens its group alone, unfolds the row and brings it into view.
    effect(() => {
      const s = this.store.selectedSource();
      if (!s) return;
      untracked(() => {
        this.tab.set('sources');
        this.opened.set(
          new Set([this.groups().find((g) => g.items.some((i) => i.id === s.id))?.code ?? '']),
        );
        this.expanded.set(s.id);
      });
      afterNextRender(
        () =>
          this.host.nativeElement
            .querySelector(`[data-src="${CSS.escape(s.id)}"]`)
            ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }),
        { injector: this.injector },
      );
    });
  }

  protected toggle(code: string) {
    this.opened.update((s) => {
      const next = new Set(s);
      if (!next.delete(code)) next.add(code);
      return next;
    });
  }

  /** Arrow keys move between tabs (WAI-ARIA tabs pattern). */
  protected keys(e: KeyboardEvent) {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const next: Tab = this.tab() === 'sources' ? 'documents' : 'sources';
    this.tab.set(next);
    document.getElementById(`tab-${next}`)?.focus();
  }
}
