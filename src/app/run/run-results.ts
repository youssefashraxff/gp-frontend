import { ChangeDetectionStrategy, Component, input, signal } from '@angular/core';
import { CompetitorGroupView } from './competitor-group';
import { AGENT_LABEL, RecordedRun } from './run.model';

const TABS = [
  { id: 'site_analysis', label: 'Site' },
  { id: 'market_research', label: 'Market' },
  { id: 'competitors', label: 'Competitors' },
  { id: 'segments', label: 'Segments' },
  { id: 'gap_analysis', label: 'Gap' },
  { id: 'supervisor', label: 'Supervisor' },
] as const;
type Tab = (typeof TABS)[number]['id'];

/** Step 4 of the dashboard: one tab per agent; a tab's results show once that agent is done. */
@Component({
  selector: 'app-run-results',
  imports: [CompetitorGroupView],
  templateUrl: './run-results.html',
  styleUrl: './run-results.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RunResults {
  readonly run = input.required<RecordedRun>();
  readonly done = input.required<Set<string>>();
  protected readonly tab = signal<Tab>('site_analysis');
  protected readonly tabs = TABS;
  protected readonly label = AGENT_LABEL;

  /** Tabs follow the WAI-ARIA pattern: arrows move between them, the panel follows. */
  protected onTabKey(event: KeyboardEvent) {
    const i = TABS.findIndex((t) => t.id === this.tab());
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = TABS[(i + step + TABS.length) % TABS.length];
    this.tab.set(next.id);
    document.getElementById('tab-' + next.id)?.focus();
  }
}
