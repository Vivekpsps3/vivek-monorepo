/** Trip-day selector for Home and Terminal. Dates come from saved trip rows, not a filled span. */

export const NOTE_PAGE = 8;

export interface GalleryTripDay {
  tripId: string;
  title: string;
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
  return value && /^[1-9]\d{0,15}$/.test(value) ? value : null;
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
export function galleryTripDays(body: unknown): GalleryTripDay[] {
  if (!body || typeof body !== 'object') return [];
  const root = body as Record<string, unknown>;
  const out: GalleryTripDay[] = [];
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
        out.push({ tripId, title, day: on, city });
      }
    }
  }
  return out;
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
