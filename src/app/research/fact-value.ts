import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import type { Fact } from './research.model';

// shortcut: Fact.value is open JSON from the agents; read it as plain JSON here.
type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/** "distance_m" → "Distance", "max_slope_percent" → "Max slope" */
export const keyLabel = (k: string) => {
  const s = k.replace(/_(m|km|percent|degrees)$/, '').replaceAll('_', ' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
};

/** A number with the unit its key names: 124 m, 3.9 km, 7.8 %. */
export function cellText(key: string, v: unknown): string {
  if (v === null || v === undefined || v === '') return '—';
  if (typeof v === 'number') {
    if (key.endsWith('_m')) return v >= 1000 ? `${(v / 1000).toFixed(1)} km` : `${Math.round(v)} m`;
    if (key.endsWith('_percent')) return `${v} %`;
    if (key.endsWith('_degrees')) return `${v}°`;
    return v.toLocaleString('en');
  }
  if (typeof v === 'object') return plainText(v);
  return String(v);
}

/**
 * How a fact's value is drawn. Agents save rich values (road lists, counts by class); the label is
 * already a readable sentence, so the value is only the detail behind it.
 *  - text: a short value, shown inline (hidden when the label already says it)
 *  - bars: counts by name, drawn as a bar chart
 *  - table: a list of records (name, kind, distance)
 *  - chips: a list of plain values
 *  - pairs: any other record, as key / value lines
 */
export type ValueView =
  | { kind: 'none' }
  | { kind: 'text'; text: string }
  | { kind: 'bars'; rows: { name: string; n: number; pct: number }[] }
  | { kind: 'table'; cols: string[]; heads: string[]; rows: Json[] }
  | { kind: 'chips'; items: string[] }
  | { kind: 'pairs'; rows: { key: string; value: string }[] };

export function valueView(fact: Pick<Fact, 'label' | 'value' | 'unit'>): ValueView {
  const v = fact.value as unknown;
  if (v === null || v === undefined || v === '') return { kind: 'none' };
  if (typeof v !== 'object') {
    const text = `${typeof v === 'number' ? v.toLocaleString('en') : String(v)}${
      fact.unit ? ' ' + fact.unit : ''
    }`;
    // Market facts repeat the label as their value: say it once.
    const same = norm(text) === norm(fact.label) || norm(fact.label).includes(norm(text));
    return same ? { kind: 'none' } : { kind: 'text', text };
  }
  if (Array.isArray(v)) {
    if (!v.length) return { kind: 'none' };
    if (v.every((x) => x && typeof x === 'object' && !Array.isArray(x))) {
      const keys = [...new Set(v.flatMap((x: Json) => Object.keys(x)))];
      const cols = [
        ...keys.filter((k) => k === 'name'),
        ...keys.filter((k) => k !== 'name' && !k.endsWith('_m')),
        ...keys.filter((k) => k.endsWith('_m')),
      ];
      // A column with one value for every row (e.g. kind: "compound") says nothing.
      const useful = cols.filter((k) => new Set(v.map((x: Json) => x[k])).size > 1 || k === 'name');
      return { kind: 'table', cols: useful, heads: useful.map(keyLabel), rows: v };
    }
    return { kind: 'chips', items: [...new Set(v.map((x) => plainText(x)))] };
  }
  const entries = Object.entries(v as Json);
  if (!entries.length) return { kind: 'none' };
  const numeric = entries.every(
    ([k, n]) => typeof n === 'number' && !/_(m|percent|degrees)$/.test(k),
  );
  if (numeric && entries.length >= 2) {
    const sorted = entries.sort((a, b) => b[1] - a[1]);
    const max = sorted[0][1] || 1;
    return {
      kind: 'bars',
      rows: sorted.map(([name, n]) => ({ name: keyLabel(name), n, pct: (n / max) * 100 })),
    };
  }
  return {
    kind: 'pairs',
    rows: entries.map(([k, x]) => ({ key: keyLabel(k), value: cellText(k, x) })),
  };
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9؀-ۿ%.]+/g, ' ')
    .trim();

