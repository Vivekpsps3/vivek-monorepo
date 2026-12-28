import { formatDate, isoDateInZone } from '@vivek/browser';
import {
  compareOccurrence,
  isCivilDay,
  parseGarageBook,
  type GarageBookV1,
  type GarageDistanceUnit,
  type GarageGauge,
  type GarageMeterSegment,
  type GarageReading,
} from './garage-book';
import { formatGauge, formatMillimetres, parseGaugeInput } from './garage-distance';
import { newGarageReadingId, newGarageSegmentId } from './garage-ids';

export interface GarageReadingDraft {
  measuredOn: string;
  value: string;
  unit: string;
}

export interface GarageReplacementDraft {
  measuredOn: string;
  openingValue: string;
  openingUnit: string;
  closingValue: string;
  closingUnit: string;
}

export interface GarageReadingErrors {
  measuredOn?: string;
  value?: string;
  unit?: string;
  openingValue?: string;
  openingUnit?: string;
  closingValue?: string;
  closingUnit?: string;
  form?: string;
}

export interface GarageCorrection {
  kind: 'date' | 'prior' | 'replace';
  label: string;
  readingId?: string;
}

export type GarageReadingResult =
  | { ok: true; book: GarageBookV1 }
  | { ok: false; errors: GarageReadingErrors; corrections?: GarageCorrection[] };

export function todayInVehicleZone(zone: string, now = new Date()): string {
  return isoDateInZone(now, zone);
}

export function orderedReadings(book: GarageBookV1): GarageReading[] {
  return [...book.readings].sort(compareOccurrence);
}

export function lastReading(book: GarageBookV1): GarageReading | null {
  const ordered = orderedReadings(book);
  return ordered.length ? ordered[ordered.length - 1] : null;
}

export function formatGarageCivil(day: string, now = new Date()): string {
  const heading = formatDate(day, 'heading', now);
  if (heading === 'No date') return day;
  const year = day.slice(0, 4);
  return year === String(now.getFullYear()) ? heading : `${heading}, ${year}`;
}

export function lastReadingContext(book: GarageBookV1): string | null {
  const reading = lastReading(book);
  if (!reading) return null;
  return `Last reading ${formatGauge(reading)} on ${formatGarageCivil(reading.measuredOn)}.`;
}

export function currentSegment(book: GarageBookV1): GarageMeterSegment | null {
  return book.meterSegments.length ? book.meterSegments[book.meterSegments.length - 1] : null;
}

export function continuityGap(book: GarageBookV1): GarageMeterSegment | null {
  return book.meterSegments.find((segment, index) => index > 0 && !segment.previousClosing) ?? null;
}

/** Comparable distance from the first known baseline. Unknown across a meter gap. */
export function continuousMillimetres(book: GarageBookV1, reading: GarageReading): number | null {
  const index = book.meterSegments.findIndex(segment => segment.id === reading.segmentId);
  if (index < 0) return null;
  if (index === 0) return reading.millimetres;
  const segment = book.meterSegments[index];
  if (!segment.previousClosing) return null;
  const previous = book.meterSegments[index - 1];
  const closing = [...book.readings]
    .filter(item => item.segmentId === previous.id)
    .sort(compareOccurrence)
    .at(-1);
  if (!closing || closing.millimetres !== segment.previousClosing.millimetres) return null;
  const previousContinuous = continuousMillimetres(book, closing);
  if (previousContinuous === null) return null;
  return reading.millimetres + (previousContinuous - segment.opening.millimetres);
}

export function continuousDistanceLabel(book: GarageBookV1, reading: GarageReading): string | null {
  const millimetres = continuousMillimetres(book, reading);
  if (millimetres === null) return null;
  return formatMillimetres(millimetres, book.vehicle.distanceUnit);
}

export function emptyReadingDraft(unit: GarageDistanceUnit, zone: string, now = new Date()): GarageReadingDraft {
  return { measuredOn: todayInVehicleZone(zone, now), value: '', unit };
}

