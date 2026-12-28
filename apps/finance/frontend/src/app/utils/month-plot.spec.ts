import type { Subscription, Transaction } from '../models/transaction.model';
import { monthPlot, monthPlotListedDays, monthPlotMerchants, weekWindow } from './month-plot';

function tx(partial: Partial<Transaction> & Pick<Transaction, 'id' | 'date' | 'amount'>): Transaction {
  return {
    type: 'expense',
    category: 'Food',
    description: 'Harbor Ferry',
    ...partial,
  } as Transaction;
}

describe('monthPlot', () => {
  it('aligns posted inflows and spending to civil dates without inventing a balance', () => {
    const plot = monthPlot('2026-12', [
      tx({ id: 1, date: '2026-12-02', type: 'income', kind: 'income', amount: 2000, description: 'Pay' }),
      tx({ id: 2, date: '2026-12-02', kind: 'purchase', amount: 9.5 }),
      tx({ id: 3, date: '2026-12-03', kind: 'refund', amount: 4 }),
      tx({ id: 4, date: '2026-12-04', kind: 'transfer', amount: 50, description: 'Move' }),
      tx({ id: 5, date: '2026-12-05', kind: 'ambiguous_credit', amount: 12, description: 'Unknown credit' }),
    ], [], [], []);

    expect(plot.days).toHaveSize(31);
    expect(plot.days[1].inflow).toBe(2000);
    expect(plot.days[1].spending).toBe(9.5);
    expect(plot.days[2].spending).toBe(-4);
    expect(plot.days[2].refunds).toBe(4);
    expect(plot.days[3].transfers).toBe(1);
    expect(plot.days[3].inflow).toBe(0);
    expect(plot.days[3].spending).toBe(0);
    expect(plot.days[4].unclassified).toBe(1);
    expect(plot.hasPosted).toBeTrue();
    expect(JSON.stringify(plot)).not.toContain('net worth');
  });

  it('keeps scheduled bills on the same dates and marks the existing match rule', () => {
    const sub = {
      id: 1,
      name: 'Music',
      category: 'entertainment',
      amount: 45,
      frequency: 'monthly',
      next_bill_date: '2026-12-20',
      is_active: true,
    } as Subscription;
    const posted = tx({ id: 9, date: '2026-12-19', amount: 45, category: 'entertainment', description: 'Music' });
    const plot = monthPlot('2026-12', [posted], [], [], [sub]);
    const day = plot.days.find(row => row.date === '2026-12-20');
    expect(day?.scheduled[0].name).toBe('Music');
    expect(day?.scheduled[0].matched).toBeTrue();
    expect(day?.scheduled[0].matchNote).toContain('four days');
    expect(plot.hasScheduled).toBeTrue();
  });

  it('keeps due work visible when the ledger is empty', () => {
    const sub = {
      id: 1,
      name: 'Music',
      category: 'entertainment',
      amount: 45,
      frequency: 'monthly',
      next_bill_date: '2026-12-20',
      is_active: true,
    } as Subscription;
    const plot = monthPlot('2026-12', [], [], [], [sub]);
    expect(plot.hasPosted).toBeFalse();
    expect(plot.days.find(row => row.date === '2026-12-20')?.scheduled[0].matched).toBeFalse();
  });

  it('names merchants that explain the same elapsed days last month', () => {
    const rows = monthPlotMerchants([
      tx({ id: 1, date: '2026-12-02', amount: 20, merchant: 'Harbor Ferry' }),
      tx({ id: 2, date: '2026-11-02', amount: 8, merchant: 'Harbor Ferry' }),
      tx({ id: 3, date: '2026-12-20', amount: 40, merchant: 'Late shop' }),
    ], '2026-12', 14);
    expect(rows[0]).toEqual({ merchant: 'Harbor Ferry', current: 20, prior: 8, delta: 12 });
    expect(rows.some(row => row.merchant === 'Late shop')).toBeFalse();
  });

  it('pages a phone week from the selected day', () => {
    const plot = monthPlot('2026-12', [], [], [], []);
    expect(weekWindow(plot.days, '2026-12-09').map(day => day.date)).toEqual([
      '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14',
    ]);
  });

  it('lists occupied days and the selected day so empty dates stay off the table', () => {
    const plot = monthPlot('2026-12', [
      tx({ id: 1, date: '2026-12-02', amount: 9.5 }),
    ], [], [], []);
    expect(monthPlotListedDays(plot.days, '2026-12-25').map(day => day.date)).toEqual([
      '2026-12-02', '2026-12-25',
    ]);
    expect(monthPlotListedDays(weekWindow(plot.days, '2026-12-09'), '2026-12-09').map(day => day.date)).toEqual([
      '2026-12-09',
    ]);
  });
});
