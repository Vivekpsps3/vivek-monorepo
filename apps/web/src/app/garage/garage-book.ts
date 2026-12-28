import { gaugesMatch, millimetresFromValue, parseGaugeInput, type GarageDistanceUnit, type GarageGauge } from './garage-distance';
import {
  isGarageMutationId,
  isGarageReadingId,
  isGarageSegmentId,
  isGarageVehicleId,
} from './garage-ids';
import type { GarageTask } from './garage-schedule';
import type { GarageVisit } from './garage-visits';

export type { GarageDistanceUnit, GarageGauge };
export const GARAGE_BOOK_FORMAT = 1;
export const GARAGE_BOOK_MAX_BYTES = 384 * 1024;
export const GARAGE_NAME_MAX = 60;

export interface GarageVehicle {
  name: string;
  distanceUnit: GarageDistanceUnit;
  zone: string;
  currency: string;
  year?: number;
  make?: string;
  model?: string;
  trim?: string;
  powertrain?: string;
  acquiredOn?: string;
  archivedOn?: string;
  plate?: string;
  vin?: string;
  note?: string;
}

export type GarageReadingSource = 'manual';

export interface GarageReading {
  id: string;
  measuredOn: string;
  sequence: number;
  segmentId: string;
  value: string;
  unit: GarageDistanceUnit;
  millimetres: number;
  source: GarageReadingSource;
  visitId?: string;
}

export interface GarageMeterSegment {
  id: string;
  startOn: string;
  startSequence: number;
  opening: GarageGauge;
  previousSegmentId?: string;
  previousClosing?: GarageGauge;
}

export interface GarageBookV1 {
  format: typeof GARAGE_BOOK_FORMAT;
  id: string;
  mutationId: string;
  createdAt: string;
  updatedAt: string;
  vehicle: GarageVehicle;
  readings: GarageReading[];
  meterSegments: GarageMeterSegment[];
  tasks: GarageTask[];
  visits: GarageVisit[];
}

export interface GarageVehicleDraft {
  name: string;
  distanceUnit: string;
  zone: string;
  currency: string;
  year: string;
  make: string;
  model: string;
  trim: string;
  powertrain: string;
  acquiredOn: string;
  plate: string;
  vin: string;
  note: string;
}

const BOOK_KEYS = [
  'format', 'id', 'mutationId', 'createdAt', 'updatedAt', 'vehicle',
  'readings', 'meterSegments', 'tasks', 'visits',
] as const;

const VEHICLE_REQUIRED = ['name', 'distanceUnit', 'zone', 'currency'] as const;
const VEHICLE_OPTIONAL = [
  'year', 'make', 'model', 'trim', 'powertrain', 'acquiredOn', 'archivedOn', 'plate', 'vin', 'note',
] as const;

const INSTANT_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;
const CURRENCY_RE = /^[A-Z]{3}$/;
const CIVIL_DAY_RE = /^(?!0000)\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])$/;

export function emptyVehicleDraft(defaults?: { zone?: string; currency?: string }): GarageVehicleDraft {
  return {
    name: '',
    distanceUnit: 'mi',
    zone: defaults?.zone ?? '',
    currency: defaults?.currency ?? '',
    year: '',
    make: '',
    model: '',
    trim: '',
    powertrain: '',
    acquiredOn: '',
    plate: '',
    vin: '',
    note: '',
  };
}

export function defaultCurrency(): string {
  try {
    const region = new Intl.Locale(navigator.language).region;
    const table: Record<string, string> = {
      US: 'USD', CA: 'CAD', GB: 'GBP', AU: 'AUD', NZ: 'NZD', JP: 'JPY', IN: 'INR',
      CH: 'CHF', SE: 'SEK', NO: 'NOK', DK: 'DKK', MX: 'MXN', BR: 'BRL', ZA: 'ZAR',
      KR: 'KRW', SG: 'SGD', HK: 'HKD',
    };
    if (region && table[region]) return table[region];
    if (region && ['AT', 'BE', 'CY', 'DE', 'EE', 'ES', 'FI', 'FR', 'GR', 'IE', 'IT', 'LT', 'LU', 'LV', 'MT', 'NL', 'PT', 'SI', 'SK'].includes(region)) {
      return 'EUR';
    }
  } catch {
    /* keep the editable fallback */
  }
  return 'USD';
}

