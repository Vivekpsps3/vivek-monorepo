export interface MemoryOverlap {
  trip_id: number;
  title: string;
  span_text: string;
}

export interface TripMemory {
  id: string;
  trip_id: number;
  title: string;
  status: string;
  mark: string;
  mark_label: string;
  span_start: string;
  span_end: string;
  span_days: number;
  span_text: string;
  destinations: string[];
  credit_date: string | null;
  credit_eligible: boolean;
  credit_text: string;
  pixels_text: string;
  world_text: string;
  logged_on: string | null;
  logged_text: string;
  overlaps: MemoryOverlap[];
  overlap_text: string;
  route: string;
}

export interface MemoryDifference {
  id: string;
  text: string;
}

export interface MemoryList {
  source: string;
  zone: string;
  cap: number;
  total: number;
  included: number;
  truncated: boolean;
  notice: string;
  differences: MemoryDifference[];
  memories: TripMemory[];
}

export interface MemoryDraft {
  tripId: number | null;
  start: string;
  end: string;
  note: string;
}

export function browserZone(zone?: string | null): string;

export function acceptMemoryLoad(input: {
  epoch: number;
  currentEpoch: number;
  sessionActive: boolean;
}): boolean;

export function settleMemoryWrite(input: {
  epoch: number;
  currentEpoch: number;
  sessionActive: boolean;
  tripId: number;
  editingTripId: number | null;
  start: string;
  end: string;
  sentStart: string;
  sentEnd: string;
}): "drop" | "reload" | "apply";

export function clearMemoryDraft(): MemoryDraft;

export function civilDay(iso?: string | null): string;

export function memoryDates(memory: Partial<TripMemory> | null | undefined): string;

export function memoryPlace(memory: Partial<TripMemory> | null | undefined): string;

export function memoryCredit(memory: Partial<TripMemory> | null | undefined): string;

export function memoryLoggedDay(memory: Partial<TripMemory> | null | undefined): string;

export function memoryYears(
  memories: readonly Partial<TripMemory>[] | null | undefined,
): number[];
export function memoriesInYear(
  memories: readonly Partial<TripMemory>[] | null | undefined,
  year: number,
): Partial<TripMemory>[];
export function repeatPlaces(
  memories: readonly Partial<TripMemory>[] | null | undefined,
): { label: string; count: number }[];

export function memoryOverlapNames(memory: Partial<TripMemory> | null | undefined): string;

export interface MemoryVisitDay {
  iso: string;
  label: string;
  href: string;
}

export interface ReturnPostcard {
  title: string;
  dates: string;
  place: string;
  credit: string;
  days: MemoryVisitDay[];
}

export function pixelsDayHref(iso?: string | null): string;

export function memoryVisitDays(
  memory: Partial<TripMemory> | null | undefined,
): MemoryVisitDay[];

export function toggleCompareIds(
  selected: readonly number[] | null | undefined,
  tripId: number,
): number[];

export function compareVisits(
  memories: readonly Partial<TripMemory>[] | null | undefined,
  selected: readonly number[] | null | undefined,
): { left: Partial<TripMemory>; right: Partial<TripMemory> } | null;

export function returnPostcard(
  memory: Partial<TripMemory> | null | undefined,
): ReturnPostcard | null;
