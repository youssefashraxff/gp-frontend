import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { formatValue } from './research.model';
import { ResearchStore } from './research.store';
import { SourceButton } from './source-button';

type Tab = 'sources' | 'documents';

/** E5 + E8: the right panel. Sources (the clicked source and all of them) and Documents. */
@Component({
  selector: 'app-side-panel',
  imports: [SourceButton],
  templateUrl: './side-panel.html',
  styleUrl: './side-panel.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SidePanel {
  protected readonly store = inject(ResearchStore);
  protected readonly tab = signal<Tab>('sources');
  protected readonly format = formatValue;
  protected readonly sel = computed(() => this.store.selectedSource());

  protected readonly docs = computed(() => {
    const c = this.store.concept();
    const fields = this.store.fields();
    const json = (x: unknown) =>
      'data:application/json,' + encodeURIComponent(JSON.stringify(x, null, 2));
    const list: { name: string; meta: string; href: string; file: string }[] = [];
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
    // Clicking a source anywhere opens the Sources tab.
    effect(() => {
      if (this.store.selectedSource()) this.tab.set('sources');
    });
  }

  protected isUrl = (ref: string) => /^https?:\/\//.test(ref);

  /** Arrow keys move between tabs (WAI-ARIA tabs pattern). */
  protected keys(e: KeyboardEvent) {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const next: Tab = this.tab() === 'sources' ? 'documents' : 'sources';
    this.tab.set(next);
    document.getElementById(`tab-${next}`)?.focus();
  }
}
