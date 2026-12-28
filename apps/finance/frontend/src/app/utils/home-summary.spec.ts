import type {
Asset,
Subscription,
Transaction
} from '../models/transaction.model';
import { dueSoon,homeAsOfLine,isoAddDays,potentialSweepDuplication } from './home-summary';
import type { Holding } from '../models/transaction.model';

const now = new Date('2026-10-20T19:00:00Z'); // 12:00 PT

function asset(asOf: string): Asset {
  return { id: 1, name: 'Checking', category: 'cash', current_value: 100, as_of_date: asOf } as Asset;
}

describe('home-summary (F14)', () => {

  it('as-of line never says no date', () => {
    const line = homeAsOfLine([asset(''), asset('2026-10-22')], [], [], now);
    expect(line).toBe('Balances Oct 22 · Quote date: none');
    expect(line).not.toContain('No date');
    expect(line).not.toContain('Date unknown');
    expect(line).not.toContain('with no date');
  });

  it('keeps a quote date on the as-of line when holdings are priced', () => {
    const holding = {
      id: 2,
      symbol: 'VOO',
      shares: 1,
      purchase_price: 100,
      current_price: 110,
      price_source: 'live',
      price_as_of: '2026-10-20T19:00:00Z',
    } as Holding;
    const line = homeAsOfLine([asset('2026-10-22')], [], [holding], now);
    expect(line).toContain('Balances Oct 22');
    expect(line).toContain('Quote date');
    expect(line).toMatch(/Prices as of .+ PT/);
  });

  it('dueSoon drops a bill that already posted', () => {
    const sub = {
      id: 1,
      name: 'Music',
      category: 'entertainment',
      amount: 45,
      frequency: 'monthly',
      next_bill_date: '2026-10-20',
      is_active: true,
    } as Subscription;
    const posted = {
      id: 9,
      date: '2026-10-19',
      type: 'expense',
      category: 'entertainment',
      amount: 45,
    } as unknown as Transaction;
    expect(dueSoon('2026-10-19', 14, [posted], [], [sub])).toEqual([]);
  });

  it('isoAddDays crosses the DST change', () => {
    expect(isoAddDays('2026-10-31', 2)).toBe('2026-11-02');
  });

  it('flags cash plus a sweep holding for review without changing totals', () => {
    const cash = { id: 1, name: 'Checking', category: 'cash', current_value: 100, as_of_date: '2026-10-22' } as Asset;
    const sweep = { id: 2, symbol: 'SPAXX', shares: 10, purchase_price: 1 } as Holding;
    const equity = { id: 3, symbol: 'VOO', shares: 1, purchase_price: 100 } as Holding;
    expect(potentialSweepDuplication([cash], [sweep])).toBe(true);
    expect(potentialSweepDuplication([cash], [equity])).toBe(false);
    expect(potentialSweepDuplication([], [sweep])).toBe(false);
  });
});
