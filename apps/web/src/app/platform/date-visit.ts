import { isReturnTarget, returnPath } from '@vivek/ui';

/** One visit: a Year day, or a birthday-relative Life week. Not both. */
export type DateSelection =
  | { kind: 'year'; year: string; day: string }
  | { kind: 'life'; span: string; day: string };

export type SelectionRead =
  | { status: 'absent' }
  | { status: 'invalid'; notice: string }
  | { status: 'ready'; selection: DateSelection };

export type VisitAppearance =
  | 'loading'
  | 'recorded'
  | 'unrecorded'
  | 'future'
  | 'unavailable'
  | 'expired'
  | 'undated';

const YEAR = /^(?!0+$)\d{1,4}$/;

/** The span is the Life week start already chosen. It is not moved to Monday or Sunday. */
export function readDateSelection(params: URLSearchParams): SelectionRead {
  const visit = one(params, 'visit');
  const day = one(params, 'day');
  const from = one(params, 'from');
  const year = one(params, 'year');
  const span = one(params, 'span');
  if (visit === undefined || day === undefined || from === undefined || year === undefined || span === undefined) {
    return { status: 'invalid', notice: 'That date link is not one visit.' };
  }
  if (visit === null && from === null && span === null) return { status: 'absent' };
  if (from !== null && from !== 'year' && from !== 'life') {
    return { status: 'invalid', notice: 'That visit is not a year day or a life week.' };
  }
  const life = from === 'life' || (from === null && span !== null);
  if (life) return readLife(span, visit ?? day);
  return readYear(visit ?? day, year);
}

export function selectionOrigin(selection: DateSelection): string {
  const route = originRoute(selection);
  const query = new URLSearchParams(route.query);
  const suffix = query.toString();
  return suffix ? `${route.commands[0]}?${suffix}` : route.commands[0];
}

export function originRoute(selection: DateSelection): { commands: string[]; query: Record<string, string> } {
  if (selection.kind === 'life') return { commands: ['/pixels/life'], query: { span: selection.span } };
  const query: Record<string, string> = { year: selection.year };
  if (Number(selection.day.slice(0, 4)) === Number(selection.year)) query['day'] = selection.day;
  return { commands: ['/pixels'], query };
}

export function townVisitQuery(selection: DateSelection): Record<string, string> {
  if (selection.kind === 'life') return { visit: selection.day, from: 'life', span: selection.span };
  return { visit: selection.day, from: 'year', year: selection.year };
}

/** Pixels day for this Town visit, with a Town return that keeps year or life. */
export function historyDayQuery(selection: DateSelection): Record<string, string> {
  const back = new URLSearchParams(townVisitQuery(selection));
  const next = `/town?${back.toString()}`;
  const query: Record<string, string> = { date: selection.day, from: selection.kind, next };
  if (selection.kind === 'year') {
    query['year'] = selection.year;
    return query;
  }
  query['span'] = selection.span;
  const year = selection.day.slice(0, 4);
  if (YEAR.test(year)) query['year'] = year;
  return query;
}

export function originLabel(selection: DateSelection): string {
  if (selection.kind === 'life') return `Back to week of ${formatVisitDay(selection.span)}`;
  return `Back to ${selection.year}`;
}

