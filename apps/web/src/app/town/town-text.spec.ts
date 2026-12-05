import {
  HISTORY_LEGEND,
  addDays,
  apiProblem,
  cadenceLabel,
  eightWeekStarts,
  habitNameError,
  historyFrom,
  labelRange,
  lotChoiceLabel,
  mondayOn,
  normalizedHabitName,
  pendingHint,
} from './town-text';
import type { Habit } from './town.types';

describe('town text', () => {
  it('normalizes names and rejects controls, bidi marks and the wrong length', () => {
    expect(normalizedHabitName('  Read   pages \n')).toBe('Read pages');
    expect(habitNameError('  Read   pages ')).toBeNull();
    expect(habitNameError('a'.repeat(41))).toBe('Use 1 to 40 characters.');
    expect(habitNameError('   ')).toBe('Use 1 to 40 characters.');
    expect(habitNameError('Read\u202Epages')).toBe('Use letters, numbers and punctuation only.');
    expect(habitNameError('bad\u0007name')).toBe('Use letters, numbers and punctuation only.');
    expect(habitNameError('a\u001fb')).toBe('Use letters, numbers and punctuation only.');
    expect(habitNameError('a\u007fb')).toBe('Use letters, numbers and punctuation only.');
    expect(habitNameError('a\u009fb')).toBe('Use letters, numbers and punctuation only.');
    expect(habitNameError('a\u202ab')).toBe('Use letters, numbers and punctuation only.');
    expect(habitNameError('a\u2066b')).toBe('Use letters, numbers and punctuation only.');
    expect(habitNameError('a\u2069b')).toBe('Use letters, numbers and punctuation only.');
    expect(habitNameError('😀'.repeat(40))).toBeNull();
    expect(habitNameError('😀'.repeat(41))).toBe('Use 1 to 40 characters.');
    expect([...normalizedHabitName('é')].length).toBe(1);
  });

  it('keeps rest after a streak, misses after a reset, and stops a bad range', () => {
    const missed = labelRange({
      created: '2026-10-27', today: '2026-10-29', from: '2026-10-25', to: '2026-10-29',
      daily: true, checked: new Set<string>(),
    });
    expect(missed.has('2026-10-25')).toBeFalse();
    expect(missed.has('2026-10-26')).toBeFalse();
    expect(missed.get('2026-10-27')).toEqual({ text: 'missed', kind: 'miss' });
    expect(missed.get('2026-10-28')).toEqual({ text: 'missed', kind: 'miss' });
    expect(missed.get('2026-10-29')).toEqual({ text: 'pending', kind: 'pending' });
    const reset = labelRange({
      created: '2026-10-27', today: '2026-10-31', from: '2026-10-27', to: '2026-10-31',
      daily: true, checked: new Set(['2026-10-27']),
    });
    expect(reset.get('2026-10-27')).toEqual({ text: 'done', kind: 'done' });
    expect(reset.get('2026-10-28')).toEqual({ text: 'rest', kind: 'rest' });
    expect(reset.get('2026-10-29')).toEqual({ text: 'missed', kind: 'miss' });
    expect(reset.get('2026-10-30')).toEqual({ text: 'missed', kind: 'miss' });
    expect(reset.get('2026-10-31')).toEqual({ text: 'pending', kind: 'pending' });
    expect(labelRange({
      created: 'abc', today: '2026-10-29', from: '2026-10-01', to: '2026-10-29',
      daily: true, checked: new Set(['2026-10-01']),
    }).size).toBe(0);
    expect(historyFrom('2020-01-01', '2026-10-29')).toBe(addDays('2026-10-29', -119));
    expect(historyFrom('2026-10-20', '2026-10-29')).toBe('2026-10-20');
    expect(mondayOn('2026-10-29')).toBe('2026-10-26');
    expect(eightWeekStarts('2026-10-29')[0]).toBe(addDays('2026-10-26', -49));
    expect(cadenceLabel(7)).toBe('Every day');
    expect(cadenceLabel(6)).toBe('6× a week');
    expect(pendingHint({ cadence: { per_week: 3, kind: 'weekly', pending: { per_week: 4, effective_from: '2026-11-02' } } } as Habit)).toBe('Now 3× a week · changes to 4× a week from Mon 2 Nov');
    expect(pendingHint({ cadence: { per_week: 7, kind: 'daily', pending: null } } as Habit)).toBe('');
    expect(lotChoiceLabel(0)).toBe('Lot 1 · left end');
    expect(lotChoiceLabel(2)).toBe('Lot 3 · middle left');
    expect(lotChoiceLabel(5)).toBe('Lot 6 · right end');
    expect(lotChoiceLabel(9)).toBe('Lot 10');
    expect(apiProblem({ error: { message: 'Check the highlighted fields.', field_errors: { name: 3, per_week: 'Choose 1 to 7 days.' } } })).toEqual({
      message: 'Check the highlighted fields.',
      fields: { per_week: 'Choose 1 to 7 days.' },
    });
  });

  it('names pending today and keeps the legend words on the same marks', () => {
    const cells = labelRange({
      created: '2026-10-27',
      today: '2026-10-29',
      from: '2026-10-27',
      to: '2026-10-29',
      daily: true,
      checked: new Set(['2026-10-27']),
    });
    expect(cells.get('2026-10-27')).toEqual({ text: 'done', kind: 'done' });
    expect(cells.get('2026-10-28')).toEqual({ text: 'rest', kind: 'rest' });
    expect(cells.get('2026-10-29')).toEqual({ text: 'pending', kind: 'pending' });
    const weekly = labelRange({
      created: '2026-10-27',
      today: '2026-10-29',
      from: '2026-10-27',
      to: '2026-10-29',
      daily: false,
      checked: new Set(['2026-10-28']),
    });
    expect(weekly.get('2026-10-27')).toEqual({ text: '', kind: 'empty' });
    expect(weekly.get('2026-10-28')).toEqual({ text: 'done', kind: 'done' });
    expect(weekly.get('2026-10-29')).toEqual({ text: 'pending', kind: 'pending' });
    expect(HISTORY_LEGEND.map(item => item.text)).toEqual(['done', 'rest', 'missed', 'pending', '']);
  });

});
