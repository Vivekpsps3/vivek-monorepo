import { isCivilDay, type GarageBookV1, type GarageDistanceUnit, type GarageGauge } from './garage-book';
import { formatMillimetres, millimetresFromValue, parseGaugeInput } from './garage-distance';
import { formatGarageCivil, lastReading, todayInVehicleZone } from './garage-readings';
import { isGarageTaskId } from './garage-ids';
import { completedOnce, latestLinkedVisit } from './garage-visits';

export const GARAGE_TASK_NAME_MAX = 80;
export const GARAGE_DEFAULT_LEAD_DAYS = 14;
export const GARAGE_STALE_READING_DAYS = 30;

export type GarageTaskStatus = 'active' | 'paused' | 'archived';
export type GarageTaskRepeat = 'once' | 'repeat';
export type GarageScheduleBand = 'past' | 'due' | 'upcoming' | 'unknown' | 'later';
export type GarageAxisState = 'past' | 'due' | 'upcoming' | 'later' | 'unknown';

export interface GarageTaskRule {
  calendarMonths?: number;
  distanceMillimetres?: number;
  firstDueOn?: string;
  firstDueMillimetres?: number;
  baselineOn?: string;
  baselineMillimetres?: number;
  leadDays: number;
  leadMillimetres: number;
}

export interface GarageTaskSnooze {
  occurrenceKey: string;
  resumeOn: string;
}

export interface GarageTask {
  id: string;
  name: string;
  category: string;
  status: GarageTaskStatus;
  repeat: GarageTaskRepeat;
  rule: GarageTaskRule;
  ruleRevision: number;
  snooze?: GarageTaskSnooze;
}

export interface GarageTaskDraft {
  name: string;
  category: string;
  repeat: GarageTaskRepeat;
  calendarMonths: string;
  distanceValue: string;
  distanceUnit: string;
  firstDueOn: string;
  firstDueValue: string;
  baselineOn: string;
  baselineValue: string;
  leadDays: string;
  leadValue: string;
}

export interface GarageTaskErrors {
  name?: string;
  calendarMonths?: string;
  distanceValue?: string;
  firstDueOn?: string;
  firstDueValue?: string;
  baselineOn?: string;
  baselineValue?: string;
  leadDays?: string;
  leadValue?: string;
  form?: string;
}

export interface GarageScheduleRow {
  taskId: string;
  name: string;
  occurrenceKey: string;
  band: GarageScheduleBand;
  dateState: GarageAxisState;
  distanceState: GarageAxisState;
  dueOn: string | null;
  dueMillimetres: number | null;
  remainingDays: number | null;
  remainingMillimetres: number | null;
  sourceReadingOn: string | null;
  sourceMillimetres: number | null;
  uncertain: string | null;
  whichever: 'date' | 'distance' | 'both' | null;
  deferredUntil: string | null;
  summary: string;
}

const TASK_KEYS = ['id', 'name', 'category', 'status', 'repeat', 'rule', 'ruleRevision'] as const;
const RULE_KEYS = ['leadDays', 'leadMillimetres'] as const;
const RULE_OPTIONAL = [
  'calendarMonths', 'distanceMillimetres', 'firstDueOn', 'firstDueMillimetres',
  'baselineOn', 'baselineMillimetres',
] as const;

export function defaultLeadMillimetres(unit: GarageDistanceUnit): number {
  return unit === 'km' ? 500_000_000 : 300 * 1_609_344;
}

export function emptyTaskDraft(unit: GarageDistanceUnit): GarageTaskDraft {
  return {
    name: '',
    category: 'custom',
    repeat: 'repeat',
    calendarMonths: '',
    distanceValue: '',
    distanceUnit: unit,
    firstDueOn: '',
    firstDueValue: '',
    baselineOn: '',
    baselineValue: '',
    leadDays: String(GARAGE_DEFAULT_LEAD_DAYS),
    leadValue: unit === 'km' ? '500' : '300',
  };
}

