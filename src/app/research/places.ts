import type { SiteDraft } from './research.model';

// shortcut: a few known places for the demo; use the Google Geocoder once the Maps key is set.
const KNOWN: [RegExp, SiteDraft][] = [
  [
    /new cairo|5th settlement|fifth settlement/i,
    { name: 'New Cairo, 5th Settlement', lat: 30.0074, lng: 31.4913 },
  ],
  [/sahl ?hasheesh/i, { name: 'Sahl Hasheesh', lat: 27.0457, lng: 33.8836 }],
  [/zamalek/i, { name: 'Zamalek, Cairo', lat: 30.0609, lng: 31.2197 }],
  [/sheikh ?zayed/i, { name: 'Sheikh Zayed City', lat: 30.0444, lng: 30.9874 }],
];

/** Degrees, minutes, seconds and a hemisphere letter → decimal degrees. */
const dms = (d: string, m = '0', s = '0', hemi = '') =>
  (Number(d) + Number(m) / 60 + Number(s) / 3600) * (/[SW]/i.test(hemi) ? -1 : 1);

const inRange = (lat: number, lng: number) =>
  Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;

/**
 * Coordinates in the forms people paste, with the text they matched:
 * - Google Maps degrees: 29°59'18.6"N 31°32'23.3"E
 * - a Google Maps link: …/@29.98850,31.53981,17z or ?q=29.9885,31.5398 or !3d29.98!4d31.53
 * - plain decimals: 29.98850, 31.53981
 */
export function parseCoords(text: string): { lat: number; lng: number; match: string } | null {
  const d = String.raw`(\d{1,3})\s*°\s*(?:(\d{1,2})\s*['′’]\s*)?(?:(\d{1,2}(?:\.\d+)?)\s*["″”]\s*)?([NSEW])`;
  const pair = new RegExp(`${d}[\\s,]*${d}`, 'i').exec(text);
  if (pair) {
    const a = dms(pair[1], pair[2], pair[3], pair[4]);
    const b = dms(pair[5], pair[6], pair[7], pair[8]);
    const [lat, lng] = /[NS]/i.test(pair[4]) ? [a, b] : [b, a];
    if (inRange(lat, lng)) return { lat: round(lat), lng: round(lng), match: pair[0] };
  }
  const link =
    /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/.exec(text) ?? /[@=](-?\d+\.\d+),\s*(-?\d+\.\d+)/.exec(text);
  if (link && inRange(Number(link[1]), Number(link[2])))
    return { lat: Number(link[1]), lng: Number(link[2]), match: link[0] };
  const m = /(-?\d{1,2}(?:\.\d+)?)\s*[, ]\s*(-?\d{1,3}(?:\.\d+)?)/.exec(text);
  if (m && inRange(Number(m[1]), Number(m[2])))
    return { lat: Number(m[1]), lng: Number(m[2]), match: m[0] };
  return null;
}

const round = (x: number) => Math.round(x * 1e5) / 1e5;

/** Coordinates (any form above) or a known place name → a site. Null when it can't be placed. */
export function findPlace(text: string): SiteDraft | null {
  const c = parseCoords(text);
  if (c) return { name: '', lat: c.lat, lng: c.lng };
  return KNOWN.find(([re]) => re.test(text))?.[1] ?? null;
}

/**
 * What the person wants, from their message without the coordinates or link, when it says
 * more than a place: "I have a plot here and want the best business" → the goal.
 */
export function goalOf(text: string): string {
  const c = parseCoords(text);
  const rest = (c ? text.replace(c.match, ' ') : text)
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return rest.split(' ').length >= 4 ? rest : '';
}
