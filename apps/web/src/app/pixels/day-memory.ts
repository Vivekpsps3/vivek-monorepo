import type { DatedKeepsakes } from './day-page.component';
import { tripDayLabel } from './pixels-model';
import type {
  DayFactsStatus,
  FactKind,
  FinanceJoinStatus,
  PixelDayFacts,
  PixelDayView,
  PixelFact,
  SourceCoverage,
} from './pixels.types';

/** Honest source slot. A failed join is unavailable, never a factual empty. */
export type SlotState = 'loading' | 'empty' | 'absent' | 'expired' | 'unavailable' | 'locked' | 'ready';

export interface MemoryRecord {
  id: string;
  date: string;
  label: string;
  detail: string | null;
  href: string | null;
  action: string;
}

export interface MemorySlot {
  id: string;
  label: string;
  state: SlotState;
  text: string;
  coverage: string | null;
  records: MemoryRecord[];
}

export interface DayMemory {
  slots: MemorySlot[];
}

export function financeReading(status: FinanceJoinStatus, fin: number | null): { state: SlotState; text: string } {
  switch (status) {
    case 'locked':
      return { state: 'locked', text: 'Finance is locked. Unlock to include budget kept.' };
    case 'expired':
      return { state: 'expired', text: 'Finance session expired. Sign in again to include budget kept.' };
    case 'unavailable':
    case 'cancelled':
      return { state: 'unavailable', text: 'Finance is unavailable.' };
    case 'no_plan':
      return { state: 'absent', text: 'Finance has no budget plan.' };
    case 'no_data':
      return { state: 'empty', text: 'Finance has no budget activity in this range.' };
    case 'ready':
      if (fin === 1) return { state: 'ready', text: 'Finance · budget kept' };
      if (fin === 0) return { state: 'ready', text: 'Finance · over budget pace' };
      return { state: 'empty', text: 'Finance · the budget is not in this day.' };
  }
}

/** Short year-stat label. Failures stay distinct from an empty plan. */
export function financeStatLabel(status: FinanceJoinStatus): string {
  const reading = financeReading(status, null);
  if (reading.state === 'unavailable') return 'unavailable';
  if (reading.state === 'expired') return 'expired';
  if (reading.state === 'absent') return 'no plan';
  if (reading.state === 'empty') return 'none';
  if (reading.state === 'locked') return 'locked';
  return '';
}

export function weekFinanceText(status: FinanceJoinStatus, known: boolean, kept: number): string {
  if (status !== 'ready') return financeReading(status, null).text;
  if (!known) return 'Finance · not recorded this week.';
  const noun = kept === 1 ? 'day' : 'days';
  return `Finance · ${kept} ${noun} kept`;
}

export function buildDayMemory(input: {
  day: PixelDayView;
  financeStatus: FinanceJoinStatus;
  facts: PixelDayFacts | null;
  factsStatus: DayFactsStatus;
  shelf?: DatedKeepsakes | null;
}): DayMemory {
  const facts = input.factsStatus === 'ready' ? input.facts : null;
  const coverage = facts?.coverage ?? null;
  const media = factSlot('media', 'Media', 'episode', input.factsStatus, coverage?.media ?? null, facts);
  const travel = travelSlot(input.day, input.factsStatus, coverage?.travel ?? null, facts);
  const shelf = input.shelf;
  if (shelf?.media.status === 'ok') {
    for (const item of shelf.keepsakes) {
      media.records.push({
        id: item.id,
        date: item.on,
        label: item.title,
        detail: item.date_source === 'completed_on' ? `Completed ${item.on} · Keepsake` : `Experience finished ${item.on} · Keepsake`,
        href: item.route,
        action: `Open completion · ${item.title}`,
      });
    }
  }
  if (shelf?.travel.status === 'ok') {
    attachTripKeepsakes(travel, shelf);
  }
  return {
    slots: [
      factSlot('town', 'Town', 'checkin', input.factsStatus, coverage?.town ?? null, facts),
      media,
      travel,
      financeSlot(input.financeStatus, input.day.channels.fin),
      connectorSlot('photos', 'Photos'),
      connectorSlot('notes', 'Notes'),
    ],
  };
}

function financeSlot(status: FinanceJoinStatus, fin: number | null): MemorySlot {
  const reading = financeReading(status, fin);
  return {
    id: 'finance',
    label: 'Finance',
    state: reading.state,
    text: reading.text,
    coverage: null,
    records: [],
  };
}

function connectorSlot(id: string, label: string): MemorySlot {
  return {
    id,
    label,
    state: 'absent',
    text: `${label} are not connected.`,
    coverage: null,
    records: [],
  };
}