export function formatVisitDay(iso: string): string {
  if (!isIsoDate(iso)) return iso;
  const [year, month, day] = iso.split('-').map(Number) as [number, number, number];
  const weekday = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${weekday}, ${months[month - 1]} ${day}, ${year}`;
}

export const LAYOUT_NOTE = 'Current town layout. Rooms, levels, and balances are not reconstructed for this date.';

export function visitAppearance(input: {
  date: string;
  today: string;
  status: 'loading' | 'ready' | 'unavailable' | 'expired';
  records: number;
  sourceUnavailable: boolean;
}): VisitAppearance {
  if (input.status === 'loading') return 'loading';
  if (input.status === 'expired') return 'expired';
  if (input.status === 'unavailable') return 'unavailable';
  if (!isIsoDate(input.today)) return input.records > 0 ? 'recorded' : 'undated';
  if (input.sourceUnavailable && input.records === 0) return 'unavailable';
  if (input.date > input.today) return 'future';
  if (input.records > 0) return 'recorded';
  return 'unrecorded';
}

export function visitSentence(state: VisitAppearance, date: string): string {
  switch (state) {
    case 'loading': return `Loading records for ${date}.`;
    case 'recorded': return `Recorded on ${date}.`;
    case 'unrecorded': return `Nothing recorded on ${date}. That does not describe the day.`;
    case 'future': return `${date} is still ahead.`;
    case 'unavailable': return `Records for ${date} are unavailable.`;
    case 'expired': return `Sign in again to load records for ${date}.`;
    case 'undated': return 'The town date is unavailable, so this day is not marked empty or ahead.';
  }
}

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Civil YYYY-MM-DD, including leap day. Lives with the visit so Town, Pixels, and World do not import each other. */
export function isIsoDate(value: string): boolean {
  const match = ISO.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1) return false;
  const lengths = [0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  return day <= (month === 2 && leap ? 29 : lengths[month]);
}

/** `undefined` means the key was repeated. `null` means it was absent. */
function one(params: URLSearchParams, key: string): string | null | undefined {
  const values = params.getAll(key).map(value => value.trim());
  if (values.length > 1) return undefined;
  if (values.length === 0) return null;
  return values[0] === '' ? null : values[0];
}

function readLife(span: string | null, dated: string | null): SelectionRead {
  if (!span || !isIsoDate(span)) {
    return { status: 'invalid', notice: span ? `${span} is not a life week.` : 'No life week selected.' };
  }
  if (dated !== null && !isIsoDate(dated)) return { status: 'invalid', notice: `${dated} is not a date.` };
  return { status: 'ready', selection: { kind: 'life', span, day: dated && isIsoDate(dated) ? dated : span } };
}

function readYear(dated: string | null, year: string | null): SelectionRead {
  if (!dated || !isIsoDate(dated)) {
    return { status: 'invalid', notice: dated ? `${dated} is not a date.` : 'No day selected.' };
  }
  if (year !== null && !YEAR.test(year)) return { status: 'invalid', notice: `${year} is not a year.` };
  const yearText = year && YEAR.test(year) ? year : dated.slice(0, 4);
  return { status: 'ready', selection: { kind: 'year', year: yearText, day: dated } };
}

const DAY_MS = 86_400_000;
const LEGACY_TOKEN = /^[A-Za-z0-9._:-]{1,40}$/;

/** ISO Monday (UTC). Kept here so the redirect does not import a World page. */
export function isoMondayDate(iso: string): string {
  const utc = Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
  const weekday = new Date(utc).getUTCDay();
  return new Date(utc - ((weekday + 6) % 7) * DAY_MS).toISOString().slice(0, 10);
}

/** One trimmed value, or null when the key is missing, blank, or repeated. */
export function queryValue(params: URLSearchParams, key: string): string | null {
  const values = params.getAll(key).map(value => value.trim());
  if (values.length !== 1 || values[0] === '') return null;
  return values[0];
}

/** One `from=year` or `from=life` keeps that scene on the Pixels day. */
export function worldVisitStays(params: URLSearchParams): boolean {
  const from = queryValue(params, 'from');
  return from === 'year' || from === 'life';
}

/**
 * Every legacy `/town/world` bookmark lands on a canonical owner, never World.
 * A valid day wins over week. An invalid day does not fall through to week or visit.
 * A life scene keeps `from=life` and a valid span. Private fields are dropped.
 */
export function legacyWorldDestination(params: URLSearchParams, previous: string): string {
  if (params.getAll('day').length > 0 || params.getAll('week').length > 0) {
    const { date, token } = legacyDate(params);
    if (date && worldVisitStays(params)) return sceneDayUrl(params, date, previous);
    return pixelsDayUrl(date, token, chosenReturn(params, previous, date));
  }
  const visit = queryValue(params, 'visit');
  if (visit && isIsoDate(visit)) {
    if (worldVisitStays(params)) return sceneDayUrl(params, visit, previous);
    return pixelsDayUrl(visit, null, chosenReturn(params, previous, visit));
  }
  if (visit && LEGACY_TOKEN.test(visit)) return pixelsDayUrl(null, visit, chosenReturn(params, previous, null));
  return '/town';
}

export function legacyReturnLabel(path: string): string {
  switch (path.split(/[?#]/)[0]) {
    case '/town/home/living': return 'Back to Living';
    case '/town/home/study': return 'Back to Study';
    case '/town/home/bedroom': return 'Back to Bedroom';
    case '/town/home/courtyard': return 'Back to Courtyard';
    case '/travel/terminal': return 'Back to Terminal';
    case '/pixels/life': return 'Back to this life week';
    case '/pixels': return 'Back to Pixels';
    case '/town': return 'Back to Town';
    default: return 'Back';
  }
}

function legacyDate(params: URLSearchParams): { date: string | null; token: string | null } {
  if (params.getAll('day').length > 0) {
    const day = queryValue(params, 'day');
    if (day && isIsoDate(day)) return { date: day, token: null };
    if (day && LEGACY_TOKEN.test(day)) return { date: null, token: day };
    return { date: null, token: null };
  }
  const week = queryValue(params, 'week');
  if (week && isIsoDate(week)) return { date: isoMondayDate(week), token: null };
  if (week && LEGACY_TOKEN.test(week)) return { date: null, token: week };
  return { date: null, token: null };
}

function canonicalReturn(value: string): string | null {
  const path = returnPath(value.split('#')[0] ?? '');
  return path && isReturnTarget(path) ? path : null;
}

function chosenReturn(params: URLSearchParams, previous: string, date: string | null): string | null {
  const fromPrevious = canonicalReturn(previous);
  if (fromPrevious) return fromPrevious;
  if (params.getAll('next').length === 1) {
    const raw = params.get('next')?.trim() ?? '';
    const fromNext = raw ? canonicalReturn(raw) : null;
    if (fromNext) return fromNext;
  }
  return townFallback(date);
}

function townFallback(date: string | null): string | null {
  if (date && isIsoDate(date)) {
    const params = new URLSearchParams();
    params.set('visit', date);
    params.set('from', 'year');
    const year = date.slice(0, 4);
    if (YEAR.test(year)) params.set('year', year);
    const path = returnPath(`/town?${params.toString()}`);
    if (path && isReturnTarget(path) && new URL(path, 'http://localhost').searchParams.get('visit') === date) return path;
  }
  return isReturnTarget('/town') ? '/town' : null;
}

function sceneDayUrl(params: URLSearchParams, date: string, previous: string): string {
  const query = new URLSearchParams();
  query.set('date', date);
  const from = queryValue(params, 'from');
  const span = queryValue(params, 'span');
  const yearParam = queryValue(params, 'year');
  if (from === 'life') {
    query.set('from', 'life');
    if (span && isIsoDate(span)) query.set('span', span);
  } else {
    query.set('from', 'year');
  }
  const year = yearParam && YEAR.test(yearParam) ? yearParam : date.slice(0, 4);
  if (YEAR.test(year)) query.set('year', year);
  const next = sceneReturn(params, previous, date);
  if (next) query.set('next', next);
  return canonicalDay(`/pixels/day?${query.toString()}`);
}

function sceneReturn(params: URLSearchParams, previous: string, date: string): string | null {
  const fromPrevious = canonicalReturn(previous);
  if (fromPrevious) return fromPrevious;
  if (params.getAll('next').length === 1) {
    const raw = params.get('next')?.trim() ?? '';
    const fromNext = raw ? canonicalReturn(raw) : null;
    if (fromNext) return fromNext;
  }
  if (queryValue(params, 'from') === 'life') {
    const span = queryValue(params, 'span');
    if (span && isIsoDate(span)) {
      const life = new URLSearchParams();
      life.set('visit', date);
      life.set('from', 'life');
      life.set('span', span);
      const path = returnPath(`/town?${life.toString()}`);
      if (path && isReturnTarget(path) && new URL(path, 'http://localhost').searchParams.get('visit') === date) return path;
    }
  }
  return townFallback(date);
}

function canonicalDay(built: string): string {
  const canonical = returnPath(built);
  if (!canonical || canonical.split('?')[0] === '/town/world') return '/pixels/day';
  return canonical;
}

function pixelsDayUrl(date: string | null, token: string | null, next: string | null): string {
  const params = new URLSearchParams();
  if (date && isIsoDate(date)) {
    params.set('date', date);
    params.set('from', 'year');
    const year = date.slice(0, 4);
    if (YEAR.test(year)) params.set('year', year);
  } else if (token && LEGACY_TOKEN.test(token)) {
    params.set('date', token);
  }
  if (next) params.set('next', next);
  return canonicalDay(params.toString() ? `/pixels/day?${params.toString()}` : '/pixels/day');
}
