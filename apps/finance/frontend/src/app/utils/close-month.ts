import { monthEnd, possiblyOverdueCommitments } from '../crypto/client-finance';
import type {
  Asset,
  FixedExpense,
  Holding,
  Liability,
  Subscription,
  Transaction,
} from '../models/transaction.model';
import {
  assetReviewState,
  balanceReviewState,
  liabilityReviewIntervalDays,
  positionReviewState,
  quoteFreshness,
} from './portfolio.util';

export type CloseMonthKind =
  | 'classification'
  | 'duplicate'
  | 'commitment'
  | 'stale-balance'
  | 'stale-quote';

export interface CloseMonthItem {
  id: string;
  kind: CloseMonthKind;
  title: string;
  detail: string;
  path: string;
  href: string;
  query: Record<string, string> | null;
}

export interface CloseMonthWalk {
  classifications: CloseMonthItem[];
  duplicates: CloseMonthItem[];
  commitments: CloseMonthItem[];
  stale: CloseMonthItem[];
  remaining: number;
}

function rowLabel(tx: Transaction): string {
  return tx.merchant?.trim() || tx.description?.trim() || tx.category || 'Transaction';
}

function duplicateKey(tx: Transaction): string {
  const name = (tx.merchant || tx.description || '').trim().toLocaleLowerCase();
  return `${tx.date}|${tx.amount}|${name}|${tx.bank_account_key || ''}`;
}

function item(
  partial: Omit<CloseMonthItem, 'href'> & { href?: string },
): CloseMonthItem {
  return { ...partial, href: partial.href ?? partial.path };
}

/** Review walk over existing records. Does not write, close, or snapshot a month. */
export function closeMonthItems(input: {
  today: string;
  month: string;
  transactions: readonly Transaction[];
  assets: readonly Asset[];
  liabilities: readonly Liability[];
  holdings: readonly Holding[];
  bills: readonly FixedExpense[];
  subscriptions: readonly Subscription[];
}): CloseMonthItem[] {
  const items: CloseMonthItem[] = [];
  const monthRows = input.transactions.filter(row => row.date.startsWith(`${input.month}-`));

  for (const tx of monthRows) {
    if (tx.kind !== 'ambiguous_credit' && !(tx.reviewed === false && tx.review_reason)) continue;
    items.push(item({
      id: `classification:${tx.id}`,
      kind: 'classification',
      title: rowLabel(tx),
      detail: tx.review_reason || 'Credit type needed. This row stays out of totals until classified.',
      path: '/finance/spending',
      query: { date: tx.date, edit: String(tx.id), month: input.month },
    }));
  }

  const groups = new Map<string, Transaction[]>();
  for (const tx of monthRows) {
    const key = duplicateKey(tx);
    const list = groups.get(key) ?? [];
    list.push(tx);
    groups.set(key, list);
  }
  for (const rows of groups.values()) {
    if (rows.length < 2) continue;
    const first = rows[0];
    items.push(item({
      id: `duplicate:${rows.map(row => row.id).join('-')}`,
      kind: 'duplicate',
      title: rowLabel(first),
      detail: `${rows.length} rows share ${first.date}, the same amount, and the same description. Review them in Activity.`,
      path: '/finance/spending',
      query: { date: first.date, month: input.month },
    }));
  }

  const overdue = possiblyOverdueCommitments(
    input.today,
    [...input.transactions],
    [...input.bills],
    [...input.subscriptions],
  );
  for (const [key, date] of overdue) {
    const [kind, id] = key.split(':');
    const name = kind === 'bill'
      ? input.bills.find(row => String(row.id) === id)?.name
      : input.subscriptions.find(row => String(row.id) === id)?.name;
    items.push(item({
      id: `commitment:${key}`,
      kind: 'commitment',
      title: name || 'Scheduled commitment',
      detail: `No posted payment matched the ${date} occurrence.`,
      path: '/finance/bills',
      query: null,
    }));
  }

  for (const asset of input.assets) {
    const state = assetReviewState(asset, input.today);
    if (state === 'current') continue;
    items.push(item({
      id: `stale-asset:${asset.id}`,
      kind: 'stale-balance',
      title: asset.name,
      detail: state === 'due'
        ? `Balance date ${asset.as_of_date || 'unknown'} is due for review.`
        : 'Balance date is missing or unknown.',
      path: '/finance/have',
      query: null,
    }));
  }
  for (const liability of input.liabilities) {
    const state = balanceReviewState(liability.as_of_date, liabilityReviewIntervalDays(liability), input.today);
    if (state === 'current') continue;
    items.push(item({
      id: `stale-liability:${liability.id}`,
      kind: 'stale-balance',
      title: liability.name,
      detail: state === 'due'
        ? `Balance date ${liability.as_of_date || 'unknown'} is due for review.`
        : 'Balance date is missing or unknown.',
      path: '/finance/have',
      query: null,
    }));
  }
  for (const holding of input.holdings) {
    if (quoteFreshness(holding, input.today) === 'Stale') {
      items.push(item({
        id: `stale-quote:${holding.id}`,
        kind: 'stale-quote',
        title: holding.symbol,
        detail: 'Quote is stale. Refresh prices or review the saved value.',
        path: '/finance/have',
        query: { t: 'holdings' },
      }));
    } else if (positionReviewState(holding, input.today) === 'due') {
      items.push(item({
        id: `stale-position:${holding.id}`,
        kind: 'stale-balance',
        title: holding.symbol,
        detail: 'Position date is due for review.',
        path: '/finance/have',
        query: { t: 'holdings' },
      }));
    }
  }

  return items;
}

export function closeMonthWalk(input: {
  today: string;
  month: string;
  transactions: readonly Transaction[];
  assets: readonly Asset[];
  liabilities: readonly Liability[];
  holdings: readonly Holding[];
  bills: readonly FixedExpense[];
  subscriptions: readonly Subscription[];
}): CloseMonthWalk {
  const items = closeMonthItems(input);
  return {
    classifications: items.filter(row => row.kind === 'classification'),
    duplicates: items.filter(row => row.kind === 'duplicate'),
    commitments: items.filter(row => row.kind === 'commitment'),
    stale: items.filter(row => row.kind === 'stale-balance' || row.kind === 'stale-quote'),
    remaining: items.length,
  };
}

export function closeMonthGroups(items: readonly CloseMonthItem[]): Array<{ kind: CloseMonthKind; label: string; rows: CloseMonthItem[] }> {
  const labels: Record<CloseMonthKind, string> = {
    classification: 'Unresolved classifications',
    duplicate: 'Suspected duplicates',
    commitment: 'Unmatched commitments',
    'stale-balance': 'Stale balances',
    'stale-quote': 'Stale quotes',
  };
  return (Object.keys(labels) as CloseMonthKind[])
    .map(kind => ({ kind, label: labels[kind], rows: items.filter(item => item.kind === kind) }))
    .filter(group => group.rows.length > 0);
}

export function closeMonthWindowLabel(month: string, today: string): string {
  const end = monthEnd(month);
  const through = today < end ? today : end;
  return `${month}-01 through ${through}`;
}

export function closeMonthCoverageNote(): string {
  return 'A dated balance snapshot waits until recovery can store one. This walk does not invent a net-worth series or rewrite the ledger.';
}