export function emptyReplacementDraft(unit: GarageDistanceUnit, zone: string, now = new Date()): GarageReplacementDraft {
  return {
    measuredOn: todayInVehicleZone(zone, now),
    openingValue: '',
    openingUnit: unit,
    closingValue: '',
    closingUnit: unit,
  };
}

export function withDistanceUnit(book: GarageBookV1, unit: GarageDistanceUnit): GarageBookV1 {
  return { ...book, vehicle: { ...book.vehicle, distanceUnit: unit } };
}

function cloneBook(book: GarageBookV1): GarageBookV1 {
  return parseGarageBook(JSON.parse(JSON.stringify(book)), book.id) ?? book;
}

function gaugeOf(reading: GarageReading): GarageGauge {
  return { value: reading.value, unit: reading.unit, millimetres: reading.millimetres };
}

function nextSequence(readings: readonly GarageReading[], day: string): number {
  return readings.filter(reading => reading.measuredOn === day).reduce((max, reading) => Math.max(max, reading.sequence), 0) + 1;
}

function segmentForDay(book: GarageBookV1, day: string, sequence: number): GarageMeterSegment | null {
  if (!book.meterSegments.length) return null;
  let chosen = book.meterSegments[0];
  for (const segment of book.meterSegments) {
    const startsAfter = compareOccurrence(
      { startOn: segment.startOn, startSequence: segment.startSequence, id: segment.id },
      { measuredOn: day, sequence, id: '' },
    ) > 0;
    if (startsAfter) break;
    chosen = segment;
  }
  return chosen;
}

function neighbors(
  readings: readonly GarageReading[],
  candidate: Pick<GarageReading, 'measuredOn' | 'sequence' | 'id' | 'segmentId'>,
  ignoreId?: string,
): { previous: GarageReading | null; next: GarageReading | null } {
  const ordered = readings
    .filter(reading => reading.segmentId === candidate.segmentId && reading.id !== ignoreId)
    .sort(compareOccurrence);
  let previous: GarageReading | null = null;
  let next: GarageReading | null = null;
  for (const reading of ordered) {
    if (compareOccurrence(reading, candidate) < 0) previous = reading;
    else {
      next = reading;
      break;
    }
  }
  return { previous, next };
}

function decreaseError(
  millimetres: number,
  previous: GarageReading | null,
  next: GarageReading | null,
): { message: string; corrections: GarageCorrection[] } | null {
  if (previous && millimetres < previous.millimetres) {
    return {
      message: `This reading is lower than ${formatGauge(previous)} on ${formatGarageCivil(previous.measuredOn)}.`,
      corrections: [
        { kind: 'date', label: 'Change the date' },
        { kind: 'prior', label: 'Correct the prior reading', readingId: previous.id },
        { kind: 'replace', label: 'Use meter replacement' },
      ],
    };
  }
  if (next && millimetres > next.millimetres) {
    return {
      message: `This reading is higher than the later ${formatGauge(next)} on ${formatGarageCivil(next.measuredOn)}.`,
      corrections: [
        { kind: 'date', label: 'Change the date' },
        { kind: 'prior', label: 'Correct the later reading', readingId: next.id },
        { kind: 'replace', label: 'Use meter replacement' },
      ],
    };
  }
  return null;
}

function validateDay(day: string, zone: string, now: Date): string | undefined {
  if (!isCivilDay(day)) return 'Enter a real calendar day.';
  if (day > todayInVehicleZone(zone, now)) return 'A reading cannot be dated after today in this vehicle’s time zone.';
  return undefined;
}

function finish(book: GarageBookV1): GarageReadingResult {
  const parsed = parseGarageBook(book, book.id);
  if (!parsed) return { ok: false, errors: { form: 'This reading could not be saved in the vehicle book.' } };
  return { ok: true, book: parsed };
}

