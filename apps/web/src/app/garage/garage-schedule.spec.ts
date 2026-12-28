import { newGarageBook } from './garage-book';
import { millimetresFromValue } from './garage-distance';
import { newGarageClientId, newGarageMutationId, newGarageTaskId } from './garage-ids';
import { addReading } from './garage-readings';
import {
  addCalendarMonths,
  emptyTaskDraft,
  previewTask,
  scheduleGarage,
  taskFromDraft,
  type GarageTask,
} from './garage-schedule';

const NOW = new Date('2026-12-12T20:00:00Z');

function bookWithReading(day: string, value: string) {
  const id = newGarageClientId();
  const book = newGarageBook(id, newGarageMutationId(), {
    name: 'Blue hatch', distanceUnit: 'mi', zone: 'UTC', currency: 'USD',
  }, '2026-08-31T12:00:00.000Z');
  const added = addReading(book, { measuredOn: day, value, unit: 'mi' }, new Date(`${day}T20:00:00Z`));
  if (!added.ok) throw new Error(JSON.stringify(added.errors));
  return added.book;
}

function rotationTask(): GarageTask {
  const draft = emptyTaskDraft('mi');
  draft.name = 'Tire rotation';
  draft.calendarMonths = '6';
  draft.distanceValue = '5000';
  draft.baselineOn = '2026-08-31';
  draft.baselineValue = '37000';
  const task = taskFromDraft(newGarageTaskId(), draft, 'mi');
  if ('errors' in task) throw new Error(JSON.stringify(task.errors));
  return task;
}

describe('Garage schedule', () => {
  it('clamps 31 August plus six months to 28 February', () => {
    expect(addCalendarMonths('2026-08-31', 6)).toBe('2027-02-28');
    expect(addCalendarMonths('2024-01-31', 1)).toBe('2024-02-29');
  });

  it('projects the owner-entered six-month or 5,000 mile rotation', () => {
    const book = bookWithReading('2026-08-31', '37000');
    const task = rotationTask();
    book.tasks = [task];
    const preview = previewTask(book, task, '2026-08-31');
    expect(preview.dueOn).toBe('2027-02-28');
    expect(preview.dueMillimetres).toBe((millimetresFromValue('42000', 'mi')));
    const crossed = bookWithReading('2026-12-12', '42180');
    crossed.tasks = [task];
    const row = scheduleGarage(crossed, '2026-12-12', NOW)[0];
    expect(row.band).toBe('past');
    expect(row.summary).toContain('180 mi past your target');
  });

  it('keeps incomplete reminders under Needs details without inventing a baseline', () => {
    const book = bookWithReading('2026-12-12', '12000');
    const draft = emptyTaskDraft('mi');
    draft.name = 'Inspection';
    const task = taskFromDraft(newGarageTaskId(), draft, 'mi');
    if ('errors' in task) throw new Error(JSON.stringify(task.errors));
    book.tasks = [task];
    const row = scheduleGarage(book, '2026-12-12', NOW)[0];
    expect(row.band).toBe('unknown');
    expect(row.uncertain).toBe('Needs details');
    expect(row.dueOn).toBeNull();
    expect(row.dueMillimetres).toBeNull();
  });

  it('treats equality as due and a paused reminder as hidden', () => {
    const book = bookWithReading('2027-02-28', '42000');
    const task = rotationTask();
    book.tasks = [task];
    expect(scheduleGarage(book, '2027-02-28', NOW)[0].band).toBe('due');
    task.status = 'paused';
    expect(scheduleGarage(book, '2027-02-28', NOW)).toEqual([]);
  });

  it('keeps a known crossing visible when the last reading is stale', () => {
    const book = bookWithReading('2026-08-31', '42180');
    book.tasks = [rotationTask()];
    const row = scheduleGarage(book, '2026-12-12', NOW)[0];
    expect(row.band).toBe('past');
    expect(row.summary).toContain('180 mi past your target');
  });

  it('marks unknown mileage without hiding a known date threshold', () => {
    const id = newGarageClientId();
    const book = newGarageBook(id, newGarageMutationId(), {
      name: 'Blue hatch', distanceUnit: 'mi', zone: 'UTC', currency: 'USD',
    }, '2026-08-31T12:00:00.000Z');
    const draft = emptyTaskDraft('mi');
    draft.name = 'Inspection';
    draft.firstDueOn = '2026-12-01';
    draft.distanceValue = '5000';
    draft.baselineValue = '37000';
    const task = taskFromDraft(newGarageTaskId(), draft, 'mi');
    if ('errors' in task) throw new Error(JSON.stringify(task.errors));
    book.tasks = [task];
    const row = scheduleGarage(book, '2026-12-12', NOW)[0];
    expect(row.dateState).toBe('past');
    expect(row.distanceState).toBe('unknown');
    expect(row.uncertain).toBe('Add a reading to judge the distance threshold.');
    expect(row.band).toBe('past');
  });

  it('defers only the current occurrence and expires on the resume day', () => {
    const book = bookWithReading('2026-12-12', '42180');
    const task = rotationTask();
    task.snooze = { occurrenceKey: `${task.id}:${task.ruleRevision}:${task.rule.baselineOn}::${task.rule.baselineMillimetres}:`, resumeOn: '2026-12-20' };
    book.tasks = [task];
    expect(scheduleGarage(book, '2026-12-12', NOW)[0].band).toBe('later');
    expect(scheduleGarage(book, '2026-12-12', NOW)[0].deferredUntil).toBe('2026-12-20');
    expect(scheduleGarage(book, '2026-12-20', NOW)[0].band).toBe('past');
    task.ruleRevision = 2;
    expect(scheduleGarage(book, '2026-12-12', NOW)[0].band).toBe('past');
  });

  it('uses vehicle-zone today and reports simultaneous date and distance triggers', () => {
    const book = bookWithReading('2027-02-28', '42000');
    book.vehicle.zone = 'America/Los_Angeles';
    book.tasks = [rotationTask()];
    const row = scheduleGarage(book, '2027-02-28', new Date('2027-03-01T07:30:00Z'))[0];
    expect(row.band).toBe('due');
    expect(row.whichever).toBe('both');
  });

  it('projects a kilometre interval from millimetres without changing the stored unit', () => {
    const book = bookWithReading('2026-08-31', '37000');
    book.vehicle.distanceUnit = 'km';
    const draft = emptyTaskDraft('km');
    draft.name = 'Service';
    draft.distanceValue = '8000';
    draft.baselineValue = '60000';
    const task = taskFromDraft(newGarageTaskId(), draft, 'km');
    if ('errors' in task) throw new Error(JSON.stringify(task.errors));
    book.tasks = [task];
    const row = previewTask(book, task, '2026-08-31');
    expect(row.dueMillimetres).toBe(millimetresFromValue('68000', 'km'));
  });
});