export function addCalendarMonths(day: string, months: number): string | null {
  if (!isCivilDay(day) || !Number.isInteger(months)) return null;
  const [year, month, date] = day.split('-').map(Number);
  const target = new Date(Date.UTC(year, month - 1 + months, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  const clamped = Math.min(date, last);
  const iso = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth(), clamped)).toISOString().slice(0, 10);
  return isCivilDay(iso) ? iso : null;
}

export function civilDaysBetween(from: string, to: string): number | null {
  if (!isCivilDay(from) || !isCivilDay(to)) return null;
  const start = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to}T00:00:00Z`);
  return Math.round((end - start) / 86_400_000);
}

export function parseGarageTasks(value: unknown): GarageTask[] | null {
  if (!Array.isArray(value)) return null;
  const tasks: GarageTask[] = [];
  const ids = new Set<string>();
  for (const entry of value) {
    const task = parseGarageTask(entry);
    if (!task || ids.has(task.id)) return null;
    ids.add(task.id);
    tasks.push(task);
  }
  return tasks;
}

export function parseGarageTask(value: unknown): GarageTask | null {
  if (typeof value !== 'object' || value === null) return null;
  const row = value as Record<string, unknown>;
  const keys = Object.keys(row);
  const allowed = row['snooze'] === undefined ? TASK_KEYS : [...TASK_KEYS, 'snooze'];
  if (keys.length !== allowed.length || !allowed.every(key => Object.hasOwn(row, key))) return null;
  if (typeof row['id'] !== 'string' || !isGarageTaskId(row['id'])) return null;
  if (typeof row['name'] !== 'string' || !row['name'].trim() || row['name'].length > GARAGE_TASK_NAME_MAX) return null;
  if (typeof row['category'] !== 'string' || !row['category'].trim() || row['category'].length > 40) return null;
  if (row['status'] !== 'active' && row['status'] !== 'paused' && row['status'] !== 'archived') return null;
  if (row['repeat'] !== 'once' && row['repeat'] !== 'repeat') return null;
  if (!Number.isSafeInteger(row['ruleRevision']) || (row['ruleRevision'] as number) < 1) return null;
  const rule = parseRule(row['rule']);
  if (!rule) return null;
  const task: GarageTask = {
    id: row['id'],
    name: row['name'].trim(),
    category: row['category'].trim(),
    status: row['status'],
    repeat: row['repeat'],
    rule,
    ruleRevision: row['ruleRevision'] as number,
  };
  if (row['snooze'] !== undefined) {
    const snooze = parseSnooze(row['snooze']);
    if (!snooze) return null;
    task.snooze = snooze;
  }
  return task;
}

export function validateTaskDraft(draft: GarageTaskDraft, unit: GarageDistanceUnit): GarageTaskErrors {
  const errors: GarageTaskErrors = {};
  if (!draft.name.trim()) errors.name = 'Enter a reminder name.';
  else if (draft.name.trim().length > GARAGE_TASK_NAME_MAX) errors.name = 'Use 80 characters or fewer.';
  if (draft.calendarMonths.trim()) {
    const months = Number(draft.calendarMonths);
    if (!Number.isInteger(months) || months < 1) errors.calendarMonths = 'Enter a whole number of months.';
  }
  if (draft.distanceValue.trim()) {
    const gauge = parseGaugeInput(draft.distanceValue, draft.distanceUnit || unit);
    if ('error' in gauge) errors.distanceValue = gauge.error;
    else if (gauge.millimetres <= 0) errors.distanceValue = 'Enter a distance greater than zero.';
  }
  if (draft.firstDueOn.trim() && !isCivilDay(draft.firstDueOn.trim())) errors.firstDueOn = 'Enter a real date.';
  if (draft.firstDueValue.trim()) {
    const gauge = parseGaugeInput(draft.firstDueValue, unit);
    if ('error' in gauge) errors.firstDueValue = gauge.error;
  }
  if (draft.baselineOn.trim() && !isCivilDay(draft.baselineOn.trim())) errors.baselineOn = 'Enter a real date.';
  if (draft.baselineValue.trim()) {
    const gauge = parseGaugeInput(draft.baselineValue, unit);
    if ('error' in gauge) errors.baselineValue = gauge.error;
  }
  if (draft.leadDays.trim()) {
    const days = Number(draft.leadDays);
    if (!Number.isInteger(days) || days < 0) errors.leadDays = 'Enter a whole number of days.';
  }
  if (draft.leadValue.trim()) {
    const gauge = parseGaugeInput(draft.leadValue, unit);
    if ('error' in gauge) errors.leadValue = gauge.error;
  }
  return errors;
}

export function draftFromTask(task: GarageTask, unit: GarageDistanceUnit): GarageTaskDraft {
  const draft = emptyTaskDraft(unit);
  draft.name = task.name;
  draft.category = task.category;
  draft.repeat = task.repeat;
  if (task.rule.calendarMonths) draft.calendarMonths = String(task.rule.calendarMonths);
  if (task.rule.distanceMillimetres != null) {
    draft.distanceValue = formatMillimetres(task.rule.distanceMillimetres, unit).replace(/,/g, '');
  }
  if (task.rule.firstDueOn) draft.firstDueOn = task.rule.firstDueOn;
  if (task.rule.firstDueMillimetres != null) {
    draft.firstDueValue = formatMillimetres(task.rule.firstDueMillimetres, unit).replace(/,/g, '');
  }
  if (task.rule.baselineOn) draft.baselineOn = task.rule.baselineOn;
  if (task.rule.baselineMillimetres != null) {
    draft.baselineValue = formatMillimetres(task.rule.baselineMillimetres, unit).replace(/,/g, '');
  }
  draft.leadDays = String(task.rule.leadDays);
  draft.leadValue = formatMillimetres(task.rule.leadMillimetres, unit).replace(/,/g, '');
  return draft;
}

export function occurrenceKeyFor(task: GarageTask): string {
  return `${task.id}:${task.ruleRevision}:${task.rule.baselineOn ?? ''}:${task.rule.firstDueOn ?? ''}:${task.rule.baselineMillimetres ?? ''}:${task.rule.firstDueMillimetres ?? ''}`;
}

export function taskFromDraft(
  id: string,
  draft: GarageTaskDraft,
  unit: GarageDistanceUnit,
  existing?: GarageTask,
): GarageTask | { errors: GarageTaskErrors } {
  const errors = validateTaskDraft(draft, unit);
  if (Object.keys(errors).length) return { errors };
  const rule: GarageTaskRule = {
    leadDays: draft.leadDays.trim() ? Number(draft.leadDays) : GARAGE_DEFAULT_LEAD_DAYS,
    leadMillimetres: draft.leadValue.trim()
      ? millimetresFromValue(draft.leadValue.trim(), unit) ?? defaultLeadMillimetres(unit)
      : defaultLeadMillimetres(unit),
  };
  if (draft.calendarMonths.trim()) rule.calendarMonths = Number(draft.calendarMonths);
  if (draft.distanceValue.trim()) {
    const parsed = parseGaugeInput(draft.distanceValue, draft.distanceUnit || unit);
    if (!('error' in parsed)) rule.distanceMillimetres = parsed.millimetres;
  }
  if (draft.firstDueOn.trim()) rule.firstDueOn = draft.firstDueOn.trim();
  if (draft.firstDueValue.trim()) {
    const parsed = parseGaugeInput(draft.firstDueValue, unit);
    if (!('error' in parsed)) rule.firstDueMillimetres = parsed.millimetres;
  }
  if (draft.baselineOn.trim()) rule.baselineOn = draft.baselineOn.trim();
  if (draft.baselineValue.trim()) {
    const parsed = parseGaugeInput(draft.baselineValue, unit);
    if (!('error' in parsed)) rule.baselineMillimetres = parsed.millimetres;
  }
  const ruleChanged = !existing || JSON.stringify(existing.rule) !== JSON.stringify(rule)
    || existing.repeat !== draft.repeat;
  const task: GarageTask = {
    id,
    name: draft.name.trim(),
    category: draft.category.trim() || 'custom',
    status: existing?.status ?? 'active',
    repeat: draft.repeat,
    rule,
    ruleRevision: existing ? (ruleChanged ? existing.ruleRevision + 1 : existing.ruleRevision) : 1,
  };
  if (existing?.snooze && !ruleChanged) task.snooze = existing.snooze;
  return task;
}

export function deferTask(task: GarageTask, resumeOn: string): GarageTask | { error: string } {
  if (!isCivilDay(resumeOn)) return { error: 'Enter a real resume date.' };
  return { ...task, snooze: { occurrenceKey: occurrenceKeyFor(task), resumeOn } };
}

export function resumeDeferredTask(task: GarageTask): GarageTask {
  const next = { ...task };
  delete next.snooze;
  return next;
}

export function scheduleGarage(book: GarageBookV1, asOf: string, now = new Date()): GarageScheduleRow[] {
  const today = isCivilDay(asOf) ? asOf : todayInVehicleZone(book.vehicle.zone, now);
  const tasks = parseGarageTasks(book.tasks) ?? [];
  const reading = lastReading(book);
  const rows = tasks
    .filter(task => task.status === 'active' && !completedOnce(task, book))
    .map(task => projectTask(book, task, today, reading));
  return rows.sort(compareScheduleRows);
}

export function previewTask(book: GarageBookV1, task: GarageTask, asOf: string): GarageScheduleRow {
  return projectTask(book, task, asOf, lastReading(book));
}

function projectTask(
  book: GarageBookV1,
  task: GarageTask,
  today: string,
  reading: ReturnType<typeof lastReading>,
): GarageScheduleRow {
  const unit = book.vehicle.distanceUnit;
  const occurrenceKey = occurrenceKeyFor(task);
  const snoozed = Boolean(task.snooze && task.snooze.occurrenceKey === occurrenceKey && task.snooze.resumeOn > today);
  const dueOn = nextDueOn(book, task);
  const dueMillimetres = nextDueMillimetres(book, task);
  const remainingDays = dueOn ? civilDaysBetween(today, dueOn) : null;
  const remainingMillimetres = dueMillimetres != null && reading ? dueMillimetres - reading.millimetres : null;
  const dateState = axisFromRemaining(remainingDays, task.rule.leadDays, dueOn != null);
  const distanceState = axisFromRemaining(remainingMillimetres, task.rule.leadMillimetres, dueMillimetres != null && reading != null);
  const stale = reading ? (civilDaysBetween(reading.measuredOn, today) ?? 0) > GARAGE_STALE_READING_DAYS : false;
  const missingInterval = dueOn == null && dueMillimetres == null;
  const unknownDistance = dueMillimetres != null && reading == null;
  let uncertain: string | null = null;
  if (missingInterval) uncertain = 'Needs details';
  else if (unknownDistance) uncertain = 'Add a reading to judge the distance threshold.';
  else if (stale && distanceState !== 'past' && distanceState !== 'due') {
    uncertain = 'The last reading is more than 30 days old.';
  }
  const band = snoozed ? 'later' : bandFor(dateState, distanceState, missingInterval || unknownDistance);
  const dateHit = dateState === 'past' || dateState === 'due';
  const distanceHit = distanceState === 'past' || distanceState === 'due';
  const whichever = dateHit && distanceHit ? 'both' : dateHit ? 'date' : distanceHit ? 'distance' : dueOn && dueMillimetres != null ? 'both' : dueOn ? 'date' : dueMillimetres != null ? 'distance' : null;
  return {
    taskId: task.id,
    name: task.name,
    occurrenceKey,
    band,
    dateState,
    distanceState,
    dueOn,
    dueMillimetres,
    remainingDays,
    remainingMillimetres,
    sourceReadingOn: reading?.measuredOn ?? task.rule.baselineOn ?? null,
    sourceMillimetres: reading?.millimetres ?? task.rule.baselineMillimetres ?? null,
    uncertain,
    whichever,
    deferredUntil: snoozed ? task.snooze!.resumeOn : null,
    summary: summarize(task, unit, dueOn, dueMillimetres, remainingDays, remainingMillimetres, band, uncertain, snoozed ? task.snooze!.resumeOn : null),
  };
}

function nextDueOn(book: GarageBookV1, task: GarageTask): string | null {
  const visit = latestLinkedVisit(book, task);
  if (visit) {
    return task.rule.calendarMonths ? addCalendarMonths(visit.performedOn, task.rule.calendarMonths) : null;
  }
  if (task.rule.firstDueOn && !task.rule.baselineOn) return task.rule.firstDueOn;
  if (task.rule.baselineOn && task.rule.calendarMonths) return addCalendarMonths(task.rule.baselineOn, task.rule.calendarMonths);
  return task.rule.firstDueOn ?? null;
}

function nextDueMillimetres(book: GarageBookV1, task: GarageTask): number | null {
  const visit = latestLinkedVisit(book, task);
  if (visit) {
    if (task.rule.distanceMillimetres == null) return null;
    const reading = visit.readingId ? book.readings.find(item => item.id === visit.readingId) : null;
    return reading ? reading.millimetres + task.rule.distanceMillimetres : null;
  }
  if (task.rule.firstDueMillimetres != null && task.rule.baselineMillimetres == null) return task.rule.firstDueMillimetres;
  if (task.rule.baselineMillimetres != null && task.rule.distanceMillimetres != null) {
    return task.rule.baselineMillimetres + task.rule.distanceMillimetres;
  }
  return task.rule.firstDueMillimetres ?? null;
}

function axisFromRemaining(remaining: number | null, lead: number, known: boolean): GarageAxisState {
  if (!known || remaining == null) return 'unknown';
  if (remaining < 0) return 'past';
  if (remaining === 0) return 'due';
  if (remaining <= lead) return 'upcoming';
  return 'later';
}

function bandFor(dateState: GarageAxisState, distanceState: GarageAxisState, unknown: boolean): GarageScheduleBand {
  const states = [dateState, distanceState];
  if (states.includes('past')) return 'past';
  if (states.includes('due')) return 'due';
  if (states.includes('upcoming')) return 'upcoming';
  if (unknown || states.includes('unknown')) return 'unknown';
  return 'later';
}

function compareScheduleRows(left: GarageScheduleRow, right: GarageScheduleRow): number {
  const order: GarageScheduleBand[] = ['past', 'due', 'upcoming', 'unknown', 'later'];
  const band = order.indexOf(left.band) - order.indexOf(right.band);
  if (band) return band;
  if (left.dueOn && right.dueOn && left.dueOn !== right.dueOn) return left.dueOn < right.dueOn ? -1 : 1;
  if (left.dueOn && !right.dueOn) return -1;
  if (!left.dueOn && right.dueOn) return 1;
  const name = left.name.localeCompare(right.name, undefined, { sensitivity: 'base' });
  return name || left.taskId.localeCompare(right.taskId);
}

function summarize(
  task: GarageTask,
  unit: GarageDistanceUnit,
  dueOn: string | null,
  dueMillimetres: number | null,
  remainingDays: number | null,
  remainingMillimetres: number | null,
  band: GarageScheduleBand,
  uncertain: string | null,
  deferredUntil: string | null,
): string {
  if (uncertain === 'Needs details') return `${task.name} needs a date or distance threshold.`;
  const bits: string[] = [];
  if (dueOn) bits.push(`due ${formatGarageCivil(dueOn)}`);
  if (dueMillimetres != null) bits.push(`at ${formatMillimetres(dueMillimetres, unit)} ${unit}`);
  if (remainingMillimetres != null && remainingMillimetres < 0) {
    bits.push(`${formatMillimetres(-remainingMillimetres, unit)} ${unit} past your target`);
  } else if (remainingMillimetres != null && remainingMillimetres > 0) {
    bits.push(`${formatMillimetres(remainingMillimetres, unit)} ${unit} remaining`);
  }
  if (remainingDays != null && remainingDays < 0) {
    bits.push(`${-remainingDays} days past your target`);
  } else if (remainingDays != null && remainingDays > 0) {
    bits.push(`${remainingDays} days remaining`);
  } else if (band === 'due') {
    bits.push('due now');
  }
  if (deferredUntil) bits.push(`deferred until ${formatGarageCivil(deferredUntil)}`);
  if (uncertain) bits.push(uncertain);
  return `${task.name}: ${bits.join(', ')}.`;
}

function parseRule(value: unknown): GarageTaskRule | null {
  if (typeof value !== 'object' || value === null) return null;
  const row = value as Record<string, unknown>;
  const keys = Object.keys(row);
  if (!RULE_KEYS.every(key => Object.hasOwn(row, key))) return null;
  if (keys.some(key => ![...RULE_KEYS, ...RULE_OPTIONAL].includes(key as typeof RULE_OPTIONAL[number]))) return null;
  if (!Number.isSafeInteger(row['leadDays']) || (row['leadDays'] as number) < 0) return null;
  if (!Number.isSafeInteger(row['leadMillimetres']) || (row['leadMillimetres'] as number) < 0) return null;
  const rule: GarageTaskRule = {
    leadDays: row['leadDays'] as number,
    leadMillimetres: row['leadMillimetres'] as number,
  };
  if (row['calendarMonths'] !== undefined) {
    if (!Number.isSafeInteger(row['calendarMonths']) || (row['calendarMonths'] as number) < 1) return null;
    rule.calendarMonths = row['calendarMonths'] as number;
  }
  if (row['distanceMillimetres'] !== undefined) {
    if (!Number.isSafeInteger(row['distanceMillimetres']) || (row['distanceMillimetres'] as number) < 1) return null;
    rule.distanceMillimetres = row['distanceMillimetres'] as number;
  }
  if (row['firstDueOn'] !== undefined) {
    if (typeof row['firstDueOn'] !== 'string' || !isCivilDay(row['firstDueOn'])) return null;
    rule.firstDueOn = row['firstDueOn'];
  }
  if (row['baselineOn'] !== undefined) {
    if (typeof row['baselineOn'] !== 'string' || !isCivilDay(row['baselineOn'])) return null;
    rule.baselineOn = row['baselineOn'];
  }
  if (row['firstDueMillimetres'] !== undefined) {
    if (!Number.isSafeInteger(row['firstDueMillimetres']) || (row['firstDueMillimetres'] as number) < 0) return null;
    rule.firstDueMillimetres = row['firstDueMillimetres'] as number;
  }
  if (row['baselineMillimetres'] !== undefined) {
    if (!Number.isSafeInteger(row['baselineMillimetres']) || (row['baselineMillimetres'] as number) < 0) return null;
    rule.baselineMillimetres = row['baselineMillimetres'] as number;
  }
  return rule;
}

function parseSnooze(value: unknown): GarageTaskSnooze | null {
  if (typeof value !== 'object' || value === null) return null;
  const row = value as Record<string, unknown>;
  if (Object.keys(row).length !== 2 || typeof row['occurrenceKey'] !== 'string' || typeof row['resumeOn'] !== 'string') return null;
  if (!row['occurrenceKey'] || !isCivilDay(row['resumeOn'])) return null;
  return { occurrenceKey: row['occurrenceKey'], resumeOn: row['resumeOn'] };
}

export function gaugeFromMillimetres(millimetres: number, unit: GarageDistanceUnit): GarageGauge {
  return { value: formatMillimetres(millimetres, unit).replace(/,/g, ''), unit, millimetres };
}
