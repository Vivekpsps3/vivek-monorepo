import { isCivilDay, type GarageBookV1 } from './garage-book';
import { addReading, todayInVehicleZone } from './garage-readings';
import { isGarageReadingId, isGarageTaskId, isGarageVisitId, newGarageVisitId } from './garage-ids';
import type { GarageTask } from './garage-schedule';

export const GARAGE_VISIT_NOTE_MAX = 2000;
export const GARAGE_VISIT_LABEL_MAX = 80;

export interface GarageVisitItem {
  taskId?: string;
  label: string;
}

export interface GarageVisit {
  id: string;
  performedOn: string;
  sequence: number;
  items: GarageVisitItem[];
  readingId?: string;
  shop?: string;
  invoice?: string;
  amountMinor?: number;
  currency?: string;
  kind?: 'shop' | 'diy';
  note?: string;
}

export interface GarageVisitDraft {
  performedOn: string;
  readingValue: string;
  readingUnknown: boolean;
  taskIds: string[];
  customLabel: string;
  shop: string;
  invoice: string;
  amount: string;
  kind: 'shop' | 'diy';
  note: string;
}

export interface GarageVisitErrors {
  performedOn?: string;
  readingValue?: string;
  items?: string;
  amount?: string;
  note?: string;
  form?: string;
}

const VISIT_REQUIRED = ['id', 'performedOn', 'sequence', 'items'] as const;
const VISIT_OPTIONAL = ['readingId', 'shop', 'invoice', 'amountMinor', 'currency', 'kind', 'note'] as const;

export function emptyVisitDraft(zone: string, now = new Date()): GarageVisitDraft {
  return {
    performedOn: todayInVehicleZone(zone, now),
    readingValue: '',
    readingUnknown: false,
    taskIds: [],
    customLabel: '',
    shop: '',
    invoice: '',
    amount: '',
    kind: 'shop',
    note: '',
  };
}

export function parseGarageVisits(value: unknown): GarageVisit[] | null {
  if (!Array.isArray(value)) return null;
  const visits: GarageVisit[] = [];
  const ids = new Set<string>();
  for (const entry of value) {
    const visit = parseGarageVisit(entry);
    if (!visit || ids.has(visit.id)) return null;
    ids.add(visit.id);
    visits.push(visit);
  }
  return visits;
}

export function parseGarageVisit(value: unknown): GarageVisit | null {
  if (typeof value !== 'object' || value === null) return null;
  const row = value as Record<string, unknown>;
  const keys = Object.keys(row);
  if (!VISIT_REQUIRED.every(key => Object.hasOwn(row, key))) return null;
  if (keys.some(key => ![...VISIT_REQUIRED, ...VISIT_OPTIONAL].includes(key as typeof VISIT_OPTIONAL[number]))) return null;
  if (typeof row['id'] !== 'string' || !isGarageVisitId(row['id'])) return null;
  if (typeof row['performedOn'] !== 'string' || !isCivilDay(row['performedOn'])) return null;
  if (!Number.isSafeInteger(row['sequence']) || (row['sequence'] as number) < 1) return null;
  const items = parseItems(row['items']);
  if (!items) return null;
  const visit: GarageVisit = {
    id: row['id'],
    performedOn: row['performedOn'],
    sequence: row['sequence'] as number,
    items,
  };
  if (row['readingId'] !== undefined) {
    if (typeof row['readingId'] !== 'string' || !isGarageReadingId(row['readingId'])) return null;
    visit.readingId = row['readingId'];
  }
  if (row['shop'] !== undefined) {
    if (typeof row['shop'] !== 'string' || !row['shop'].trim() || row['shop'].length > 80) return null;
    visit.shop = row['shop'].trim();
  }
  if (row['invoice'] !== undefined) {
    if (typeof row['invoice'] !== 'string' || !row['invoice'].trim() || row['invoice'].length > 80) return null;
    visit.invoice = row['invoice'].trim();
  }
  if (row['amountMinor'] !== undefined) {
    if (!Number.isSafeInteger(row['amountMinor']) || (row['amountMinor'] as number) < 0) return null;
    visit.amountMinor = row['amountMinor'] as number;
  }
  if (row['currency'] !== undefined) {
    if (typeof row['currency'] !== 'string' || !/^[A-Z]{3}$/.test(row['currency'])) return null;
    visit.currency = row['currency'];
  }
  if (row['kind'] !== undefined) {
    if (row['kind'] !== 'shop' && row['kind'] !== 'diy') return null;
    visit.kind = row['kind'];
  }
  if (row['note'] !== undefined) {
    if (typeof row['note'] !== 'string' || row['note'].length > GARAGE_VISIT_NOTE_MAX) return null;
    visit.note = row['note'];
  }
  return visit;
}