function refreshSegments(book: GarageBookV1): void {
  const ordered = orderedReadings(book);
  book.meterSegments = book.meterSegments.map((segment, index) => {
    const owned = ordered.filter(reading => reading.segmentId === segment.id);
    const first = owned[0];
    const next: GarageMeterSegment = {
      ...segment,
      startOn: first?.measuredOn ?? segment.startOn,
      startSequence: first?.sequence ?? segment.startSequence,
      opening: first ? gaugeOf(first) : segment.opening,
    };
    if (index === 0) {
      delete next.previousSegmentId;
      delete next.previousClosing;
      return next;
    }
    const previous = book.meterSegments[index - 1];
    next.previousSegmentId = previous.id;
    if (segment.previousClosing) {
      const prior = ordered.filter(reading => reading.segmentId === previous.id);
      const last = prior[prior.length - 1];
      if (last && last.millimetres === segment.previousClosing.millimetres) next.previousClosing = gaugeOf(last);
      else next.previousClosing = segment.previousClosing;
    } else {
      delete next.previousClosing;
    }
    return next;
  }).filter(segment => ordered.some(reading => reading.segmentId === segment.id));
}

export function addReading(
  book: GarageBookV1,
  draft: GarageReadingDraft,
  now = new Date(),
  ids?: { readingId?: string; segmentId?: string },
): GarageReadingResult {
  const errors: GarageReadingErrors = {};
  const dayError = validateDay(draft.measuredOn.trim(), book.vehicle.zone, now);
  if (dayError) errors.measuredOn = dayError;
  const gauge = parseGaugeInput(draft.value, draft.unit);
  if ('error' in gauge) {
    if (draft.unit !== 'mi' && draft.unit !== 'km') errors.unit = gauge.error;
    else errors.value = gauge.error;
  }
  if (Object.keys(errors).length || 'error' in gauge) return { ok: false, errors };

  const next = cloneBook(book);
  const sequence = nextSequence(next.readings, draft.measuredOn.trim());
  let segment = segmentForDay(next, draft.measuredOn.trim(), sequence);
  if (!segment) {
    segment = {
      id: ids?.segmentId ?? newGarageSegmentId(),
      startOn: draft.measuredOn.trim(),
      startSequence: sequence,
      opening: gauge,
    };
    next.meterSegments = [segment];
  }
  const reading: GarageReading = {
    id: ids?.readingId ?? newGarageReadingId(),
    measuredOn: draft.measuredOn.trim(),
    sequence,
    segmentId: segment.id,
    value: gauge.value,
    unit: gauge.unit,
    millimetres: gauge.millimetres,
    source: 'manual',
  };
  const around = neighbors(next.readings, reading);
  const decrease = decreaseError(reading.millimetres, around.previous, around.next);
  if (decrease) return { ok: false, errors: { value: decrease.message }, corrections: decrease.corrections };
  next.readings = [...next.readings, reading];
  refreshSegments(next);
  return finish(next);
}

export function editReading(
  book: GarageBookV1,
  readingId: string,
  draft: GarageReadingDraft,
  now = new Date(),
): GarageReadingResult {
  const current = book.readings.find(reading => reading.id === readingId);
  if (!current) return { ok: false, errors: { form: 'That reading is not in this vehicle book.' } };
  if (draft.unit !== current.unit) {
    return { ok: false, errors: { unit: 'A saved reading keeps its original unit.' } };
  }
  const errors: GarageReadingErrors = {};
  const dayError = validateDay(draft.measuredOn.trim(), book.vehicle.zone, now);
  if (dayError) errors.measuredOn = dayError;
  const gauge = parseGaugeInput(draft.value, current.unit);
  if ('error' in gauge) errors.value = gauge.error;
  if (Object.keys(errors).length || 'error' in gauge) return { ok: false, errors };

  const next = cloneBook(book);
  const sequence = draft.measuredOn.trim() === current.measuredOn
    ? current.sequence
    : nextSequence(next.readings.filter(reading => reading.id !== readingId), draft.measuredOn.trim());
  const updated: GarageReading = {
    ...current,
    measuredOn: draft.measuredOn.trim(),
    sequence,
    value: gauge.value,
    millimetres: gauge.millimetres,
  };
  const covering = segmentForDay(
    { ...next, readings: next.readings.filter(reading => reading.id !== readingId) },
    updated.measuredOn,
    updated.sequence,
  );
  if (covering && covering.id !== current.segmentId) {
    return { ok: false, errors: { measuredOn: 'Keep this reading on the same meter. Record a replacement to change meters.' } };
  }
  const around = neighbors(next.readings, updated, readingId);
  const decrease = decreaseError(updated.millimetres, around.previous, around.next);
  if (decrease) return { ok: false, errors: { value: decrease.message }, corrections: decrease.corrections };
  next.readings = next.readings.map(reading => reading.id === readingId ? updated : reading);
  refreshSegments(next);
  return finish(next);
}

