import { newGarageBook } from './garage-book';
import { millimetresFromValue } from './garage-distance';
import { newGarageClientId, newGarageMutationId, newGarageTaskId } from './garage-ids';
import { addReading } from './garage-readings';
import { emptyTaskDraft, scheduleGarage, taskFromDraft } from './garage-schedule';
import { applyVisit, emptyVisitDraft, removeVisit, removeVisitItem, undoVisit } from './garage-visits';

const NOW = new Date('2026-12-12T20:00:00Z');

function rotationBook() {
  const id = newGarageClientId();
  let book = newGarageBook(id, newGarageMutationId(), {
    name: 'Blue hatch', distanceUnit: 'mi', zone: 'UTC', currency: 'USD',
  }, '2026-08-31T12:00:00.000Z');
  const added = addReading(book, { measuredOn: '2026-08-31', value: '37000', unit: 'mi' }, new Date('2026-08-31T20:00:00Z'));
  if (!added.ok) throw new Error(JSON.stringify(added.errors));
  book = added.book;
  const draft = emptyTaskDraft('mi');
  draft.name = 'Tire rotation';
  draft.calendarMonths = '6';
  draft.distanceValue = '5000';
  draft.baselineOn = '2026-08-31';
  draft.baselineValue = '37000';
  const task = taskFromDraft(newGarageTaskId(), draft, 'mi');
  if ('errors' in task) throw new Error(JSON.stringify(task.errors));
  const otherDraft = emptyTaskDraft('mi');
  otherDraft.name = 'Cabin filter';
  otherDraft.calendarMonths = '12';
  otherDraft.baselineOn = '2026-08-31';
  const other = taskFromDraft(newGarageTaskId(), otherDraft, 'mi');
  if ('errors' in other) throw new Error(JSON.stringify(other.errors));
  book.tasks = [task, other];
  return { book, task, other };
}

describe('Garage visits', () => {
  it('advances only the selected reminder and restores both targets on undo', () => {
    const { book, task, other } = rotationBook();
    const draft = emptyVisitDraft('UTC', NOW);
    draft.performedOn = '2026-12-12';
    draft.readingValue = '42180';
    draft.taskIds = [task.id];
    const saved = applyVisit(book, draft, NOW);
    expect(saved.ok).toBeTrue();
    if (!saved.ok) return;
    const rows = scheduleGarage(saved.book, '2026-12-12', NOW);
    const rotation = rows.find(row => row.taskId === task.id);
    const cabin = rows.find(row => row.taskId === other.id);
    expect(rotation?.dueOn).toBe('2027-06-12');
    expect(rotation?.dueMillimetres).toBe(millimetresFromValue('47180', 'mi'));
    expect(cabin?.dueOn).toBe('2027-08-31');
    const undone = undoVisit(saved.book, saved.visit.id);
    expect(undone).not.toBeNull();
    const restored = scheduleGarage(undone!, '2026-12-12', NOW).find(row => row.taskId === task.id);
    expect(restored?.dueOn).toBe('2027-02-28');
    expect(restored?.dueMillimetres).toBe(millimetresFromValue('42000', 'mi'));
    expect(undone!.readings.some(reading => reading.measuredOn === '2026-12-12')).toBeFalse();
  });

  it('leaves the distance axis unknown when the visit reading is unknown', () => {
    const { book, task } = rotationBook();
    const draft = emptyVisitDraft('UTC', NOW);
    draft.performedOn = '2026-12-12';
    draft.readingUnknown = true;
    draft.taskIds = [task.id];
    const saved = applyVisit(book, draft, NOW);
    expect(saved.ok).toBeTrue();
    if (!saved.ok) return;
    const row = scheduleGarage(saved.book, '2026-12-12', NOW).find(item => item.taskId === task.id);
    expect(row?.dueOn).toBe('2027-06-12');
    expect(row?.dueMillimetres).toBeNull();
    expect(row?.distanceState).toBe('unknown');
  });

  it('does not let a historical visit supersede a later completion', () => {
    const { book, task } = rotationBook();
    const later = emptyVisitDraft('UTC', NOW);
    later.performedOn = '2026-12-12';
    later.readingValue = '42180';
    later.taskIds = [task.id];
    const first = applyVisit(book, later, NOW);
    expect(first.ok).toBeTrue();
    if (!first.ok) return;
    const earlier = emptyVisitDraft('UTC', NOW);
    earlier.performedOn = '2026-10-01';
    earlier.readingValue = '39000';
    earlier.taskIds = [task.id];
    const second = applyVisit(first.book, earlier, NOW);
    expect(second.ok).toBeTrue();
    if (!second.ok) return;
    const row = scheduleGarage(second.book, '2026-12-12', NOW).find(item => item.taskId === task.id);
    expect(row?.dueOn).toBe('2027-06-12');
    expect(row?.dueMillimetres).toBe(millimetresFromValue('47180', 'mi'));
  });

  it('removes one visit item and restores a later visit after a specific delete', () => {
    const { book, task, other } = rotationBook();
    const first = emptyVisitDraft('UTC', NOW);
    first.performedOn = '2026-12-12';
    first.readingValue = '42180';
    first.taskIds = [task.id, other.id];
    const saved = applyVisit(book, first, NOW);
    expect(saved.ok).toBeTrue();
    if (!saved.ok) return;
    const trimmed = removeVisitItem(saved.book, saved.visit.id, 1);
    expect(trimmed).not.toBeNull();
    expect(trimmed!.visits[0].items.map(item => item.label)).toEqual(['Tire rotation']);
    const later = emptyVisitDraft('UTC', new Date('2026-12-20T20:00:00Z'));
    later.performedOn = '2026-12-20';
    later.readingValue = '43000';
    later.taskIds = [task.id];
    const second = applyVisit(trimmed!, later, new Date('2026-12-20T20:00:00Z'));
    expect(second.ok).toBeTrue();
    if (!second.ok) return;
    const removed = removeVisit(second.book, second.visit.id);
    expect(removed).not.toBeNull();
    const row = scheduleGarage(removed!, '2026-12-20', new Date('2026-12-20T20:00:00Z')).find(item => item.taskId === task.id);
    expect(row?.dueOn).toBe('2027-06-12');
    expect(row?.dueMillimetres).toBe(millimetresFromValue('47180', 'mi'));
  });
});
