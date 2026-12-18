import { isNarrow, prefersReducedMotion, readTablePref, trimCashflowRange, writeTablePref } from './chart-options';

describe('chart-options (F11)', () => {
  it('uses the inclusive 640px breakpoint and the motion preference independently', () => {
    let width = 640;
    let reduce = false;
    spyOn(window, 'matchMedia').and.callFake(query => ({
      matches: query === '(max-width: 640px)' ? width <= 640 : query === '(prefers-reduced-motion: reduce)' && reduce,
    }) as MediaQueryList);
    expect(isNarrow()).toBeTrue();
    expect(prefersReducedMotion()).toBeFalse();
    width = 641;
    reduce = true;
    expect(isNarrow()).toBeFalse();
    expect(prefersReducedMotion()).toBeTrue();
  });

  it('handles a missing matchMedia', () => {
    const original = window.matchMedia;
    try {
      Reflect.deleteProperty(window, 'matchMedia');
      expect(isNarrow()).toBeFalse();
      expect(prefersReducedMotion()).toBeFalse();
    } finally {
      window.matchMedia = original;
    }
  });

  it('trimCashflowRange drops leading empties, keeps inner empties', () => {
    const rows = [
      { month: '2026-01', income: 0, expense: 0 },
      { month: '2026-02', income: 0, expense: 0 },
      { month: '2026-03', income: 10, expense: 0 },
      { month: '2026-04', income: 0, expense: 0 },
      { month: '2026-05', income: 0, expense: 5 },
    ];
    expect(trimCashflowRange(rows).map(row => row.month)).toEqual(['2026-03', '2026-04', '2026-05']);
  });

  it('table prefs round-trip through localStorage', () => {
    writeTablePref('cashflow', true);
    expect(localStorage.getItem('finance.chartTable.cashflow')).toBe('1');
    expect(readTablePref('cashflow', false)).toBe(true);
    writeTablePref('cashflow', false);
    expect(readTablePref('cashflow', true)).toBe(false);
    localStorage.removeItem('finance.chartTable.cashflow');
    expect(readTablePref('cashflow', true)).toBe(true);
  });

});