export function removeReading(book: GarageBookV1, readingId: string): GarageReadingResult {
  const current = book.readings.find(reading => reading.id === readingId);
  if (!current) return { ok: false, errors: { form: 'That reading is not in this vehicle book.' } };
  if (current.visitId) return { ok: false, errors: { form: 'Remove the linked visit before deleting this reading.' } };
  const next = cloneBook(book);
  const segment = next.meterSegments.find(item => item.id === current.segmentId);
  const owned = next.readings.filter(reading => reading.segmentId === current.segmentId);
  const later = next.meterSegments.find(item => item.previousSegmentId === current.segmentId);
  if (later?.previousClosing && owned.length === 1) {
    return { ok: false, errors: { form: 'Reverse the meter replacement before removing its closing reading.' } };
  }
  if (segment && next.meterSegments[0]?.id !== segment.id && owned[0]?.id === readingId && owned.length > 1) {
    return { ok: false, errors: { form: 'Reverse the meter replacement before removing its opening reading.' } };
  }
  next.readings = next.readings.filter(reading => reading.id !== readingId);
  if (later && later.previousClosing && owned[owned.length - 1]?.id === readingId) {
    next.meterSegments = next.meterSegments.map(item => {
      if (item.id !== later.id) return item;
      const copy = { ...item };
      delete copy.previousClosing;
      return copy;
    });
  }
  refreshSegments(next);
  if (!next.readings.length) next.meterSegments = [];
  return finish(next);
}

export function recordReplacement(
  book: GarageBookV1,
  draft: GarageReplacementDraft,
  now = new Date(),
  ids?: { openingId?: string; closingId?: string; segmentId?: string },
): GarageReadingResult {
  if (!book.readings.length) {
    return { ok: false, errors: { form: 'Add a reading before recording a meter replacement.' } };
  }
  const errors: GarageReadingErrors = {};
  const dayError = validateDay(draft.measuredOn.trim(), book.vehicle.zone, now);
  if (dayError) errors.measuredOn = dayError;
  const opening = parseGaugeInput(draft.openingValue, draft.openingUnit);
  if ('error' in opening) {
    if (draft.openingUnit !== 'mi' && draft.openingUnit !== 'km') errors.openingUnit = opening.error;
    else errors.openingValue = opening.error;
  }
  let closing: GarageGauge | null = null;
  if (draft.closingValue.trim()) {
    const parsed = parseGaugeInput(draft.closingValue, draft.closingUnit);
    if ('error' in parsed) {
      if (draft.closingUnit !== 'mi' && draft.closingUnit !== 'km') errors.closingUnit = parsed.error;
      else errors.closingValue = parsed.error;
    } else {
      closing = parsed;
    }
  }
  if (Object.keys(errors).length || 'error' in opening) return { ok: false, errors };

  const next = cloneBook(book);
  const previous = currentSegment(next);
  if (!previous) return { ok: false, errors: { form: 'Add a reading before recording a meter replacement.' } };
  const day = draft.measuredOn.trim();
  let closingReading: GarageReading | null = null;
  if (closing) {
    const sequence = nextSequence(next.readings, day);
    closingReading = {
      id: ids?.closingId ?? newGarageReadingId(),
      measuredOn: day,
      sequence,
      segmentId: previous.id,
      value: closing.value,
      unit: closing.unit,
      millimetres: closing.millimetres,
      source: 'manual',
    };
    const around = neighbors(next.readings, closingReading);
    const decrease = decreaseError(closingReading.millimetres, around.previous, around.next);
    if (decrease) {
      return { ok: false, errors: { closingValue: decrease.message }, corrections: decrease.corrections };
    }
    next.readings = [...next.readings, closingReading];
  }
  const openingSequence = nextSequence(next.readings, day);
  const segment: GarageMeterSegment = {
    id: ids?.segmentId ?? newGarageSegmentId(),
    startOn: day,
    startSequence: openingSequence,
    opening,
    previousSegmentId: previous.id,
    ...(closing ? { previousClosing: closing } : {}),
  };
  const openingReading: GarageReading = {
    id: ids?.openingId ?? newGarageReadingId(),
    measuredOn: day,
    sequence: openingSequence,
    segmentId: segment.id,
    value: opening.value,
    unit: opening.unit,
    millimetres: opening.millimetres,
    source: 'manual',
  };
  next.meterSegments = [...next.meterSegments, segment];
  next.readings = [...next.readings, openingReading];
  refreshSegments(next);
  return finish(next);
}

