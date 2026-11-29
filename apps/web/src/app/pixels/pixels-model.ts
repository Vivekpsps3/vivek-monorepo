import { dayLevel, dayScore, dominantApp, scoreParts, type DayChannels } from '@vivek/ui';
import type { HubCardState } from '@vivek/ui';
import { eachDate } from './pixels-dates';
import type {
  FactKind,
  FactNamespace,
  FinanceJoinStatus,
  PixelAnnotation,
  PixelDayFacts,
  PixelDayView,
  PixelDifference,
  PixelFact,
  PixelFactCoverage,
  PixelSources,
  PixelsProfile,
  PixelsSnapshot,
  SourceCoverage,
  TripSpan,
} from './pixels.types';

export interface PixelApiDay {
  date: string;
  town?: number | null;
  media?: number | null;
  trip?: number | null;
}

export interface PixelApiBody {
  from: string;
  to: string;
  days: PixelApiDay[];
  sources: PixelSources;
  first_activity_on: string | null;
  profile?: { birthday: string | null; show_age: boolean } | null;
}

/** Ready with a boolean becomes 1 or 0. Every other status, and a null kept flag, is no-data. */
export function financeChannel(status: FinanceJoinStatus, kept: boolean | null | undefined): number | null {
  if (status !== 'ready') return null;
  if (typeof kept !== 'boolean') return null;
  return kept ? 1 : 0;
}

export function tripOn(date: string, trips: readonly TripSpan[]): TripSpan | null {
  let match: TripSpan | null = null;
  for (const trip of trips) {
    if (date < trip.start || date > trip.end) continue;
    if (match == null || trip.start > match.start) match = trip;
  }
  return match;
}

export function tripDayLabel(trip: TripSpan, date: string): string {
  const index = eachDate(trip.start, date).length;
  const total = eachDate(trip.start, trip.end).length;
  return `${trip.title}, day ${index} of ${total}`;
}

/** Channel counts and the score only. Facts and annotations are not part of this vector. */
export function dayScoreVector(day: PixelDayView): string {
  return JSON.stringify({
    date: day.date,
    town: day.channels.town,
    media: day.channels.media,
    trip: day.channels.trip,
    fin: day.channels.fin,
    score: day.score,
    level: day.level,
    dominant: day.dominant,
  });
}

export function buildDay(date: string, channels: DayChannels, today: string, trips: readonly TripSpan[]): PixelDayView {
  const trip = tripOn(date, trips);
  const future = date > today;
  const score = dayScore(channels);
  return {
    date,
    channels,
    score,
    level: dayLevel(score),
    dominant: dominantApp(scoreParts(channels)),
    trip,
    future,
    planned: future && trip != null,
    today: date === today,
  };
}

export function composeSnapshot(input: {
  body: PixelApiBody;
  today: string;
  trips: readonly TripSpan[];
  financeStatus: FinanceJoinStatus;
  financeKept: ReadonlyMap<string, boolean | null>;
  fetchedAt: number;
  profile: PixelsProfile | null;
}): PixelsSnapshot {
  const counts = new Map(input.body.days.map(day => [day.date, day]));
  const days = eachDate(input.body.from, input.body.to).map(date => {
    const raw = counts.get(date);
    const channels: DayChannels = {
      town: countOrZero(raw?.town),
      media: countOrZero(raw?.media),
      trip: countOrZero(raw?.trip),
      fin: financeChannel(input.financeStatus, input.financeKept.get(date)),
    };
    return buildDay(date, channels, input.today, input.trips);
  });
  return {
    from: input.body.from,
    to: input.body.to,
    days,
    sources: input.body.sources,
    firstActivityOn: input.body.first_activity_on,
    profile: input.profile,
    financeStatus: input.financeStatus,
    trips: [...input.trips],
    fetchedAt: input.fetchedAt,
  };
}

/** Rebuild days without Finance. A stale Finance payload must not be reapplied after this. */
export function withoutFinance(snapshot: PixelsSnapshot, today: string): PixelsSnapshot {
  return {
    ...snapshot,
    financeStatus: 'locked',
    days: snapshot.days.map(day => buildDay(day.date, { ...day.channels, fin: null }, today, snapshot.trips)),
  };
}