/** Any value as one short line of plain text: never raw JSON. */
export function plainText(v: unknown, max = 3): string {
  if (v === null || v === undefined) return '';
  if (typeof v !== 'object') return String(v);
  if (Array.isArray(v)) {
    const parts = v.slice(0, max).map((x) => {
      if (x && typeof x === 'object' && !Array.isArray(x)) {
        const o = x as Json;
        const dist = Object.keys(o).find((k) => k.endsWith('_m'));
        return (
          [o['name'] ?? o['label'] ?? o['title'], dist ? cellText(dist, o[dist]) : null]
            .filter((p) => p !== null && p !== undefined)
            .join(', ') || plainText(o, 2)
        );
      }
      return plainText(x);
    });
    return parts.join('; ') + (v.length > max ? ` and ${v.length - max} more` : '');
  }
  return Object.entries(v as Json)
    .slice(0, max + 1)
    .map(([k, x]) => `${keyLabel(k)}: ${cellText(k, x)}`)
    .join(', ');
}

/**
 * A label without the list it spells out: "Main roads within 5 km, closest first: El Teseen…;
 * …" → "Main roads within 5 km, closest first", when the value holds that list as a table or chart.
 */
export function shortLabel(fact: Pick<Fact, 'label' | 'value'>): string {
  const rich = typeof fact.value === 'object' && fact.value !== null;
  const cut = fact.label.indexOf(': ');
  if (!rich || cut < 0) return fact.label;
  const rest = fact.label.slice(cut + 2);
  return /[;,]/.test(rest) || rest.length > 60 ? fact.label.slice(0, cut) : fact.label;
}

const PREVIEW = 5;

/**
 * A fact's value, drawn for reading: inline text, a bar chart, a table or chips, with
 * "Show all" for long lists. Never prints raw JSON.
 */
@Component({
  selector: 'app-fact-value',
  template: `
    @if (text(); as t) {
      <span class="text" dir="auto">{{ t }}</span>
    }
    @if (bars(); as rows) {
      <ul class="bars" role="list">
        @for (r of rows; track r.name) {
          <li>
            <span class="name">{{ r.name }}</span>
            <span class="track" aria-hidden="true"
              ><span class="bar" [style.width.%]="r.pct"></span
            ></span>
            <span class="n mono">{{ r.n.toLocaleString('en') }}</span>
          </li>
        }
      </ul>
    }
    @if (table(); as tb) {
      <table>
        <thead>
          <tr>
            @for (h of tb.heads; track h) {
              <th scope="col">{{ h }}</th>
            }
          </tr>
        </thead>
        <tbody>
          @for (r of tb.rows; track $index) {
            <tr>
              @for (c of tb.cols; track c) {
                <td [class.num]="c.endsWith('_m')" dir="auto">{{ cell(c, r[c]) }}</td>
              }
            </tr>
          }
        </tbody>
      </table>
    }
    @if (chips(); as items) {
      <ul class="chips" role="list">
        @for (c of items; track c) {
          <li dir="auto">{{ c }}</li>
        }
      </ul>
    }
    @if (pairs(); as rows) {
      <dl class="pairs">
        @for (r of rows; track r.key) {
          <div>
            <dt>{{ r.key }}</dt>
            <dd class="mono">{{ r.value }}</dd>
          </div>
        }
      </dl>
    }
    @if (total() > preview) {
      <button type="button" class="more" (click)="all.set(!all())">
        {{ all() ? 'Show fewer' : 'Show all ' + total() }}
      </button>
    }
  `,
  styleUrl: './fact-value.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FactValue {
  readonly fact = input.required<Pick<Fact, 'label' | 'value' | 'unit'>>();
  protected readonly preview = PREVIEW;
  protected readonly all = signal(false);
  protected readonly view = computed(() => valueView(this.fact()));
  protected readonly total = computed(() => {
    const v = this.view();
    if (v.kind === 'bars' || v.kind === 'table') return v.rows.length;
    if (v.kind === 'chips') return v.items.length;
    return 0;
  });
  protected readonly cell = cellText;

  private cut<T>(rows: T[]): T[] {
    return this.all() ? rows : rows.slice(0, PREVIEW);
  }
  protected readonly text = computed(() => {
    const v = this.view();
    return v.kind === 'text' ? v.text : null;
  });
  protected readonly bars = computed(() => {
    const v = this.view();
    return v.kind === 'bars' ? this.cut(v.rows) : null;
  });
  protected readonly table = computed(() => {
    const v = this.view();
    return v.kind === 'table' ? { ...v, rows: this.cut(v.rows) } : null;
  });
  protected readonly chips = computed(() => {
    const v = this.view();
    return v.kind === 'chips' ? this.cut(v.items) : null;
  });
  protected readonly pairs = computed(() => {
    const v = this.view();
    return v.kind === 'pairs' ? v.rows : null;
  });
}
