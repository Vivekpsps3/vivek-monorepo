import {
  GARAGE_BOOK_MAX_BYTES,
  encodedBookBytes,
  newGarageBook,
  parseGarageBook,
  validateVehicleDraft,
  emptyVehicleDraft,
} from './garage-book';
import { millimetresFromValue } from './garage-distance';
import { isGarageVehicleId, newGarageClientId, newGarageMutationId } from './garage-ids';
import {
  addReading,
  continuityGap,
  continuousMillimetres,
  editReading,
  lastReading,
  recordReplacement,
  removeReading,
  reverseReplacement,
  todayInVehicleZone,
  withDistanceUnit,
} from './garage-readings';
import { parseGarageUrl } from './garage-url';

const NOW = new Date('2026-12-25T20:00:00Z');

function emptyBook(zone = 'UTC', unit: 'mi' | 'km' = 'mi') {
  const id = newGarageClientId();
  return newGarageBook(id, newGarageMutationId(), {
    name: 'Blue hatch',
    distanceUnit: unit,
    zone,
    currency: 'USD',
  }, '2026-12-25T12:00:00.000Z');
}

function saved(result: ReturnType<typeof addReading>) {
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.book;
}

describe('Garage book codec', () => {
  it('creates opaque ids and accepts a minimal v1 book', () => {
    const id = newGarageClientId();
    const mutationId = newGarageMutationId();
    expect(isGarageVehicleId(id)).toBeTrue();
    expect(id).not.toContain('VIN');
    const book = newGarageBook(id, mutationId, {
      name: 'Blue hatch',
      distanceUnit: 'mi',
      zone: 'America/Los_Angeles',
      currency: 'USD',
    }, '2026-12-25T12:00:00.000Z');
    expect(parseGarageBook(book, id)).toEqual(book);
    expect(encodedBookBytes(book)).toBeLessThan(GARAGE_BOOK_MAX_BYTES);
  });

  it('rejects unknown fields, versions and private URL values', () => {
    const id = 'gar_AAAAAAAAAAAAAAAAAAAAAA';
    const book = newGarageBook(id, 'mut_AAAAAAAAAAAAAAAAAAAAAA', {
      name: 'Blue hatch', distanceUnit: 'mi', zone: 'UTC', currency: 'USD',
    }, '2026-12-25T12:00:00.000Z');
    expect(parseGarageBook({ ...book, extra: true }, id)).toBeNull();
    expect(parseGarageBook({ ...book, format: 2 }, id)).toBeNull();
    expect(parseGarageUrl(new URLSearchParams('v=Blue%20hatch'))).toEqual(jasmine.objectContaining({ unavailable: true }));
    expect(parseGarageUrl(new URLSearchParams(`v=${id}&tab=overview`)).vehicleId).toBe(id);
    expect(parseGarageUrl(new URLSearchParams('tab=schedule')).tab).toBe('schedule');
    expect(parseGarageUrl(new URLSearchParams('tab=history')).tab).toBe('history');
    expect(parseGarageUrl(new URLSearchParams('tab=service')).unavailable).toBeTrue();
  });

  it('requires name, unit, currency and zone without a VIN', () => {
    const draft = emptyVehicleDraft({ zone: 'UTC', currency: 'USD' });
    expect(validateVehicleDraft(draft).name).toBeTruthy();
    draft.name = 'Blue hatch';
    expect(validateVehicleDraft(draft)).toEqual({});
  });

  it('accepts a zero reading and equal same-day readings', () => {
    let book = saved(addReading(emptyBook(), { measuredOn: '2026-12-25', value: '0', unit: 'mi' }, NOW));
    expect(book.readings[0].millimetres).toBe(0);
    book = saved(addReading(book, { measuredOn: '2026-12-25', value: '0', unit: 'mi' }, NOW));
    expect(book.readings).toHaveSize(2);
    expect(book.readings[0].sequence).not.toBe(book.readings[1].sequence);
    expect(parseGarageBook(book, book.id)).toEqual(book);
  });

  it('stores mixed units as original values plus canonical millimetres', () => {
    let book = saved(addReading(emptyBook('UTC', 'mi'), { measuredOn: '2026-12-20', value: '1', unit: 'mi' }, NOW));
    book = saved(addReading(book, { measuredOn: '2026-12-21', value: '2', unit: 'km' }, NOW));
    expect(book.readings[0].unit).toBe('mi');
    expect(book.readings[0].millimetres).toBe(1_609_344);
    expect(book.readings[1].unit).toBe('km');
    expect(book.readings[1].millimetres).toBe(2_000_000);
    expect(millimetresFromValue('1.001', 'mi')).toBe(1_610_953);
    const edited = editReading(book, book.readings[1].id, { measuredOn: '2026-12-21', value: '2.5', unit: 'mi' }, NOW);
    expect(edited.ok).toBeFalse();
  });

  it('inserts a historical reading between known neighbors and rejects a decrease', () => {
    let book = saved(addReading(emptyBook(), { measuredOn: '2026-12-10', value: '100', unit: 'mi' }, NOW));
    book = saved(addReading(book, { measuredOn: '2026-12-20', value: '200', unit: 'mi' }, NOW));
    book = saved(addReading(book, { measuredOn: '2026-12-15', value: '150', unit: 'mi' }, NOW));
    expect(book.readings.map(reading => reading.value)).toEqual(['100', '200', '150']);
    const decrease = addReading(book, { measuredOn: '2026-12-16', value: '120', unit: 'mi' }, NOW);
    expect(decrease.ok).toBeFalse();
    if (!decrease.ok) {
      expect(decrease.errors.value).toContain('lower');
      expect(decrease.corrections?.map(item => item.kind)).toEqual(['date', 'prior', 'replace']);
    }
  });

  it('rejects a future date in the vehicle time zone', () => {
    const book = emptyBook('America/Los_Angeles');
    expect(todayInVehicleZone(book.vehicle.zone, new Date('2026-12-26T07:30:00Z'))).toBe('2026-12-25');
    const future = addReading(book, { measuredOn: '2026-12-26', value: '10', unit: 'mi' }, new Date('2026-12-26T07:30:00Z'));
    expect(future.ok).toBeFalse();
    if (!future.ok) expect(future.errors.measuredOn).toContain('time zone');
  });

  it('keeps a missing closing gauge as a gap and reverses a replacement', () => {
    let book = saved(addReading(emptyBook(), { measuredOn: '2026-12-20', value: '1000', unit: 'mi' }, NOW));
    const replaced = recordReplacement(book, {
      measuredOn: '2026-12-25',
      openingValue: '12',
      openingUnit: 'mi',
      closingValue: '',
      closingUnit: 'mi',
    }, NOW);
    expect(replaced.ok).toBeTrue();
    if (!replaced.ok) return;
    book = replaced.book;
    expect(book.meterSegments).toHaveSize(2);
    expect(continuityGap(book)).not.toBeNull();
    expect(book.meterSegments[1].previousClosing).toBeUndefined();
    const reversed = reverseReplacement(book);
    expect(reversed.ok).toBeTrue();
    if (!reversed.ok) return;
    expect(reversed.book.meterSegments).toHaveSize(1);
    expect(lastReading(reversed.book)?.value).toBe('1000');
    expect(continuityGap(reversed.book)).toBeNull();
  });

  it('keeps comparable distance across a known meter replacement', () => {
    let book = saved(addReading(emptyBook(), { measuredOn: '2026-12-20', value: '1000', unit: 'mi' }, NOW));
    const replaced = recordReplacement(book, {
      measuredOn: '2026-12-25',
      openingValue: '12',
      openingUnit: 'mi',
      closingValue: '1200',
      closingUnit: 'mi',
    }, NOW);
    expect(replaced.ok).toBeTrue();
    if (!replaced.ok) return;
    const reversed = reverseReplacement(replaced.book);
    expect(reversed.ok).toBeTrue();
    if (!reversed.ok) return;
    expect(reversed.book.meterSegments).toHaveSize(1);
    expect(lastReading(reversed.book)?.value).toBe('1000');
    book = saved(addReading(replaced.book, { measuredOn: '2026-12-25', value: '50', unit: 'mi' }, NOW));
    const latest = lastReading(book);
    expect(latest?.value).toBe('50');
    expect(continuousMillimetres(book, latest!)).toBe(millimetresFromValue('1238', 'mi'));
    expect(continuityGap(book)).toBeNull();
  });

  it('edits a reading in place and removes it without rewriting other history', () => {
    let book = saved(addReading(emptyBook(), { measuredOn: '2026-12-20', value: '100', unit: 'mi' }, NOW));
    book = saved(addReading(book, { measuredOn: '2026-12-22', value: '140', unit: 'mi' }, NOW));
    const edited = editReading(book, book.readings[0].id, { measuredOn: '2026-12-20', value: '110', unit: 'mi' }, NOW);
    expect(edited.ok).toBeTrue();
    if (!edited.ok) return;
    expect(edited.book.readings[0].value).toBe('110');
    expect(edited.book.readings[0].unit).toBe('mi');
    expect(edited.book.readings[0].millimetres).toBe(millimetresFromValue('110', 'mi')!);
    const removed = removeReading(edited.book, edited.book.readings[1].id);
    expect(removed.ok).toBeTrue();
    if (!removed.ok) return;
    expect(removed.book.readings).toHaveSize(1);
    expect(lastReading(removed.book)?.value).toBe('110');
  });

  it('leaves stored measurements unchanged when the unit preference changes', () => {
    const book = saved(addReading(emptyBook('UTC', 'mi'), { measuredOn: '2026-12-25', value: '10', unit: 'mi' }, NOW));
    const switched = withDistanceUnit(book, 'km');
    expect(switched.vehicle.distanceUnit).toBe('km');
    expect(switched.readings[0]).toEqual(book.readings[0]);
    expect(switched.readings[0].unit).toBe('mi');
    expect(switched.readings[0].millimetres).toBe(book.readings[0].millimetres);
  });
});