export function yearStats(days: readonly PixelDayView[], financeStatus: FinanceJoinStatus): {
  active: number;
  longestRun: number;
  tripDays: number;
  budgetKept: number | null;
} {
  let active = 0;
  let longestRun = 0;
  let run = 0;
  let tripDays = 0;
  let budgetKept = 0;
  for (const day of days) {
    if (day.future) continue;
    if (day.score > 0) {
      active += 1;
      run += 1;
      longestRun = Math.max(longestRun, run);
    } else {
      run = 0;
    }
    if (day.channels.trip > 0) tripDays += 1;
    if (day.channels.fin === 1) budgetKept += 1;
  }
  return {
    active,
    longestRun,
    tripDays,
    budgetKept: financeStatus === 'ready' ? budgetKept : null,
  };
}

export function sourceNotices(sources: PixelSources): string[] {
  const notices: string[] = [];
  if (sources.town === 'unavailable') notices.push('Town data unavailable. Squares show Media and Travel.');
  if (sources.town === 'absent') notices.push('Town is not set up. Squares show Media and Travel.');
  if (sources.media === 'unavailable') notices.push('Media data unavailable. Squares show the other channels.');
  if (sources.media === 'absent') notices.push('Media is not available. Squares show the other channels.');
  if (sources.travel === 'unavailable') notices.push('Travel data unavailable. Squares show the other channels.');
  if (sources.travel === 'absent') notices.push('Travel is not available. Squares show the other channels.');
  return notices;
}

export function yearScreenState(snapshot: PixelsSnapshot | null, phase: HubCardState, _today: string): HubCardState {
  if (phase === 'loading' || phase === 'expired' || phase === 'unavailable') return phase;
  if (!snapshot) return phase === 'stale' ? 'stale' : 'loading';
  if (sourceNotices(snapshot.sources).length > 0) return phase === 'stale' ? 'stale' : 'ready';
  return phase === 'stale' ? 'stale' : 'ready';
}

function countOrZero(value: number | null | undefined): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const invalid = Symbol('invalid');

/** GET /api/pixels. Null means the body is not a supported shape. */
export function decodePixelApiBody(value: unknown): PixelApiBody | null {
  const body = record(value);
  if (!body) return null;
  const from = requiredDate(body, 'from');
  const to = requiredDate(body, 'to');
  const days = pixelDays(body['days']);
  const sources = pixelSources(body['sources']);
  const first = requiredNullableDate(body, 'first_activity_on');
  const profile = pixelProfile(body);
  if (!from || !to || !days || !sources || first === undefined || profile === invalid) return null;
  const decoded: PixelApiBody = { from, to, days, sources, first_activity_on: first };
  if (profile !== undefined) decoded.profile = profile;
  return decoded;
}

/** Trip titles from GET /travel/api/home. Money and PTO fields are not read. */
export function decodeHomeTrips(value: unknown): TripSpan[] | null {
  const body = record(value);
  if (!body) return null;
  const current = tripList(body, 'in_progress');
  const upcoming = tripList(body, 'upcoming');
  const past = tripList(body, 'past');
  if (!current || !upcoming || !past) return null;
  return [...current, ...upcoming, ...past];
}

function pixelDays(value: unknown): PixelApiDay[] | null {
  if (!Array.isArray(value)) return null;
  const days: PixelApiDay[] = [];
  for (const entry of value) {
    const day = pixelDay(entry);
    if (!day) return null;
    days.push(day);
  }
  return days;
}

function pixelDay(value: unknown): PixelApiDay | null {
  const row = record(value);
  if (!row) return null;
  const date = isoDate(row['date']);
  if (!date) return null;
  const day: PixelApiDay = { date };
  for (const key of ['town', 'media', 'trip'] as const) {
    const count = optionalNullableNumber(row, key);
    if (count === invalid) return null;
    if (count !== undefined) day[key] = count;
  }
  return day;
}

function pixelSources(value: unknown): PixelSources | null {
  const row = record(value);
  if (!row) return null;
  const town = sourceStatus(row['town']);
  const media = sourceStatus(row['media']);
  const travel = sourceStatus(row['travel']);
  if (!town || !media || !travel) return null;
  return { town, media, travel };
}

