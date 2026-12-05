import { inputKey, normalizeWeek, type ApiWeek } from './index';
import { BANDS, HASHES, V } from './testing/golden.fixtures';

const NAMES = ['G1_empty', 'G2_full', 'G3_overflow', 'G4_nolatlng'] as const;
const SEED_1 = 984759769;
const SEED_2 = 984752576;

describe('worldgen golden', () => {
  it('matches every G1–G4 input key', () => {
    for (const name of NAMES) {
      const input = normalizeWeek(V[name]);
      const hashes = HASHES[name];
      expect(inputKey(SEED_1, input)).withContext(`${name} seed1 inputKey`).toBe(hashes.seed1.inputKey);
      expect(inputKey(SEED_2, input)).withContext(`${name} seed2 inputKey`).toBe(hashes.seed2.inputKey);
    }
  });

  it('matches the normalized biome and lit bands', () => {
    for (const name of NAMES) {
      const days = normalizeWeek(V[name]).days;
      const band = BANDS[name];
      expect(days.map((day) => day.biome)).withContext(name).toEqual(band.biomes);
      expect(days.map((day) => day.lit)).withContext(name).toEqual(band.lit);
    }
  });

  it('repeats the same input key for the same input', () => {
    const once = inputKey(SEED_1, normalizeWeek(V.G2_full));
    const twice = inputKey(SEED_1, normalizeWeek(structuredClone(V.G2_full)));
    expect(twice).toBe(once);
  });

  it('ignores finished, habit, concept, and trip array order', () => {
    const base = structuredClone(V.G2_full);
    base.concepts.push({ id: 3, on: '2026-10-28' });
    base.trips.push({
      id: 42,
      start: '2026-10-28',
      end: '2026-10-30',
      place: { label: 'Kyoto, Japan', lat_e2: null },
    });
    expect(base.concepts.map((concept) => concept.on)).toEqual(['2026-10-28', '2026-10-28']);
    expect(base.trips.map((trip) => trip.id)).toEqual([41, 42]);
    const shuffled = structuredClone(base);
    shuffled.finished.reverse();
    shuffled.habits.reverse();
    shuffled.concepts.reverse();
    shuffled.trips.reverse();
    const original = inputKey(SEED_1, normalizeWeek(base));
    expect(inputKey(SEED_1, normalizeWeek(shuffled))).toBe(original);
  });

  it('ignores a trip title', () => {
    const renamed = structuredClone(V.G2_full);
    renamed.trips[0].title = 'PDX!';
    const original = inputKey(SEED_1, normalizeWeek(V.G2_full));
    expect(inputKey(SEED_1, normalizeWeek(renamed))).toBe(original);
  });

  it('moves a concept into only the destination week', () => {
    const weeks = ['2026-10-19', '2026-10-26', '2026-11-02', '2026-11-09'] as const;
    const changed = new Set<string>(['2026-10-26', '2026-11-02']);

    function at(week: string, moved: boolean): ApiWeek {
      if (week === '2026-10-26') {
        if (!moved) return V.G2_full;
        const api = structuredClone(V.G2_full);
        api.concepts = [];
        return api;
      }
      if (moved && week === '2026-11-02') {
        return { week, trips: [], finished: [], habits: [], concepts: [{ id: 7, on: '2026-11-03' }] };
      }
      return { week, trips: [], finished: [], habits: [], concepts: [] };
    }

    for (const week of weeks) {
      const beforeKey = inputKey(SEED_1, normalizeWeek(at(week, false)));
      const afterKey = inputKey(SEED_1, normalizeWeek(at(week, true)));
      if (changed.has(week)) expect(afterKey).withContext(`${week} inputKey`).not.toBe(beforeKey);
      else expect(afterKey).withContext(`${week} inputKey`).toBe(beforeKey);
    }
  });
});
