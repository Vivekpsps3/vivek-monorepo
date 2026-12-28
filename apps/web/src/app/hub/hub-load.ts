import { decodeMediaCalendar, decodeMediaSummary, type MediaHubSummary } from './hub-decode';
import { calendarUrls } from './up-next/up-next';
import type { HubCardState } from '@vivek/ui';

export type { HubCardState };

export const HUB_SUMMARY_DEADLINE_MS = 8_000;
export const TRAVEL_SUMMARY_URL = '/travel/api/summary';
export function travelSummaryUrl(start?: string, end?: string): string {
  return `${TRAVEL_SUMMARY_URL}?tz=${encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone)}${start && end ? `&start=${start}&end=${end}` : ''}`;
}

export const MEDIA_SUMMARY_URL = '/media/api/summary';
export const TOWN_SUMMARY_URL = '/api/town/summary';

/** Town "today" depends on the viewer's zone, like every other town read. */
export function townSummaryUrl(): string {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return `${TOWN_SUMMARY_URL}?tz=${encodeURIComponent(tz)}`;
}

export const TOWN_HABITS_URL = '/api/town/habits';

/** Active habits for Hub check-in. Archived rows stay on the Town history. */
export function townHabitsUrl(): string {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return `${TOWN_HABITS_URL}?tz=${encodeURIComponent(tz)}&include_archived=0`;
}

export type HubFetch<T> =
  | { status: 'ok'; body: T }
  | { status: 'unavailable' | 'expired' | 'cancelled' };

export async function fetchHubSummary<T>(
  url: string,
  signal: AbortSignal,
  deadlineMs?: number,
): Promise<HubFetch<T>>;
export async function fetchHubSummary<T>(
  url: string,
  signal: AbortSignal,
  decode: (value: unknown) => T | null,
  deadlineMs?: number,
): Promise<HubFetch<T>>;
export async function fetchHubSummary<T>(
  url: string,
  signal: AbortSignal,
  decodeOrDeadline?: number | ((value: unknown) => T | null),
  deadlineMs = HUB_SUMMARY_DEADLINE_MS,
): Promise<HubFetch<T>> {
  const decode = typeof decodeOrDeadline === 'function' ? decodeOrDeadline : undefined;
  const deadline = typeof decodeOrDeadline === 'number' ? decodeOrDeadline : deadlineMs;
  if (signal.aborted) return { status: 'cancelled' };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), deadline);
  const onAbort = () => ctrl.abort();
  signal.addEventListener('abort', onAbort, { once: true });
  try {
    const response = await fetch(url, {
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { accept: 'application/json' },
      signal: ctrl.signal,
    });
    if (signal.aborted) return { status: 'cancelled' };
    if (ctrl.signal.aborted) return { status: 'unavailable' };
    if (response.status === 401) return { status: 'expired' };
    if (!response.ok) return { status: 'unavailable' };
    const payload: unknown = await response.json();
    if (signal.aborted) return { status: 'cancelled' };
    if (ctrl.signal.aborted) return { status: 'unavailable' };
    // Search still calls this helper without a decoder. That dialog is outside this tranche.
    if (!decode) return { status: 'ok', body: payload as T };
    const body = decode(payload);
    if (signal.aborted) return { status: 'cancelled' };
    if (body == null) return { status: 'unavailable' };
    return { status: 'ok', body };
  } catch {
    if (signal.aborted) return { status: 'cancelled' };
    return { status: 'unavailable' };
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', onAbort);
  }
}

/** Keep a previous snapshot when a refresh fails. A cancelled load must not publish. */
export function settleHubCard<T>(
  previous: T | null,
  result: HubFetch<T>,
  isEmpty: (body: T) => boolean,
): { state: Exclude<HubCardState, 'loading' | 'locked'>; data: T | null } | null {
  if (result.status === 'cancelled') return null;
  if (result.status === 'ok') {
    return { state: isEmpty(result.body) ? 'empty' : 'ready', data: result.body };
  }
  if (result.status === 'expired') return { state: 'expired', data: null };
  if (previous != null && !isEmpty(previous)) return { state: 'stale', data: previous };
  return { state: 'unavailable', data: null };
}

/** The Media card and Up next settle together from one summary and each needed saved month. */
export async function fetchHubMedia(
  today: string, signal: AbortSignal, deadlineMs = HUB_SUMMARY_DEADLINE_MS,
  end?: string, previous?: MediaHubSummary,
): Promise<HubFetch<MediaHubSummary>> {
  const started = Date.now();
  const remaining = () => Math.max(0, deadlineMs - (Date.now() - started));
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const urls = end
    ? [...new Set([today.slice(0, 7), end.slice(0, 7)])].map(month => `/media/api/calendar?month=${month}&tz=${encodeURIComponent(tz)}`)
    : calendarUrls(today, tz);
  const [summary, ...calendars] = await Promise.all([
    previous ? Promise.resolve({ status: 'ok' as const, body: previous })
      : fetchHubSummary(MEDIA_SUMMARY_URL, signal, decodeMediaSummary, remaining()),
    ...urls.map(async url => {
      const month = new URL(url, 'http://local').searchParams.get('month')!;
      const saved = previous?.calendars.find(calendar => calendar.month === month);
      if (saved) return { status: 'ok' as const, body: saved };
      const result = await fetchHubSummary(url, signal, decodeMediaCalendar, remaining());
      return result.status === 'ok' ? { ...result, body: { ...result.body, month } } : result;
    }),
  ]);
  if (signal.aborted) return { status: 'cancelled' };
  const all = [summary, ...calendars];
  if (all.some(result => result.status === 'expired')) return { status: 'expired' };
  if (Date.now() - started >= deadlineMs) return { status: 'unavailable' };
  if (summary.status !== 'ok' || calendars.some(result => result.status !== 'ok')) return { status: 'unavailable' };
  return { status: 'ok', body: { ...summary.body, calendars: calendars.flatMap(result => result.status === 'ok' ? [result.body] : []) } };
}