function sourceStatus(value: unknown): PixelSources['town'] | null {
  if (value === 'ok' || value === 'absent' || value === 'unavailable') return value;
  return null;
}

function pixelProfile(body: Record<string, unknown>): PixelApiBody['profile'] | undefined | typeof invalid {
  if (!Object.hasOwn(body, 'profile')) return undefined;
  if (body['profile'] === null) return null;
  const row = record(body['profile']);
  if (!row) return invalid;
  const birthday = requiredNullableDate(row, 'birthday');
  if (birthday === undefined || typeof row['show_age'] !== 'boolean') return invalid;
  return { birthday, show_age: row['show_age'] };
}

function tripList(body: Record<string, unknown>, key: string): TripSpan[] | null {
  if (!Object.hasOwn(body, key)) return [];
  const value = body[key];
  if (!Array.isArray(value)) return null;
  const trips: TripSpan[] = [];
  for (const entry of value) {
    const trip = tripSpan(entry);
    if (!trip) return null;
    trips.push(trip);
  }
  return trips;
}

function tripSpan(value: unknown): TripSpan | null {
  const row = record(value);
  if (!row) return null;
  const id = requiredId(row, 'id');
  const title = typeof row['title'] === 'string' ? row['title'] : undefined;
  const start = isoDate(row['start_date']);
  const end = isoDate(row['end_date']);
  if (id === undefined || title === undefined || !start || !end) return null;
  return { id, title, start, end };
}

function record(value: unknown): Record<string, unknown> | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function requiredDate(source: Record<string, unknown>, key: string): string | undefined {
  return isoDate(source[key]);
}

function requiredNullableDate(source: Record<string, unknown>, key: string): string | null | undefined {
  if (!Object.hasOwn(source, key)) return undefined;
  const value = source[key];
  if (value === null) return null;
  return isoDate(value);
}

function requiredId(source: Record<string, unknown>, key: string): number | undefined {
  const value = source[key];
  return typeof value === 'number' && Number.isSafeInteger(value) ? value : undefined;
}

function optionalNullableNumber(
  source: Record<string, unknown>,
  key: string,
): number | null | undefined | typeof invalid {
  if (!Object.hasOwn(source, key)) return undefined;
  const value = source[key];
  if (value === null) return null;
  return typeof value === 'number' && Number.isFinite(value) ? value : invalid;
}

function isoDate(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const match = ISO_DATE.exec(value);
  if (!match) return undefined;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utc = new Date(Date.UTC(year, month - 1, day));
  if (utc.getUTCFullYear() !== year || utc.getUTCMonth() !== month - 1 || utc.getUTCDate() !== day) return undefined;
  return value;
}

const FACT_KIND: Record<FactNamespace, FactKind> = {
  habit_checkin: 'checkin',
  episode_progress: 'episode',
  trip: 'trip_span',
};