export function reverseReplacement(book: GarageBookV1): GarageReadingResult {
  if (book.meterSegments.length < 2) {
    return { ok: false, errors: { form: 'There is no meter replacement to reverse.' } };
  }
  const next = cloneBook(book);
  const latest = next.meterSegments[next.meterSegments.length - 1];
  const owned = next.readings.filter(reading => reading.segmentId === latest.id);
  if (owned.length !== 1) {
    return { ok: false, errors: { form: 'Remove later readings on the new meter before reversing this replacement.' } };
  }
  next.readings = next.readings.filter(reading => reading.segmentId !== latest.id);
  next.meterSegments = next.meterSegments.filter(segment => segment.id !== latest.id);
  if (latest.previousClosing) {
    const previous = next.meterSegments[next.meterSegments.length - 1];
    const prior = [...next.readings].filter(reading => reading.segmentId === previous.id).sort(compareOccurrence);
    const last = prior[prior.length - 1];
    if (last && last.millimetres === latest.previousClosing.millimetres) {
      next.readings = next.readings.filter(reading => reading.id !== last.id);
    }
  }
  refreshSegments(next);
  if (!next.readings.length) next.meterSegments = [];
  return finish(next);
}

export function supplyClosingReading(
  book: GarageBookV1,
  segmentId: string,
  draft: GarageReadingDraft,
  now = new Date(),
): GarageReadingResult {
  const segment = book.meterSegments.find(item => item.id === segmentId);
  if (!segment?.previousSegmentId) return { ok: false, errors: { form: 'That meter transition is not in this book.' } };
  if (segment.previousClosing) return { ok: false, errors: { form: 'This replacement already has a closing reading.' } };
  const errors: GarageReadingErrors = {};
  const dayError = validateDay(draft.measuredOn.trim(), book.vehicle.zone, now);
  if (dayError) errors.measuredOn = dayError;
  const gauge = parseGaugeInput(draft.value, draft.unit);
  if ('error' in gauge) errors.value = gauge.error;
  if (Object.keys(errors).length || 'error' in gauge) return { ok: false, errors };
  const next = cloneBook(book);
  const previous = next.meterSegments.find(item => item.id === segment.previousSegmentId);
  if (!previous) return { ok: false, errors: { form: 'That meter transition is not in this book.' } };
  const sequence = nextSequence(next.readings, draft.measuredOn.trim());
  const reading: GarageReading = {
    id: newGarageReadingId(),
    measuredOn: draft.measuredOn.trim(),
    sequence,
    segmentId: previous.id,
    value: gauge.value,
    unit: gauge.unit,
    millimetres: gauge.millimetres,
    source: 'manual',
  };
  const around = neighbors(next.readings, reading);
  const decrease = decreaseError(reading.millimetres, around.previous, around.next);
  if (decrease) return { ok: false, errors: { value: decrease.message }, corrections: decrease.corrections };
  if (compareOccurrence(reading, { startOn: segment.startOn, startSequence: segment.startSequence, id: segment.id }) >= 0) {
    return { ok: false, errors: { measuredOn: 'A closing reading must fall before the new meter starts.' } };
  }
  next.readings = [...next.readings, reading];
  next.meterSegments = next.meterSegments.map(item => item.id === segmentId ? { ...item, previousClosing: gauge } : item);
  refreshSegments(next);
  return finish(next);
}
