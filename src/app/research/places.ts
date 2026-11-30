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

/** "30.0074, 31.4913" or a known place name → a site. Null when it can't be placed. */
export function findPlace(text: string): SiteDraft | null {
  const m = text.match(/(-?\d{1,2}(?:\.\d+)?)\s*[, ]\s*(-?\d{1,3}(?:\.\d+)?)/);
  if (m) {
    const lat = Number(m[1]);
    const lng = Number(m[2]);
    if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) return { name: '', lat, lng };
  }
  return KNOWN.find(([re]) => re.test(text))?.[1] ?? null;
}