function factSlot(
  id: string,
  label: string,
  kind: FactKind,
  status: DayFactsStatus,
  coverage: SourceCoverage | null,
  facts: PixelDayFacts | null,
): MemorySlot {
  const state = sourceState(status, coverage);
  const records = state === 'ready' && facts ? facts.facts.filter(fact => fact.kind === kind).map(recordFrom) : [];
  return {
    id,
    label,
    state: state === 'ready' && records.length === 0 ? 'empty' : state,
    text: slotText(label, kind, state, records.length),
    coverage: coverage?.truncated ? coverageLine(label, coverage) : null,
    records,
  };
}

function travelSlot(
  day: PixelDayView,
  status: DayFactsStatus,
  coverage: SourceCoverage | null,
  facts: PixelDayFacts | null,
): MemorySlot {
  const slot = factSlot('travel', 'Travel', 'trip_span', status, coverage, facts);
  const trip = day.trip;
  if (!trip) return slot;
  const href = `/travel/trips/${trip.id}`;
  slot.records = slot.records.map(record => record.href === href
    ? { ...record, label: `Trip span · ${tripDayLabel(trip, day.date)}` }
    : record);
  return slot;
}

function sourceState(status: DayFactsStatus, coverage: SourceCoverage | null): SlotState {
  if (status === 'idle' || status === 'loading') return 'loading';
  if (status === 'expired') return 'expired';
  if (status === 'unavailable') return 'unavailable';
  if (!coverage || coverage.status === 'unavailable') return 'unavailable';
  if (coverage.status === 'absent') return 'absent';
  return 'ready';
}

function slotText(label: string, kind: FactKind, state: SlotState, count: number): string {
  const source = kind === 'episode' ? 'watched episodes' : kind === 'trip_span' ? 'trip spans' : 'Town check-ins';
  const subject = source[0].toUpperCase() + source.slice(1);
  if (state === 'loading') return `${subject} are loading.`;
  if (state === 'expired') return `Sign in again to load ${source}. The score is unchanged.`;
  if (state === 'unavailable') return `${subject} are unavailable. The score is unchanged.`;
  if (state === 'absent') return `${label} is not set up.`;
  if (count === 0) return `No ${source} on this day.`;
  return `${subject} are available.`;
}

function coverageLine(label: string, coverage: SourceCoverage): string {
  if (coverage.status === 'absent') return `${label} is not set up.`;
  if (coverage.status !== 'ok') return `${label} is unavailable.`;
  const suffix = coverage.truncated ? ', truncated' : '';
  return `${label}: ${coverage.included} of ${coverage.total}${suffix}.`;
}

function recordFrom(fact: PixelFact): MemoryRecord {
  const label = recordLabel(fact);
  const span = fact.spanStart && fact.spanEnd ? `Span ${fact.spanStart} to ${fact.spanEnd}` : null;
  return {
    id: fact.id,
    date: fact.date,
    label,
    detail: span ?? (fact.kind === 'episode' ? `Watched ${fact.date}` : `Checked in ${fact.date}`),
    href: fact.route,
    action: `Open ${label}`,
  };
}

function recordLabel(fact: PixelFact): string {
  const kind = fact.kind === 'checkin' ? 'Town check-in' : fact.kind === 'episode' ? 'Watched episode' : 'Trip span';
  return fact.title ? `${kind} · ${fact.title}` : kind;
}

function attachTripKeepsakes(slot: MemorySlot, shelf: DatedKeepsakes): void {
  const byTrip = new Map([...shelf.planned, ...shelf.ineligible, ...shelf.souvenirs].map(item => [item.route, item]));
  const represented = new Set(slot.records.map(record => record.href));
  slot.records = slot.records.map(record => {
    const item = byTrip.get(record.href ?? '');
    if (!item) return record;
    return { ...record, detail: [record.detail, tripCredit(item)].filter(Boolean).join(' · ') };
  });
  for (const item of shelf.souvenirs) {
    if (represented.has(item.route)) continue;
    slot.records.push({
      id: item.id,
      date: item.credit_date ?? item.span_end,
      label: item.title,
      detail: `Span ${item.span_start} to ${item.span_end} · ${tripCredit(item)}`,
      href: `${item.route}?day=${item.span_end}`,
      action: `Open trip souvenir · ${item.title}`,
    });
  }
}

function tripCredit(item: DatedKeepsakes['souvenirs'][number]): string {
  if (item.credit_date) return `Town credit ${item.credit_date} · Souvenir`;
  return item.mark === 'planned' ? 'Planned · No Town credit' : 'No Town credit';
}
