import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MsgReport } from './msg-report';
import { scrubIds } from './reply-text';
import { AgentField, AGENTS, audienceOf, formatValue } from './research.model';
import { ResearchStore } from './research.store';
import { AGENT_ICONS } from './agent-icons';
import { SourceButton } from './source-button';

export { AGENT_ICONS } from './agent-icons';

/** E5 as a chat message: one widget per agent (bento). A number is the claim; its source sits under it. */
@Component({
  selector: 'app-msg-findings',
  imports: [SourceButton, MsgReport],
  templateUrl: './msg-findings.html',
  styleUrl: './msg-findings.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MsgFindings {
  protected readonly store = inject(ResearchStore);
  protected readonly icons = AGENT_ICONS;
  protected readonly format = formatValue;
  /** The rows whose full report is open in place. */
  protected readonly opened = signal(new Set<AgentField>());

  protected toggle(field: AgentField) {
    this.opened.update((s) => {
      const next = new Set(s);
      if (!next.delete(field)) next.add(field);
      return next;
    });
  }

  protected readonly widgets = computed(() =>
    AGENTS.filter((a) => a.field !== 'supervisor_review').map((a) => {
      const out = this.store.output(a.field);
      const facts = out?.facts ?? [];
      // Gaps counts its ranked opportunities, and leads with the best one's total.
      const raw = this.store.fields()?.[a.field] as
        { opportunities?: { total: number }[] } | undefined;
      const opps = a.field === 'gaps' ? raw?.opportunities : undefined;
      // Segments has no fact list: it counts the statements it makes about the audience.
      const said =
        a.field === 'segments'
          ? audienceOf(raw).reduce((n, g) => n + g.statements.length, 0)
          : null;
      return {
        ...a,
        summary: scrubIds(out?.summary ?? ''),
        // The first numeric fact becomes the widget's big number.
        hero: opps ? null : (facts.find((f) => typeof f.value === 'number') ?? null),
        best: opps?.[0]?.total ?? null,
        sources: facts.slice(0, 2),
        count: opps ? opps.length : (said ?? facts.length),
        noun: opps
          ? ['opportunity', 'opportunities']
          : said !== null
            ? ['finding', 'findings']
            : ['fact', 'facts'],
        rerunning: this.store.rerunning().includes(a.field),
      };
    }),
  );
}
