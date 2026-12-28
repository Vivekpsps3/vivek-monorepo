import { formatDate } from '@vivek/browser';
import {
  computeCashflowSummary,
  matchScheduledExpenses,
  monthEnd,
  transactionEffects,
} from '../crypto/client-finance';
import type {
  CashflowSummary,
  FixedExpense,
  JobIncome,
  Subscription,
  Transaction,
} from '../models/transaction.model';
import { spendingGroupLabel } from './spending-filter.util';

export interface MonthPlotPosted {
  id: number;
  name: string;
  kindLabel: string;
  amount: number;
  income: number;
  spending: number;
}

export interface MonthPlotScheduled {
  key: string;
  name: string;
  amount: number;
  direction: 'in' | 'out';
  matched: boolean;
  matchNote: string;
  postedDate: string | null;
  postedAmount: number | null;
}

export interface MonthPlotDay {
  date: string;
  day: number;
  inflow: number;
  spending: number;
  refunds: number;
  transfers: number;
  unclassified: number;
  posted: MonthPlotPosted[];
  scheduled: MonthPlotScheduled[];
}

export interface MonthPlot {
  month: string;
  days: MonthPlotDay[];
  maxAbs: number;
  hasPosted: boolean;
  hasScheduled: boolean;
}

function kindLabel(tx: Transaction): string {
  switch (tx.kind) {
    case 'purchase': return 'Purchase';
    case 'refund': return 'Refund';
    case 'income': return 'Income';
    case 'payment': return 'Payment';
    case 'transfer': return 'Transfer';
    case 'ambiguous_credit': return 'Unclassified credit';
    default: return tx.type === 'income' ? 'Income' : 'Purchase';
  }
}

function rowName(tx: Transaction): string {
  return tx.merchant?.trim() || tx.description?.trim() || tx.category || 'Activity';
}

function daysInMonth(month: string): string[] {
  const end = monthEnd(month);
  const last = Number(end.slice(8));
  return Array.from({ length: last }, (_, index) => `${month}-${String(index + 1).padStart(2, '0')}`);
}

function occurrenceKey(date: string, name: string, amount: number): string {
  return `${date}|${name}|${amount}`;
}

/**
 * Date-aligned view of the current month. Posted figures use the existing
 * ledger effects. Scheduled figures reuse the cashflow summary. This never
 * derives a balance from flows.
 */
export function monthPlot(
  month: string,
  transactions: readonly Transaction[],
  jobIncomes: readonly JobIncome[],
  fixedExpenses: readonly FixedExpense[],
  subscriptions: readonly Subscription[],
  cashflow?: CashflowSummary | null,
): MonthPlot {
  const start = `${month}-01`;
  const end = monthEnd(month);
  const summary = cashflow && cashflow.start_date === start && cashflow.end_date === end
    ? cashflow
    : computeCashflowSummary(start, end, [...transactions], [...jobIncomes], [...fixedExpenses], [...subscriptions]);

  const postedByDate = new Map<string, MonthPlotPosted[]>();
  for (const tx of transactions) {
    if (tx.date < start || tx.date > end) continue;
    const effects = transactionEffects(tx);
    const row: MonthPlotPosted = {
      id: tx.id,
      name: rowName(tx),
      kindLabel: kindLabel(tx),
      amount: Number(tx.amount) || 0,
      income: effects.income,
      spending: effects.spending,
    };
    const list = postedByDate.get(tx.date) ?? [];
    list.push(row);
    postedByDate.set(tx.date, list);
  }

  const scheduledBills = [
    ...summary.fixed_occurrences.map(row => ({ ...row, source: 'bill' as const })),
    ...summary.subscription_occurrences.map(row => ({ ...row, source: 'subscription' as const })),
  ];
  const billMatches = matchScheduledExpenses([...transactions], scheduledBills, start, end);
  const scheduledByDate = new Map<string, MonthPlotScheduled[]>();

  for (const match of billMatches) {
    const row = match.occurrence;
    const item: MonthPlotScheduled = {
      key: occurrenceKey(row.date, row.name, row.amount),
      name: row.name,
      amount: row.amount,
      direction: 'out',
      matched: match.actual != null,
      matchNote: match.actual != null
        ? 'Counted once with a posted payment. Existing rule: within four days and 2% or $1.'
        : 'Scheduled bill, not yet matched to a posted payment.',
      postedDate: match.actualDate,
      postedAmount: match.actual,
    };
    const list = scheduledByDate.get(row.date) ?? [];
    list.push(item);
    scheduledByDate.set(row.date, list);
  }

  for (const income of summary.income_occurrences) {
    if (!income.date || income.kind === 'posted' || income.kind === 'overlap') continue;
    const item: MonthPlotScheduled = {
      key: income.id,
      name: income.name || income.label,
      amount: income.amount,
      direction: 'in',
      matched: summary.possible_income_overlap,
      matchNote: summary.possible_income_overlap
        ? 'Recorded and projected pay look like the same stream. Combined cashflow uses the larger total; this is not matched to a specific deposit.'
        : 'Scheduled pay.',
      postedDate: null,
      postedAmount: null,
    };
    const list = scheduledByDate.get(income.date) ?? [];
    list.push(item);
    scheduledByDate.set(income.date, list);
  }

  const days = daysInMonth(month).map(date => {
    const posted = postedByDate.get(date) ?? [];
    const scheduled = scheduledByDate.get(date) ?? [];
    const inflow = posted.reduce((sum, row) => sum + row.income, 0);
    const spending = posted.reduce((sum, row) => sum + row.spending, 0);
    return {
      date,
      day: Number(date.slice(8)),
      inflow,
      spending,
      refunds: posted.filter(row => row.kindLabel === 'Refund').reduce((sum, row) => sum + row.amount, 0),
      transfers: posted.filter(row => row.kindLabel === 'Transfer' || row.kindLabel === 'Payment').length,
      unclassified: posted.filter(row => row.kindLabel === 'Unclassified credit').length,
      posted,
      scheduled,
    };
  });

  const maxAbs = Math.max(
    0,
    ...days.map(day => Math.max(day.inflow, Math.max(day.spending, 0), Math.abs(Math.min(day.spending, 0)))),
  );

  return {
    month,
    days,
    maxAbs,
    hasPosted: days.some(day => day.posted.length > 0),
    hasScheduled: days.some(day => day.scheduled.length > 0),
  };
}