export function isIanaZone(value: string): boolean {
  if (!value || value.length > 64) return false;
  try {
    Intl.DateTimeFormat('en-US', { timeZone: value }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

export function isCurrencyCode(value: string): boolean {
  if (!CURRENCY_RE.test(value)) return false;
  try {
    new Intl.NumberFormat('en-US', { style: 'currency', currency: value }).format(0);
    return true;
  } catch {
    return false;
  }
}

export function isCivilDay(value: string): boolean {
  if (!CIVIL_DAY_RE.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function exactKeys(value: object, allowed: readonly string[]): boolean {
  const keys = Object.keys(value);
  return keys.length === allowed.length && allowed.every(key => Object.hasOwn(value, key));
}

function optionalText(value: unknown, max: number): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > max) return undefined;
  return trimmed;
}

export function parseGarageBook(value: unknown, clientId: string): GarageBookV1 | null {
  if (typeof value !== 'object' || value === null) return null;
  const book = value as Record<string, unknown>;
  if (!exactKeys(book, BOOK_KEYS)) return null;
  if (book['format'] !== GARAGE_BOOK_FORMAT) return null;
  if (book['id'] !== clientId || !isGarageVehicleId(clientId)) return null;
  if (typeof book['mutationId'] !== 'string' || !isGarageMutationId(book['mutationId'])) return null;
  if (typeof book['createdAt'] !== 'string' || !INSTANT_RE.test(book['createdAt'])) return null;
  if (typeof book['updatedAt'] !== 'string' || !INSTANT_RE.test(book['updatedAt'])) return null;
  if (!Array.isArray(book['readings']) || !Array.isArray(book['meterSegments'])) return null;
  if (!Array.isArray(book['tasks']) || !Array.isArray(book['visits'])) return null;
  const vehicle = parseVehicle(book['vehicle']);
  if (!vehicle) return null;
  const meterSegments = parseMeterSegments(book['meterSegments']);
  if (!meterSegments) return null;
  const readings = parseReadings(book['readings'], meterSegments);
  if (!readings) return null;
  if (!readingsAgree(readings, meterSegments)) return null;
  const tasks = book['tasks'] as GarageTask[];
  const visits = book['visits'] as GarageVisit[];
  return {
    format: GARAGE_BOOK_FORMAT,
    id: clientId,
    mutationId: book['mutationId'],
    createdAt: book['createdAt'],
    updatedAt: book['updatedAt'],
    vehicle,
    readings,
    meterSegments,
    tasks,
    visits,
  };
}

const READING_REQUIRED = [
  'id', 'measuredOn', 'sequence', 'segmentId', 'value', 'unit', 'millimetres', 'source',
] as const;
const SEGMENT_REQUIRED = ['id', 'startOn', 'startSequence', 'opening'] as const;
const GAUGE_KEYS = ['value', 'unit', 'millimetres'] as const;

function parseGauge(value: unknown): GarageGauge | null {
  if (typeof value !== 'object' || value === null) return null;
  const gauge = value as Record<string, unknown>;
  if (!exactKeys(gauge, GAUGE_KEYS)) return null;
  if (typeof gauge['value'] !== 'string' || (gauge['unit'] !== 'mi' && gauge['unit'] !== 'km')) return null;
  if (typeof gauge['millimetres'] !== 'number' || !Number.isInteger(gauge['millimetres']) || gauge['millimetres'] < 0) {
    return null;
  }
  const parsed = parseGaugeInput(gauge['value'], gauge['unit']);
  if ('error' in parsed) return null;
  if (parsed.millimetres !== gauge['millimetres'] || !gaugesMatch(parsed)) return null;
  return parsed;
}

function parseMeterSegments(value: unknown[]): GarageMeterSegment[] | null {
  const segments: GarageMeterSegment[] = [];
  const ids = new Set<string>();
  for (const [index, item] of value.entries()) {
    if (typeof item !== 'object' || item === null) return null;
    const segment = item as Record<string, unknown>;
    const keys = Object.keys(segment);
    if (!SEGMENT_REQUIRED.every(key => Object.hasOwn(segment, key))) return null;
    if (keys.some(key => !SEGMENT_REQUIRED.includes(key as typeof SEGMENT_REQUIRED[number])
      && key !== 'previousSegmentId' && key !== 'previousClosing')) return null;
    if (typeof segment['id'] !== 'string' || !isGarageSegmentId(segment['id']) || ids.has(segment['id'])) return null;
    if (typeof segment['startOn'] !== 'string' || !isCivilDay(segment['startOn'])) return null;
    if (typeof segment['startSequence'] !== 'number' || !Number.isInteger(segment['startSequence']) || segment['startSequence'] < 1) {
      return null;
    }
    const opening = parseGauge(segment['opening']);
    if (!opening) return null;
    const parsed: GarageMeterSegment = {
      id: segment['id'],
      startOn: segment['startOn'],
      startSequence: segment['startSequence'],
      opening,
    };
    if (index === 0) {
      if (segment['previousSegmentId'] !== undefined || segment['previousClosing'] !== undefined) return null;
    } else {
      if (typeof segment['previousSegmentId'] !== 'string' || segment['previousSegmentId'] !== segments[index - 1].id) {
        return null;
      }
      parsed.previousSegmentId = segment['previousSegmentId'];
      if (segment['previousClosing'] !== undefined) {
        const closing = parseGauge(segment['previousClosing']);
        if (!closing) return null;
        parsed.previousClosing = closing;
      }
    }
    ids.add(parsed.id);
    segments.push(parsed);
  }
  return segments;
}

function parseReadings(value: unknown[], segments: GarageMeterSegment[]): GarageReading[] | null {
  const readings: GarageReading[] = [];
  const ids = new Set<string>();
  const daySeq = new Set<string>();
  const segmentIds = new Set(segments.map(segment => segment.id));
  for (const item of value) {
    if (typeof item !== 'object' || item === null) return null;
    const reading = item as Record<string, unknown>;
    const keys = Object.keys(reading);
    if (!READING_REQUIRED.every(key => Object.hasOwn(reading, key))) return null;
    if (keys.some(key => !READING_REQUIRED.includes(key as typeof READING_REQUIRED[number]) && key !== 'visitId')) {
      return null;
    }
    if (typeof reading['id'] !== 'string' || !isGarageReadingId(reading['id']) || ids.has(reading['id'])) return null;
    if (typeof reading['measuredOn'] !== 'string' || !isCivilDay(reading['measuredOn'])) return null;
    if (typeof reading['sequence'] !== 'number' || !Number.isInteger(reading['sequence']) || reading['sequence'] < 1) {
      return null;
    }
    const dayKey = `${reading['measuredOn']}#${reading['sequence']}`;
    if (daySeq.has(dayKey)) return null;
    if (typeof reading['segmentId'] !== 'string' || !segmentIds.has(reading['segmentId'])) return null;
    if (typeof reading['value'] !== 'string' || (reading['unit'] !== 'mi' && reading['unit'] !== 'km')) return null;
    if (typeof reading['millimetres'] !== 'number' || !Number.isInteger(reading['millimetres']) || reading['millimetres'] < 0) {
      return null;
    }
    if (millimetresFromValue(reading['value'], reading['unit']) !== reading['millimetres']) return null;
    if (reading['source'] !== 'manual') return null;
    const parsed: GarageReading = {
      id: reading['id'],
      measuredOn: reading['measuredOn'],
      sequence: reading['sequence'],
      segmentId: reading['segmentId'],
      value: reading['value'],
      unit: reading['unit'],
      millimetres: reading['millimetres'],
      source: 'manual',
    };
    if (reading['visitId'] !== undefined) {
      if (typeof reading['visitId'] !== 'string' || !reading['visitId']) return null;
      parsed.visitId = reading['visitId'];
    }
    ids.add(parsed.id);
    daySeq.add(dayKey);
    readings.push(parsed);
  }
  return readings;
}

export function compareOccurrence(
  left: { measuredOn?: string; startOn?: string; sequence?: number; startSequence?: number; id: string },
  right: { measuredOn?: string; startOn?: string; sequence?: number; startSequence?: number; id: string },
): number {
  const leftDay = left.measuredOn ?? left.startOn ?? '';
  const rightDay = right.measuredOn ?? right.startOn ?? '';
  if (leftDay !== rightDay) return leftDay < rightDay ? -1 : 1;
  const leftSeq = left.sequence ?? left.startSequence ?? 0;
  const rightSeq = right.sequence ?? right.startSequence ?? 0;
  if (leftSeq !== rightSeq) return leftSeq - rightSeq;
  return left.id < right.id ? -1 : left.id > right.id ? 1 : 0;
}

function readingsAgree(readings: GarageReading[], segments: GarageMeterSegment[]): boolean {
  if (readings.length === 0) return segments.length === 0;
  if (segments.length === 0) return false;
  const ordered = [...readings].sort(compareOccurrence);
  for (const [index, segment] of segments.entries()) {
    const owned = ordered.filter(reading => reading.segmentId === segment.id);
    if (!owned.length) return false;
    const first = owned[0];
    if (first.measuredOn !== segment.startOn || first.sequence !== segment.startSequence) return false;
    if (first.millimetres !== segment.opening.millimetres) return false;
    for (let i = 1; i < owned.length; i += 1) {
      if (owned[i].millimetres < owned[i - 1].millimetres) return false;
    }
    if (index > 0) {
      const previous = segments[index - 1];
      if (compareOccurrence(
        { startOn: segment.startOn, startSequence: segment.startSequence, id: segment.id },
        { startOn: previous.startOn, startSequence: previous.startSequence, id: previous.id },
      ) <= 0) return false;
      if (segment.previousClosing) {
        const prior = ordered.filter(reading => reading.segmentId === previous.id);
        const last = prior[prior.length - 1];
        if (!last || last.millimetres !== segment.previousClosing.millimetres) return false;
      }
    }
  }
  const covered = new Set(segments.map(segment => segment.id));
  return ordered.every(reading => covered.has(reading.segmentId));
}

function parseVehicle(value: unknown): GarageVehicle | null {
  if (typeof value !== 'object' || value === null) return null;
  const vehicle = value as Record<string, unknown>;
  const keys = Object.keys(vehicle);
  if (!VEHICLE_REQUIRED.every(key => Object.hasOwn(vehicle, key))) return null;
  if (keys.some(key => !VEHICLE_REQUIRED.includes(key as typeof VEHICLE_REQUIRED[number])
    && !VEHICLE_OPTIONAL.includes(key as typeof VEHICLE_OPTIONAL[number]))) return null;
  if (typeof vehicle['name'] !== 'string') return null;
  const name = vehicle['name'].trim();
  if (name.length < 1 || name.length > GARAGE_NAME_MAX) return null;
  if (vehicle['distanceUnit'] !== 'mi' && vehicle['distanceUnit'] !== 'km') return null;
  if (typeof vehicle['zone'] !== 'string' || !isIanaZone(vehicle['zone'])) return null;
  if (typeof vehicle['currency'] !== 'string' || !isCurrencyCode(vehicle['currency'])) return null;
  const parsed: GarageVehicle = {
    name,
    distanceUnit: vehicle['distanceUnit'],
    zone: vehicle['zone'],
    currency: vehicle['currency'],
  };
  if (vehicle['year'] !== undefined) {
    if (typeof vehicle['year'] !== 'number' || !Number.isInteger(vehicle['year']) || vehicle['year'] < 1885 || vehicle['year'] > 2100) {
      return null;
    }
    parsed.year = vehicle['year'];
  }
  for (const key of ['make', 'model', 'trim', 'powertrain', 'plate', 'vin', 'note'] as const) {
    if (vehicle[key] === undefined) continue;
    const text = optionalText(vehicle[key], key === 'note' ? 2000 : 80);
    if (!text) return null;
    parsed[key] = text;
  }
  if (vehicle['acquiredOn'] !== undefined) {
    if (typeof vehicle['acquiredOn'] !== 'string' || !isCivilDay(vehicle['acquiredOn'])) return null;
    parsed.acquiredOn = vehicle['acquiredOn'];
  }
  if (vehicle['archivedOn'] !== undefined) {
    if (typeof vehicle['archivedOn'] !== 'string' || !isCivilDay(vehicle['archivedOn'])) return null;
    parsed.archivedOn = vehicle['archivedOn'];
  }
  return parsed;
}

export interface GarageDraftErrors {
  name?: string;
  distanceUnit?: string;
  zone?: string;
  currency?: string;
  year?: string;
  acquiredOn?: string;
}

export function validateVehicleDraft(draft: GarageVehicleDraft): GarageDraftErrors {
  const errors: GarageDraftErrors = {};
  const name = draft.name.trim();
  if (!name) errors.name = 'Enter a vehicle name.';
  else if (name.length > GARAGE_NAME_MAX) errors.name = 'Use 60 characters or fewer.';
  if (draft.distanceUnit !== 'mi' && draft.distanceUnit !== 'km') errors.distanceUnit = 'Choose miles or kilometres.';
  if (!isIanaZone(draft.zone.trim())) errors.zone = 'Enter a valid time zone.';
  if (!isCurrencyCode(draft.currency.trim().toUpperCase())) errors.currency = 'Enter a three-letter currency code.';
  if (draft.year.trim()) {
    const year = Number(draft.year);
    if (!Number.isInteger(year) || year < 1885 || year > 2100) errors.year = 'Enter a year from 1885 to 2100.';
  }
  if (draft.acquiredOn.trim() && !isCivilDay(draft.acquiredOn.trim())) {
    errors.acquiredOn = 'Enter a real calendar day.';
  }
  return errors;
}

export function vehicleFromDraft(draft: GarageVehicleDraft): GarageVehicle {
  const vehicle: GarageVehicle = {
    name: draft.name.trim(),
    distanceUnit: draft.distanceUnit === 'km' ? 'km' : 'mi',
    zone: draft.zone.trim(),
    currency: draft.currency.trim().toUpperCase(),
  };
  if (draft.year.trim()) vehicle.year = Number(draft.year);
  const optional: Array<['make' | 'model' | 'trim' | 'powertrain' | 'plate' | 'vin' | 'note', string, number]> = [
    ['make', draft.make, 80],
    ['model', draft.model, 80],
    ['trim', draft.trim, 80],
    ['powertrain', draft.powertrain, 80],
    ['plate', draft.plate, 80],
    ['vin', draft.vin, 80],
    ['note', draft.note, 2000],
  ];
  for (const [key, raw, max] of optional) {
    const text = raw.trim();
    if (text) vehicle[key] = text.slice(0, max);
  }
  if (draft.acquiredOn.trim()) vehicle.acquiredOn = draft.acquiredOn.trim();
  return vehicle;
}

export function newGarageBook(clientId: string, mutationId: string, vehicle: GarageVehicle, now: string): GarageBookV1 {
  return {
    format: GARAGE_BOOK_FORMAT,
    id: clientId,
    mutationId,
    createdAt: now,
    updatedAt: now,
    vehicle,
    readings: [],
    meterSegments: [],
    tasks: [],
    visits: [],
  };
}

export function stampGarageBook(book: GarageBookV1, mutationId: string, now: string): GarageBookV1 {
  return { ...book, mutationId, updatedAt: now };
}

export function encodedBookBytes(book: GarageBookV1): number {
  return new TextEncoder().encode(JSON.stringify(book)).length;
}

export function duplicateNameWarning(name: string, books: readonly GarageBookV1[]): string | null {
  const needle = name.trim().toLocaleLowerCase();
  if (!needle) return null;
  return books.some(book => book.vehicle.name.toLocaleLowerCase() === needle)
    ? 'Another vehicle in this Garage already uses that name.'
    : null;
}

export function duplicateIdentifierWarning(draft: GarageVehicleDraft, books: readonly GarageBookV1[]): string | null {
  const vin = draft.vin.trim();
  const plate = draft.plate.trim();
  if (vin && books.some(book => book.vehicle.vin === vin)) return 'That VIN is already recorded on another vehicle.';
  if (plate && books.some(book => book.vehicle.plate === plate)) return 'That plate is already recorded on another vehicle.';
  return null;
}