const FACT_ROUTE = /^\/(?:town\/|media\/|media\/item\/[1-9]\d*#episode-[1-9]\d*|travel\/trips\/\d+)$/;

/** GET /api/pixels/day. Null means the body is not a supported shape. */
export function decodePixelDayFacts(value: unknown): PixelDayFacts | null {
  const body = record(value);
  if (!body) return null;
  const date = isoDate(body['date']);
  const facts = factList(body['facts']);
  const annotations = annotationList(body['annotations']);
  const coverage = factCoverage(body['coverage']);
  const differences = differenceList(body['differences']);
  const counts = factCounts(body['counts']);
  if (!date || !facts || !annotations || !coverage || !differences || !counts) return null;
  return { date, facts, annotations, coverage, differences, counts };
}

function factList(value: unknown): PixelFact[] | null {
  if (!Array.isArray(value)) return null;
  const facts: PixelFact[] = [];
  for (const entry of value) {
    const fact = oneFact(entry);
    if (!fact) return null;
    facts.push(fact);
  }
  return facts;
}

function oneFact(value: unknown): PixelFact | null {
  const row = record(value);
  if (!row) return null;
  const namespace = factNamespace(row['namespace']);
  const kind = row['kind'];
  const id = requiredText(row['id']);
  const occurrenceId = positiveId(row['occurrence_id']);
  const date = isoDate(row['date']);
  const spanStart = optionalIso(row, 'span_start');
  const spanEnd = optionalIso(row, 'span_end');
  const coverage = row['coverage'];
  const provenance = requiredText(row['provenance']);
  const title = optionalTitle(row);
  const route = requiredText(row['route']);
  if (!namespace || !id || occurrenceId == null || !date || !provenance || !route) return null;
  const expectedKind = FACT_KIND[namespace];
  if (kind !== expectedKind) return null;
  if (spanStart === invalid || spanEnd === invalid || title === invalid) return null;
  if ((spanStart == null) !== (spanEnd == null)) return null;
  if (coverage !== 'complete' && coverage !== 'truncated') return null;
  if (!FACT_ROUTE.test(route)) return null;
  return {
    id,
    namespace,
    occurrenceId,
    kind: expectedKind,
    date,
    spanStart,
    spanEnd,
    coverage,
    provenance,
    title,
    route,
  };
}

function annotationList(value: unknown): PixelAnnotation[] | null {
  if (!Array.isArray(value)) return null;
  const annotations: PixelAnnotation[] = [];
  for (const entry of value) {
    const annotation = oneAnnotation(entry);
    if (!annotation) return null;
    annotations.push(annotation);
  }
  return annotations;
}

function oneAnnotation(value: unknown): PixelAnnotation | null {
  const row = record(value);
  if (!row) return null;
  const id = requiredText(row['id']);
  const conceptId = positiveId(row['concept_id']);
  const name = requiredText(row['name']);
  const understoodOn = isoDate(row['understood_on']);
  const provenance = requiredText(row['provenance']);
  if (!id || conceptId == null || !name || !understoodOn || !provenance) return null;
  return { id, conceptId, name, understoodOn, provenance };
}

function factCoverage(value: unknown): PixelFactCoverage | null {
  const row = record(value);
  if (!row) return null;
  const town = oneCoverage(row['town']);
  const media = oneCoverage(row['media']);
  const travel = oneCoverage(row['travel']);
  const concepts = oneCoverage(row['concepts']);
  if (!town || !media || !travel || !concepts) return null;
  return { town, media, travel, concepts };
}

function oneCoverage(value: unknown): SourceCoverage | null {
  const row = record(value);
  if (!row) return null;
  const status = sourceStatus(row['status']);
  const included = whole(row['included']);
  const total = whole(row['total']);
  if (!status || included == null || total == null || typeof row['truncated'] !== 'boolean') return null;
  return { status, included, total, truncated: row['truncated'] };
}

function differenceList(value: unknown): PixelDifference[] | null {
  if (!Array.isArray(value)) return null;
  const items: PixelDifference[] = [];
  for (const entry of value) {
    const row = record(entry);
    if (!row) return null;
    const id = requiredText(row['id']);
    const text = requiredText(row['text']);
    if (!id || !text) return null;
    items.push({ id, text });
  }
  return items;
}

function factCounts(value: unknown): PixelDayFacts['counts'] | null {
  const row = record(value);
  if (!row) return null;
  const counts: PixelDayFacts['counts'] = {};
  for (const key of ['town', 'media', 'trip'] as const) {
    if (!Object.hasOwn(row, key)) continue;
    const count = whole(row[key]);
    if (count == null) return null;
    counts[key] = count;
  }
  return counts;
}

function factNamespace(value: unknown): FactNamespace | null {
  if (value === 'habit_checkin' || value === 'episode_progress' || value === 'trip') return value;
  return null;
}

function requiredText(value: unknown): string | null {
  return typeof value === 'string' && value !== '' ? value : null;
}

function positiveId(value: unknown): number | null {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : null;
}

function whole(value: unknown): number | null {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null;
}

function optionalIso(row: Record<string, unknown>, key: string): string | null | typeof invalid {
  if (!Object.hasOwn(row, key) || row[key] === null) return null;
  return isoDate(row[key]) ?? invalid;
}

function optionalTitle(row: Record<string, unknown>): string | null | typeof invalid {
  if (!Object.hasOwn(row, 'title') || row['title'] === null || row['title'] === '') return null;
  return typeof row['title'] === 'string' ? row['title'] : invalid;
}
