/** Trip-day selector for Home and Terminal. Dates come from saved trip rows, not a filled span. */

import { formatDateRange } from '@vivek/browser';

export const NOTE_PAGE = 8;

export const DAYS_PER_PAGE = 6;

export interface GalleryTrip {
  id: string;
  title: string;
  label: string;
  days: GalleryTripDay[];
}

export interface GalleryTripDay {
  day: string;
  city: string;
}

const GROUPS = ['in_progress', 'upcoming', 'past'] as const;

/** Real civil day. The note projection uses the same calendar check. */
export function galleryDay(value: string | null | undefined): string | null {
  if (!value || !/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, date] = value.split('-').map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, date));
  if (parsed.getUTCFullYear() !== year || parsed.getUTCMonth() !== month - 1 || parsed.getUTCDate() !== date) {
    return null;
  }
  return value;
}

export function galleryTripId(value: string | null | undefined): string | null {
  return value && /^[1-9]\d{0,15}$/.test(value) && Number.isSafeInteger(Number(value)) ? value : null;
}

/** Home rooms and the Terminal souvenir gallery. A ferry is not a gallery. */
export function galleryPlaceFor(url: string): 'home' | 'terminal' | null {
  const clean = url.split(/[?#]/)[0].replace(/\/$/, '') || '/';
  if (/^\/town\/home\/(living|study|bedroom|courtyard)$/.test(clean)) return 'home';
  if (clean !== '/travel/terminal') return null;
  const query = url.split('?')[1]?.split('#')[0] ?? '';
  return new URLSearchParams(query).get('room') === 'gallery' ? 'terminal' : null;
}

/** Saved trip days only. A start/end span is not turned into days. */
export function galleryTrips(body: unknown): GalleryTrip[] {
  if (!body || typeof body !== 'object') return [];
  const root = body as Record<string, unknown>;
  const saved = new Map<string, GalleryTrip>();
  const seen = new Set<string>();
  for (const group of GROUPS) {
    const trips = root[group];
    if (!Array.isArray(trips)) continue;
    for (const trip of trips) {
      if (!trip || typeof trip !== 'object') continue;
      const row = trip as Record<string, unknown>;
      const tripId = tripToken(row['id']);
      const title = plainLabel(row['title'], 120);
      const days = row['days'];
      if (!tripId || !title || !Array.isArray(days)) continue;
      for (const day of days) {
        if (!day || typeof day !== 'object') continue;
        const item = day as Record<string, unknown>;
        const on = galleryDay(typeof item['on_date'] === 'string' ? item['on_date'] : null);
        if (!on) continue;
        const key = `${tripId}:${on}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const city = typeof item['city'] === 'string' ? plainLabel(item['city'], 80) ?? '' : '';
        const entry: GalleryTrip = saved.get(tripId) ?? { id: tripId, title, label: '', days: [] };
        entry.days.push({ day: on, city });
        saved.set(tripId, entry);
      }
    }
  }
  const trips = Array.from(saved.values());
  const titles = new Set<string>();
  for (const trip of trips) {
    trip.days.sort((a, b) => a.day.localeCompare(b.day));
    // The selected date and day buttons use the trip title without its range.
    while (titles.has(trip.title)) trip.title += ` (#${trip.id})`;
    titles.add(trip.title);
    trip.label = `${trip.title} · ${dateSpan(trip.days)}`;
  }
  return trips;
}

function dateSpan(days: GalleryTripDay[]): string {
  return formatDateRange(days[0].day, days[days.length - 1].day);
}

export function dayPages(days: GalleryTripDay[]) {
  const pages = [];
  for (let i = 0; i < days.length; i += DAYS_PER_PAGE) {
    const slice = days.slice(i, i + DAYS_PER_PAGE);
    pages.push({ label: dateSpan(slice), days: slice });
  }
  return pages;
}

function tripToken(value: unknown): string | null {
  if (typeof value === 'number' && Number.isSafeInteger(value)) return galleryTripId(String(value));
  return typeof value === 'string' ? galleryTripId(value) : null;
}

function plainLabel(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (!text || text.length > max || /[<>]/.test(text)) return null;
  for (let index = 0; index < text.length; index += 1) {
    if (text.charCodeAt(index) <= 31) return null;
  }
  return text;
}
