import { ChangeDetectionStrategy, Component, computed, effect, inject } from '@angular/core';
import { formatValue, SourcedFact } from './research.model';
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
  protected readonly tab = inject(ResearchStore).panelTab;
  protected readonly format = formatValue;
  protected readonly sel = computed(() => this.store.selectedSource());

  /** Sources grouped by the agent that found them, keeping their order (and so their numbers). */
  protected readonly groups = computed(() => {
    const out: { from: string; items: SourcedFact[] }[] = [];
    for (const s of this.store.sources()) {
      const last = out.at(-1);
      if (last?.from === s.from) last.items.push(s);
      else out.push({ from: s.from, items: [s] });
    }
    return out;
  });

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
