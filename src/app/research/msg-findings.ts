import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { AGENTS, formatValue } from './research.model';
import { ResearchStore } from './research.store';
import { SourceButton } from './source-button';

/** Line icons per agent (one style, 24px grid, stroked). */
export const AGENT_ICONS: Record<string, string> = {
  site_analysis: 'M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z M12 7v5 M9.5 9.5h5',
  market: 'M4 19h16 M6 15l4-5 3 3 5-7',
  gaps: 'M4 4h6v6H4z M14 14h6v6h-6z M14 4h6v6h-6z M4 14h6v6',
  segments:
    'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M3 20a6 6 0 0 1 12 0 M17 11a3 3 0 1 0 0-6 M21 20a6 6 0 0 0-4-5.6',
  competitors: 'M4 10l2-6h12l2 6 M4 10h16v10H4z M10 20v-5h4v5',
};

/** E5 as a chat message: one widget per agent (bento). A number is the claim; its source sits under it. */
@Component({
  selector: 'app-msg-findings',
  imports: [SourceButton],
  templateUrl: './msg-findings.html',
  styleUrl: './msg-findings.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MsgFindings {
  protected readonly store = inject(ResearchStore);
  protected readonly icons = AGENT_ICONS;
  protected readonly format = formatValue;

  protected readonly widgets = computed(() =>
    AGENTS.filter((a) => a.field !== 'supervisor_review').map((a) => {
      const out = this.store.output(a.field);
      const facts = out?.facts ?? [];
      // Gaps counts its ranked opportunities, and leads with the best one's total.
      const raw = this.store.fields()?.[a.field] as
        { opportunities?: { total: number }[] } | undefined;
      const opps = a.field === 'gaps' ? raw?.opportunities : undefined;
      return {
        ...a,
        summary: out?.summary ?? '',
        // The first numeric fact becomes the widget's big number.
        hero: opps ? null : (facts.find((f) => typeof f.value === 'number') ?? null),
        best: opps?.[0]?.total ?? null,
        sources: facts.slice(0, 2),
        count: opps ? opps.length : facts.length,
        noun: opps ? ['opportunity', 'opportunities'] : ['fact', 'facts'],
        rerunning: this.store.rerunning().includes(a.field),
      };
    }),
  );
}
