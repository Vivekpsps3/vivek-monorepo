import { Component,Input } from '@angular/core';
import { ComponentFixture,TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { ChartsComponent } from '../charts/charts.component';
import {
CashflowSummary,
Transaction
} from '../models/transaction.model';
import { FinanceService } from '../services/finance.service';
import { MarketRefreshCoordinatorService } from '../services/market-refresh-coordinator.service';
import { DashboardComponent } from './dashboard.component';

@Component({ selector: 'app-charts', standalone: true, template: '' })
class DashboardChartsStubComponent {
  @Input() embedded = false;
  @Input() dataReady = false;
  @Input() overrideTransactions: Transaction[] = [];
}

describe('Dashboard', () => {
  beforeEach(() => TestBed.configureTestingModule({
    providers: [{ provide: MarketRefreshCoordinatorService, useValue: null }],
  }));

  it('renders dated sources, unknown estimate dates, and the aggregate overlap adjustment on Home', async () => {
    const cashflow = {
      total_income: 3000,
      total_expenses: 0,
      net_cashflow: 3000,
      income_occurrences: [
        { id: 'pay', date: '2026-10-15', kind: 'paycheck', label: 'Projected paycheck', name: 'Acme', detail: 'biweekly schedule · estimated net', amount: 2000, payday_frequency: 'biweekly' },
        { id: 'sale', date: '2026-10-16', kind: 'stock_sale', label: 'ESPP sale', name: 'Acme', detail: 'ESPP 2026 · 5 shares sold', amount: 1000 },
        { id: 'equity', date: null, kind: 'estimate', label: 'Annual equity estimate', name: 'Acme', detail: 'Undated estimate; no payout date recorded', amount: 500 },
        { id: 'overlap', date: null, kind: 'overlap', label: 'Possible income overlap adjustment', name: 'Monthly aggregate adjustment', detail: 'Totals are within 20%; no date match is inferred.', amount: -500 },
      ],
    } as unknown as CashflowSummary;
    const finance = {
      netWorth$: of({ total: 1000, portfolio: 500, other_assets: 600, liabilities: 100 }),
      cashflowSummary$: of(cashflow),
      holdings$: of([]),
      dashboardTransactions$: of([]),
      assets$: of([]),
      liabilities$: of([]),
      fixedExpenses$: of([]),
      jobIncomes$: of([]),
      subscriptions$: of([]),
      loadDashboard: jasmine.createSpy('loadDashboard').and.returnValue(of([])),
      getLiabilities: jasmine.createSpy('getLiabilities').and.returnValue(of([])),
    } as unknown as FinanceService;
    await TestBed.configureTestingModule({
      imports: [DashboardComponent],
      providers: [{ provide: FinanceService, useValue: finance }, provideRouter([])],
    }).overrideComponent(DashboardComponent, {
      remove: { imports: [ChartsComponent] },
      add: { imports: [DashboardChartsStubComponent] },
    }).compileComponents();
    const fixture: ComponentFixture<DashboardComponent> = TestBed.createComponent(DashboardComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const breakdown = fixture.nativeElement.querySelector('[aria-label="Monthly income breakdown"]') as HTMLElement;
    expect(breakdown.textContent).toContain('Acme paycheck');
    expect(breakdown.textContent).toContain('Oct 15');
    expect(breakdown.textContent).toContain('Estimated net · Every two weeks');
    expect(breakdown.textContent).toContain('ESPP sale');
    expect(breakdown.textContent).toContain('Annual equity');
    expect(breakdown.textContent).toContain('No date');
    expect(breakdown.textContent).toContain('Possible income overlap adjustment');
    expect(fixture.nativeElement.textContent).not.toContain('Income and spending, counted once');
    expect(fixture.nativeElement.textContent).not.toContain('Current net worth');
    expect(fixture.nativeElement.textContent).not.toContain('Source dates');
    expect(fixture.nativeElement.textContent).toContain('Where did the month go?');
    expect(fixture.nativeElement.textContent).toContain('Balances are not derived from these flows.');
    fixture.destroy();
  });

  it('states the net worth equation beside today’s balance sheet', async () => {
    const host = await renderHome({
      netWorth: { total: 4200, portfolio: 0, other_assets: 4200, liabilities: 0 },
      assets: [{ id: 1, name: 'Checking', category: 'cash', current_value: 4200, as_of_date: '2026-10-22' }],
      transactions: [],
    });
    expect(host.textContent).toContain('Today’s balance sheet');
    expect(host.textContent).toContain('Manual assets plus available portfolio value, less liabilities.');
    expect(host.textContent).toContain('holdings');
    expect(host.querySelector('.home-asof')?.textContent).toContain('Quote date');
    expect(host.textContent).toContain('Refresh prices');
    expect(host.querySelector('.first-steps')).toBeNull();
    expect(host.querySelector('.first-steps__reveal')?.textContent).toContain('First steps');
    expect(host.querySelector('h1, .ui-page-header__title')?.textContent).toContain('Home');
    expect(host.textContent).toContain('Where did the month go?');
    expect(host.textContent).toContain('Close month');
    const overview = host.querySelector('.home-overview');
    const notice = host.querySelector('.price-notice');
    if (notice) {
      expect(overview!.compareDocumentPosition(notice) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
  });

  it('opens the close-month walk from Home without writing a second ledger', async () => {
    const finance = {
      netWorth$: of({ total: 4200, portfolio: 0, other_assets: 4200, liabilities: 0 }),
      cashflowSummary$: of({ total_income: 0, total_expenses: 0, net_cashflow: 0, income_occurrences: [] }),
      holdings$: of([]),
      dashboardTransactions$: of([]),
      assets$: of([{ id: 1, name: 'Checking', category: 'cash', current_value: 4200, as_of_date: '2026-01-01' }]),
      liabilities$: of([]),
      fixedExpenses$: of([]),
      jobIncomes$: of([]),
      subscriptions$: of([]),
      loadDashboard: jasmine.createSpy('loadDashboard').and.returnValue(of([])),
      getLiabilities: jasmine.createSpy('getLiabilities').and.returnValue(of([])),
    } as unknown as FinanceService;
    await TestBed.configureTestingModule({
      imports: [DashboardComponent],
      providers: [
        { provide: FinanceService, useValue: finance },
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { queryParamMap: of(convertToParamMap({ close: '1' })) } },
      ],
    }).overrideComponent(DashboardComponent, {
      remove: { imports: [ChartsComponent] },
      add: { imports: [DashboardChartsStubComponent] },
    }).compileComponents();
    const fixture: ComponentFixture<DashboardComponent> = TestBed.createComponent(DashboardComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Close month');
    expect(host.querySelector('.dashboard')?.classList.contains('is-closing')).toBeTrue();
    const walk = host.querySelector('app-close-month');
    const overview = host.querySelector('.home-overview');
    expect(walk).not.toBeNull();
    expect(overview).not.toBeNull();
    expect(walk!.compareDocumentPosition(overview!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(host.textContent).toContain('Nothing here writes a second ledger.');
    expect(host.textContent).toContain('dated balance snapshot waits until recovery can store one');
    expect(host.textContent).toContain('Stale balances');
    expect(host.textContent).toContain('Checking');
    expect(host.textContent).not.toContain('Where did the month go?');
    fixture.destroy();
  });

  it('opens card import in Imports and does not repeat starter actions', async () => {
    const host = await renderHome({
      netWorth: { total: 0, portfolio: 0, other_assets: 0, liabilities: 0 },
      assets: [],
      transactions: [],
    });
    const links = [...host.querySelectorAll('.first-steps a')];
    expect(links.map(link => link.getAttribute('href'))).toEqual([
      '/finance/have', '/finance/have?t=holdings', '/finance/imports?start=bank', '/finance/pay',
    ]);
    expect(links[2].textContent).toContain('Import card activity');
    expect(host.querySelector('.first-steps__progress')?.textContent).toContain('0 of 4 done');
    expect(host.querySelector('.home-tile--balance')).not.toBeNull();
    expect(host.textContent).toContain('Today’s balance sheet');
    expect(host.textContent).toContain('Net worth');
    expect(host.querySelector('.home-asof')?.textContent).toContain('Quote date: none');
    expect(host.textContent).toContain('Refresh prices');
  });

  it('keeps a dated manual add distinct from import on a vault with records', async () => {
    const host = await renderHome({
      netWorth: { total: 4200, portfolio: 0, other_assets: 4200, liabilities: 0 },
      assets: [{ id: 1, name: 'Checking', category: 'cash', current_value: 4200, as_of_date: '2026-10-22' }],
      transactions: [],
    });
    expect(host.querySelector('.first-steps')).toBeNull();
    expect(host.querySelector('.first-steps__reveal')).not.toBeNull();
    const balance = host.querySelector('.home-tile--balance');
    const reveal = host.querySelector('.first-steps__reveal');
    expect(balance).not.toBeNull();
    expect(reveal).not.toBeNull();
    expect(balance!.compareDocumentPosition(reveal!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    (reveal as HTMLButtonElement).click();
    await Promise.resolve();
    renderedHome?.detectChanges();
    expect(host.querySelector('.first-steps__progress')?.textContent).toContain('1 of 4 done');
    expect(host.querySelectorAll('.first-steps li')).toHaveSize(4);
    expect(host.querySelectorAll('.first-steps li.done')).toHaveSize(1);
    const activity = [...host.querySelectorAll('.first-steps a')].find(link => link.textContent?.includes('Import card activity')) as HTMLAnchorElement;
    expect(activity.getAttribute('href')).toBe('/finance/imports?start=bank');
    const manual = host.querySelector('.home-tile--activity a') as HTMLAnchorElement;
    expect(manual.textContent).toContain('Add a transaction');
    expect(manual.getAttribute('href')).toContain('add=1');
    expect(manual.getAttribute('href')).toMatch(/date=\d{4}-\d{2}-\d{2}/);
    expect(manual.getAttribute('href')).not.toContain('imports');
  });

  it('draws a date-aligned month plot from posted rows and keeps balances independent', async () => {
    const host = await renderHome({
      netWorth: { total: 4200, portfolio: 0, other_assets: 4200, liabilities: 0 },
      assets: [{ id: 1, name: 'Checking', category: 'cash', current_value: 4200, as_of_date: '2026-10-22' }],
      transactions: [
        { id: 1, date: new Date().toISOString().slice(0, 8) + '02', type: 'expense', category: 'Food', amount: 9.5, description: 'Harbor Ferry', kind: 'purchase' },
      ],
    });
    expect(host.textContent).toContain('Where did the month go?');
    expect(host.textContent).toContain('Balances are not derived from these flows.');
    const plotDays = host.querySelectorAll('button.month-plot__day');
    expect(plotDays.length).toBeGreaterThan(6);
    expect(host.querySelectorAll('button.month-plot__day.is-empty').length).toBeGreaterThan(plotDays.length / 2);
    expect(host.querySelectorAll('button.month-plot__day.in-range').length).toBe(0);
    expect(host.querySelectorAll('.month-plot__table--days tbody tr').length).toBeLessThan(plotDays.length);
    expect(host.textContent).toContain('Today’s balance sheet');
    const plot = host.querySelector('.month-plot');
    const reveal = host.querySelector('.first-steps__reveal');
    expect(plot).not.toBeNull();
    expect(host.querySelector('.first-steps')).toBeNull();
    expect(reveal).not.toBeNull();
    expect(plot!.compareDocumentPosition(reveal!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(host.querySelector('aside.month-plot__day')).not.toBeNull();
    const dayButton = [...host.querySelectorAll('.month-plot__table-day')]
      .find(button => button.textContent?.includes('2')) as HTMLButtonElement | undefined;
    dayButton?.click();
    expect(host.textContent).toContain('Daily posted and scheduled amounts');
  });

});

let renderedHome: ComponentFixture<DashboardComponent> | undefined;

async function renderHome(seed: {
  netWorth: { total: number; portfolio: number; other_assets: number; liabilities: number };
  assets: unknown[];
  transactions: unknown[];
}): Promise<HTMLElement> {
  const finance = {
    netWorth$: of(seed.netWorth),
    cashflowSummary$: of({ total_income: 0, total_expenses: 0, net_cashflow: 0, income_occurrences: [] }),
    holdings$: of([]),
    dashboardTransactions$: of(seed.transactions),
    assets$: of(seed.assets),
    liabilities$: of([]),
    fixedExpenses$: of([]),
    jobIncomes$: of([]),
    subscriptions$: of([]),
    loadDashboard: jasmine.createSpy('loadDashboard').and.returnValue(of([])),
    getLiabilities: jasmine.createSpy('getLiabilities').and.returnValue(of([])),
  } as unknown as FinanceService;
  await TestBed.configureTestingModule({
    imports: [DashboardComponent],
    providers: [{ provide: FinanceService, useValue: finance }, provideRouter([])],
  }).overrideComponent(DashboardComponent, {
    remove: { imports: [ChartsComponent] },
    add: { imports: [DashboardChartsStubComponent] },
  }).compileComponents();
  const fixture: ComponentFixture<DashboardComponent> = TestBed.createComponent(DashboardComponent);
  renderedHome = fixture;
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}