export function orderedVisits(book: GarageBookV1): GarageVisit[] {
  return [...(parseGarageVisits(book.visits) ?? [])].sort((left, right) => {
    if (left.performedOn !== right.performedOn) return left.performedOn < right.performedOn ? -1 : 1;
    if (left.sequence !== right.sequence) return left.sequence - right.sequence;
    return left.id.localeCompare(right.id);
  });
}

export function latestLinkedVisit(book: GarageBookV1, task: GarageTask): GarageVisit | null {
  const visits = orderedVisits(book).filter(visit => visit.items.some(item => item.taskId === task.id));
  const eligible = task.rule.baselineOn
    ? visits.filter(visit => visit.performedOn >= task.rule.baselineOn!)
    : visits;
  return eligible.length ? eligible[eligible.length - 1] : null;
}

export function likelyDuplicateVisit(book: GarageBookV1, draft: GarageVisitDraft): GarageVisit | null {
  const labels = selectedLabels(book, draft);
  return orderedVisits(book).find(visit =>
    visit.performedOn === draft.performedOn.trim()
    && visit.items.some(item => labels.includes(item.label)),
  ) ?? null;
}

export function applyVisit(
  book: GarageBookV1,
  draft: GarageVisitDraft,
  now = new Date(),
  ids?: { visitId?: string; readingId?: string },
): { ok: true; book: GarageBookV1; visit: GarageVisit } | { ok: false; errors: GarageVisitErrors } {
  const errors = validateVisitDraft(book, draft, now);
  if (Object.keys(errors).length) return { ok: false, errors };
  let next: GarageBookV1 = { ...book, readings: [...book.readings], tasks: [...book.tasks], visits: [...book.visits] };
  let readingId: string | undefined;
  if (!draft.readingUnknown) {
    const added = addReading(next, {
      measuredOn: draft.performedOn.trim(),
      value: draft.readingValue.trim(),
      unit: book.vehicle.distanceUnit,
    }, now, ids?.readingId ? { readingId: ids.readingId } : undefined);
    if (!added.ok) return { ok: false, errors: { readingValue: added.errors.value ?? added.errors.measuredOn ?? added.errors.form } };
    next = added.book;
    const reading = next.readings[next.readings.length - 1];
    readingId = reading.id;
    next.readings = next.readings.map(item => item.id === readingId ? { ...item, visitId: ids?.visitId ?? 'pending' } : item);
  }
  const visitId = ids?.visitId ?? newGarageVisitId();
  if (readingId) {
    next.readings = next.readings.map(item => item.id === readingId ? { ...item, visitId } : item);
  }
  const visit: GarageVisit = {
    id: visitId,
    performedOn: draft.performedOn.trim(),
    sequence: nextSequence(next, draft.performedOn.trim()),
    items: selectedItems(book, draft),
    kind: draft.kind,
  };
  if (readingId) visit.readingId = readingId;
  if (draft.shop.trim()) visit.shop = draft.shop.trim();
  if (draft.invoice.trim()) visit.invoice = draft.invoice.trim();
  if (draft.amount.trim()) {
    const minor = amountMinor(draft.amount.trim());
    if (minor == null) return { ok: false, errors: { amount: 'Enter an amount with up to two decimal places.' } };
    visit.amountMinor = minor;
    visit.currency = book.vehicle.currency;
  }
  if (draft.note.trim()) visit.note = draft.note.trim();
  next.visits = [...(parseGarageVisits(next.visits) ?? []), visit];
  next.tasks = next.tasks.map(task => draft.taskIds.includes(task.id) && task.repeat === 'once'
    ? { ...task, status: 'archived' as const }
    : task);
  return { ok: true, book: next, visit };
}

export function undoVisit(book: GarageBookV1, visitId: string): GarageBookV1 | null {
  const latest = orderedVisits(book).at(-1);
  if (!latest || latest.id !== visitId) return null;
  return removeVisit(book, visitId);
}

export function removeVisit(book: GarageBookV1, visitId: string): GarageBookV1 | null {
  const visits = parseGarageVisits(book.visits);
  if (!visits) return null;
  const visit = visits.find(item => item.id === visitId);
  if (!visit) return null;
  const remaining = visits.filter(item => item.id !== visitId);
  return {
    ...book,
    visits: remaining,
    readings: visit.readingId ? book.readings.filter(reading => reading.id !== visit.readingId) : book.readings,
    tasks: restoreOnceTasks(book.tasks, visit, remaining),
  };
}

export function removeVisitItem(book: GarageBookV1, visitId: string, itemIndex: number): GarageBookV1 | null {
  const visits = parseGarageVisits(book.visits);
  if (!visits) return null;
  const visit = visits.find(item => item.id === visitId);
  if (!visit || itemIndex < 0 || itemIndex >= visit.items.length) return null;
  if (visit.items.length === 1) return removeVisit(book, visitId);
  const removed = visit.items[itemIndex];
  const nextVisit: GarageVisit = { ...visit, items: visit.items.filter((_, index) => index !== itemIndex) };
  const remaining = visits.map(item => item.id === visitId ? nextVisit : item);
  return {
    ...book,
    visits: remaining,
    tasks: restoreOnceTasks(book.tasks, { ...visit, items: [removed] }, remaining),
  };
}

