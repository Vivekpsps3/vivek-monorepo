import type { Asset, Transaction } from '../models/transaction.model';
import { closeMonthGroups, closeMonthItems } from './close-month';

describe('closeMonthItems', () => {
  it('walks unclassified credits, same-description pairs, and stale balances from existing records', () => {
    const credit = {
      id: 4,
      date: '2026-10-05',
      type: 'income',
      category: 'Other',
      amount: 30,
      kind: 'ambiguous_credit',
      merchant: 'Credit',
      description: 'Credit',
    } as Transaction;
    const first = {
      id: 8,
      date: '2026-10-08',
      type: 'expense',
      category: 'food',
      amount: 18,
      description: 'Cafe',
      merchant: 'Cafe',
    } as Transaction;
    const second = { ...first, id: 9 };
    const asset = {
      id: 1,
      name: 'Checking',
      category: 'cash',
      current_value: 100,
      as_of_date: '2026-01-01',
    } as Asset;

    const items = closeMonthItems({
      today: '2026-10-20',
      month: '2026-10',
      transactions: [credit, first, second],
      assets: [asset],
      liabilities: [],
      holdings: [],
      bills: [],
      subscriptions: [],
    });

    expect(items.some(item => item.kind === 'classification' && item.query?.['edit'] === '4')).toBeTrue();
    expect(items.some(item => item.kind === 'duplicate')).toBeTrue();
    expect(items.some(item => item.kind === 'stale-balance' && item.title === 'Checking')).toBeTrue();
    expect(closeMonthGroups(items).map(group => group.kind)).toEqual([
      'classification',
      'duplicate',
      'stale-balance',
    ]);
    expect(items.every(item => item.path.startsWith('/finance/'))).toBeTrue();
  });

  it('returns no walk items when the month has nothing unresolved', () => {
    const items = closeMonthItems({
      today: '2026-10-20',
      month: '2026-10',
      transactions: [{
        id: 1,
        date: '2026-10-02',
        type: 'expense',
        category: 'food',
        amount: 10,
        description: 'Lunch',
      } as Transaction],
      assets: [{
        id: 1,
        name: 'Checking',
        category: 'cash',
        current_value: 100,
        as_of_date: '2026-10-18',
      } as Asset],
      liabilities: [],
      holdings: [],
      bills: [],
      subscriptions: [],
    });
    expect(items).toEqual([]);
  });
});
