import { describe, expect, it } from 'vitest';
import { formatValue } from './research.model';
import { plainText, shortLabel, valueView } from './fact-value';
import { readable } from './escalation-card';

const fact = (label: string, value: unknown) =>
  ({ label, value, unit: null }) as unknown as Parameters<typeof formatValue>[0];

describe('fact values', () => {
  it('draws counts by name as bars, biggest first', () => {
    const v = valueView(
      fact('Road segments by class', { footway: 440, primary: 5, residential: 125 }),
    );
    expect(v.kind).toBe('bars');
    if (v.kind === 'bars')
      expect(v.rows.map((r) => [r.name, r.pct])).toEqual([
        ['Footway', 100],
        ['Residential', (125 / 440) * 100],
        ['Primary', (5 / 440) * 100],
      ]);
  });

  it('draws a list of places as a table and drops columns with one value', () => {
    const v = valueView(
      fact('Landmarks', [
        { kind: 'compound', name: 'A', distance_m: 17 },
        { kind: 'compound', name: 'B', distance_m: 1200 },
      ]),
    );
    expect(v.kind === 'table' && v.cols).toEqual(['name', 'distance_m']);
  });

  it('says a value once when the label already holds it', () => {
    expect(
      valueView(fact('Inflation was 14.3% in November.', 'Inflation was 14.3% in November.')).kind,
    ).toBe('none');
    expect(valueView(fact('Height difference', { relief_m: 25.5 })).kind).toBe('pairs');
  });

  it('never prints raw JSON as text', () => {
    const roads = [
      { name: 'El Teseen Street', highway: 'primary', distance_m: 124 },
      { name: 'X', distance_m: 2100 },
      { name: 'Y', distance_m: 1 },
      { name: 'Z', distance_m: 2 },
    ];
    expect(plainText(roads)).toBe('El Teseen Street, 124 m; X, 2.1 km; Y, 1 m and 1 more');
    expect(formatValue(fact('Sun', { midday_height_degrees: 83 }))).toBe('Midday height: 83°');
    expect(formatValue(fact('x', { a: 1 }))).not.toContain('{');
  });

  it('cuts the spelled-out list from a label when the value holds it', () => {
    expect(
      shortLabel(fact('Main roads within 5 km, closest first: A (1 m); B (2 m)', [{ name: 'A' }])),
    ).toBe('Main roads within 5 km, closest first');
    expect(shortLabel(fact('Ground height: 361 to 387 m', 'x'))).toBe(
      'Ground height: 361 to 387 m',
    );
  });

  it('reads a question without its checklist code or coordinates', () => {
    expect(readable('D7: What do people right around the site (29.9885, 31.5398) lack?')).toBe(
      'What do people right around the site lack?',
    );
    expect(readable('F2: What is vacancy in the area around 29.9885, 31.5398?')).toBe(
      'What is vacancy in the area around the site?',
    );
  });
});