export function visitRemovalPreview(book: GarageBookV1, visitId: string): string[] {
  const visit = orderedVisits(book).find(item => item.id === visitId);
  if (!visit) return [];
  const lines = visit.items.map(item => item.label);
  if (visit.readingId) lines.push('The visit reading leaves with this record.');
  return lines;
}

function restoreOnceTasks(
  tasks: GarageBookV1['tasks'],
  visit: GarageVisit,
  remaining: GarageVisit[],
): GarageBookV1['tasks'] {
  return tasks.map(task => {
    if (task.repeat !== 'once' || task.status !== 'archived') return task;
    if (!visit.items.some(item => item.taskId === task.id)) return task;
    if (remaining.some(item => item.items.some(entry => entry.taskId === task.id))) return task;
    return { ...task, status: 'active' as const };
  });
}

function validateVisitDraft(book: GarageBookV1, draft: GarageVisitDraft, now: Date): GarageVisitErrors {
  const errors: GarageVisitErrors = {};
  if (!isCivilDay(draft.performedOn.trim())) errors.performedOn = 'Enter a real date.';
  else if (draft.performedOn.trim() > todayInVehicleZone(book.vehicle.zone, now)) {
    errors.performedOn = 'A visit cannot be later than today in this vehicle’s time zone.';
  }
  if (!draft.readingUnknown && !draft.readingValue.trim()) {
    errors.readingValue = 'Enter the visit reading, or mark the reading unknown.';
  }
  if (!draft.taskIds.length && !draft.customLabel.trim()) {
    errors.items = 'Select at least one reminder or enter custom work.';
  }
  if (draft.customLabel.trim().length > GARAGE_VISIT_LABEL_MAX) errors.items = 'Use 80 characters or fewer.';
  if (draft.amount.trim() && amountMinor(draft.amount.trim()) == null) errors.amount = 'Enter an amount with up to two decimal places.';
  if (draft.note.length > GARAGE_VISIT_NOTE_MAX) errors.note = 'Use 2,000 characters or fewer.';
  if (draft.taskIds.some(id => !book.tasks.some(task => task.id === id))) errors.items = 'That reminder is not in this vehicle book.';
  return errors;
}

function selectedItems(book: GarageBookV1, draft: GarageVisitDraft): GarageVisitItem[] {
  const items: GarageVisitItem[] = draft.taskIds.map(id => {
    const task = book.tasks.find(item => item.id === id);
    return { taskId: id, label: task?.name ?? 'Reminder' };
  });
  if (draft.customLabel.trim()) items.push({ label: draft.customLabel.trim() });
  return items;
}

function selectedLabels(book: GarageBookV1, draft: GarageVisitDraft): string[] {
  return selectedItems(book, draft).map(item => item.label);
}

function nextSequence(book: GarageBookV1, day: string): number {
  return orderedVisits(book).filter(visit => visit.performedOn === day).reduce((max, visit) => Math.max(max, visit.sequence), 0) + 1;
}

function amountMinor(raw: string): number | null {
  if (!/^(?:0|[1-9]\d{0,8})(?:\.\d{1,2})?$/.test(raw)) return null;
  const [whole, frac = ''] = raw.split('.');
  return Number(whole) * 100 + Number((frac + '00').slice(0, 2));
}

function parseItems(value: unknown): GarageVisitItem[] | null {
  if (!Array.isArray(value) || !value.length) return null;
  const items: GarageVisitItem[] = [];
  const taskIds = new Set<string>();
  for (const entry of value) {
    if (typeof entry !== 'object' || entry === null) return null;
    const row = entry as Record<string, unknown>;
    const keys = Object.keys(row);
    if (!Object.hasOwn(row, 'label') || keys.some(key => key !== 'label' && key !== 'taskId')) return null;
    if (typeof row['label'] !== 'string' || !row['label'].trim() || row['label'].length > GARAGE_VISIT_LABEL_MAX) return null;
    const item: GarageVisitItem = { label: row['label'].trim() };
    if (row['taskId'] !== undefined) {
      if (typeof row['taskId'] !== 'string' || !isGarageTaskId(row['taskId']) || taskIds.has(row['taskId'])) return null;
      taskIds.add(row['taskId']);
      item.taskId = row['taskId'];
    }
    items.push(item);
  }
  return items;
}

export function completedOnce(task: GarageTask, book: GarageBookV1): boolean {
  return task.repeat === 'once' && latestLinkedVisit(book, task) != null;
}
