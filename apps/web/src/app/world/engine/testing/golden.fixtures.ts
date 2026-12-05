import type { Biome } from '../constants';
import type { ApiWeek } from '../types';

export const V: {
  G1_empty: ApiWeek;
  G2_full: ApiWeek;
  G3_overflow: ApiWeek;
  G4_nolatlng: ApiWeek;
} = {
  G1_empty: { week: '2026-10-26', trips: [], finished: [], habits: [], concepts: [] },
  G2_full: {
    week: '2026-10-26',
    trips: [{ id: 41, start: '2026-10-24', end: '2026-10-29', place: { label: 'Portland, Oregon, United States', lat_e2: 4552 } }],
    finished: [{ entry_id: 9, kind: 'book', on: '2026-10-27' }, { entry_id: 3, kind: 'movie', on: '2026-10-27' }],
    habits: [
      { habit_id: 12, style: 'forge', days: ['2026-10-26', '2026-10-27', '2026-10-28', '2026-10-29', '2026-10-30'] },
      { habit_id: 15, style: 'garden', days: ['2026-10-26', '2026-10-28'] },
    ],
    concepts: [{ id: 7, on: '2026-10-28' }],
  },
  G3_overflow: {
    week: '2026-11-02',
    trips: [],
    habits: [],
    concepts: [{ id: 1, on: '2026-11-08' }, { id: 2, on: '2026-11-08' }],
    finished: [
      { entry_id: 5, kind: 'tv', on: '2026-11-08' },
      { entry_id: 6, kind: 'game', on: '2026-11-08' },
      { entry_id: 4, kind: 'book', on: '2026-11-08' },
    ],
  },
  G4_nolatlng: {
    week: '2025-07-07',
    trips: [
      { id: 8, start: '2025-07-08', end: '2025-07-10', place: { label: 'Kyoto, Japan', lat_e2: null } },
      { id: 9, start: '2025-07-10', end: '2025-07-13', place: null },
    ],
    finished: [],
    habits: [],
    concepts: [],
  },
};

export const HASHES = {
  G1_empty: {
    seed1: { inputKey: '4438d297c68fae3c' },
    seed2: { inputKey: '625f91d04ad3344f' },
  },
  G2_full: {
    seed1: { inputKey: '118295419718c153' },
    seed2: { inputKey: '9ca8b7e893d40950' },
  },
  G3_overflow: {
    seed1: { inputKey: '35cd064b21726b31' },
    seed2: { inputKey: '75e16f746893de34' },
  },
  G4_nolatlng: {
    seed1: { inputKey: '2b3d1a0e1faf7e4b' },
    seed2: { inputKey: '59fa2bb4b3236c48' },
  },
};

const meadow: Biome[] = ['meadow', 'meadow', 'meadow', 'meadow', 'meadow', 'meadow', 'meadow'];

export const BANDS: {
  G1_empty: { biomes: Biome[]; lit: boolean[] };
  G2_full: { biomes: Biome[]; lit: boolean[] };
  G3_overflow: { biomes: Biome[]; lit: boolean[] };
  G4_nolatlng: { biomes: Biome[]; lit: boolean[] };
} = {
  G1_empty: {
    biomes: meadow,
    lit: [false, false, false, false, false, false, false],
  },
  G2_full: {
    biomes: ['forest', 'forest', 'forest', 'forest', 'meadow', 'meadow', 'meadow'],
    lit: [true, true, true, true, true, false, false],
  },
  G3_overflow: {
    biomes: meadow,
    lit: [false, false, false, false, false, false, true],
  },
  G4_nolatlng: {
    biomes: ['meadow', 'forest', 'forest', 'forest', 'snow', 'snow', 'snow'],
    lit: [false, true, true, true, true, true, true],
  },
};