export function weekWindow(days: readonly MonthPlotDay[], selected: string): MonthPlotDay[] {
  const index = Math.max(0, days.findIndex(day => day.date === selected));
  const start = Math.floor(index / 7) * 7;
  return days.slice(start, start + 7);
}

/** A day occupies the plot when it has posted rows or scheduled work. */
export function monthPlotDayOccupied(day: MonthPlotDay): boolean {
  return day.posted.length > 0 || day.scheduled.length > 0;
}

/** Keep occupied days and the selected day so empty dates do not fill the list. */
export function monthPlotListedDays(days: readonly MonthPlotDay[], selected: string): MonthPlotDay[] {
  return days.filter(day => monthPlotDayOccupied(day) || day.date === selected);
}

export function monthPlotDayLabel(date: string): string {
  return formatDate(date, 'table');
}

export interface MonthPlotMerchantDelta {
  merchant: string;
  current: number;
  prior: number;
  delta: number;
}

/** Merchant rows for the same elapsed days last month. Uses posted spending effects only. */
export function monthPlotMerchants(
  transactions: readonly Transaction[],
  month: string,
  throughDay: number,
  category = '',
): MonthPlotMerchantDelta[] {
  const [year, monthIndex] = month.split('-').map(Number);
  const priorDate = new Date(year, monthIndex - 2, 1);
  const priorMonth = `${priorDate.getFullYear()}-${String(priorDate.getMonth() + 1).padStart(2, '0')}`;
  const priorLast = new Date(priorDate.getFullYear(), priorDate.getMonth() + 1, 0).getDate();
  const current = spendByMerchant(transactions, month, throughDay, category);
  const prior = spendByMerchant(transactions, priorMonth, Math.min(throughDay, priorLast), category);
  return [...new Set([...current.keys(), ...prior.keys()])]
    .map(merchant => {
      const now = current.get(merchant) ?? 0;
      const then = prior.get(merchant) ?? 0;
      return { merchant, current: now, prior: then, delta: now - then };
    })
    .filter(row => row.current !== 0 || row.prior !== 0)
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta) || a.merchant.localeCompare(b.merchant));
}

function spendByMerchant(
  transactions: readonly Transaction[],
  month: string,
  throughDay: number,
  category: string,
): Map<string, number> {
  const totals = new Map<string, number>();
  for (const tx of transactions) {
    if (!tx.date.startsWith(`${month}-`)) continue;
    if (Number(tx.date.slice(8, 10)) > throughDay) continue;
    if (category && tx.category !== category) continue;
    const spending = transactionEffects(tx).spending;
    if (!spending) continue;
    const name = spendingGroupLabel(tx, 'merchant');
    totals.set(name, (totals.get(name) ?? 0) + spending);
  }
  return totals;
}
