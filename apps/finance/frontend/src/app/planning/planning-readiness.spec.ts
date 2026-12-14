import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ConfirmService, ToastService } from '@vivek/ui';
import { Subject } from 'rxjs';
import { EncryptedStoreService } from '../crypto/encrypted-store.service';
import { FinanceService } from '../services/finance.service';
import { PlanningService } from '../services/planning.service';
import { clearPlanningDrafts, writeSimulationDraft } from './planning-session';
import { PlanningComponent } from './planning.component';

describe('Planning readiness', () => {
  let encStore: jasmine.SpyObj<EncryptedStoreService>;

  beforeEach(async () => {
    clearPlanningDrafts();
    encStore = jasmine.createSpyObj<EncryptedStoreService>('EncryptedStoreService', [
      'getNetWorth', 'getJobIncomes', 'getFixedExpenses', 'getSubscriptions',
      'getTransactions', 'getImportReceipts', 'getBankAccounts',
      'getAssets', 'getLiabilities', 'getHoldings',
      'listPlanningProfiles', 'savePlanningProfile', 'deletePlanningProfile',
    ]);
    encStore.getNetWorth.and.resolveTo({ total: 2800, portfolio: 300, liabilities: 0 } as never);
    encStore.getJobIncomes.and.resolveTo([]);
    encStore.getFixedExpenses.and.resolveTo([]);
    encStore.getSubscriptions.and.resolveTo([]);
    encStore.getTransactions.and.resolveTo([]);
    encStore.getImportReceipts.and.resolveTo([]);
    encStore.getBankAccounts.and.resolveTo([]);
    encStore.getAssets.and.resolveTo([{ id: 1, current_value: 2500, as_of_date: '2026-10-01' }] as never);
    encStore.getLiabilities.and.resolveTo([]);
    encStore.getHoldings.and.resolveTo([{
      id: 10, lifecycle_status: 'active', shares: 3, current_price: 100,
      quote_date: '2026-10-01', position_as_of: '2026-10-01',
    }] as never);
    encStore.listPlanningProfiles.and.resolveTo([]);

    await TestBed.configureTestingModule({
      imports: [PlanningComponent],
      providers: [
        provideRouter([]),
        PlanningService,
        { provide: EncryptedStoreService, useValue: encStore },
        { provide: FinanceService, useValue: { dataChanges$: new Subject() } },
        { provide: ConfirmService, useValue: { ask: () => Promise.resolve(true) } },
        { provide: ToastService, useValue: jasmine.createSpyObj('ToastService', ['success', 'error', 'info']) },
      ],
    }).compileComponents();
  });

  afterEach(() => clearPlanningDrafts());

  async function open(tool: 'retirement-target' | 'simulation' | 'savings-goal' | 'debt-payoff'): Promise<ComponentFixture<PlanningComponent>> {
    const fixture = TestBed.createComponent(PlanningComponent);
    fixture.componentRef.setInput('tool', tool);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  function text(fixture: ComponentFixture<PlanningComponent>): string {
    return (fixture.nativeElement.textContent ?? '').replaceAll('\u2060', '').replace(/\s+/g, ' ');
  }

  it('leads Retirement with a spending prompt and does not project a missing baseline as zero', async () => {
    const fixture = await open('retirement-target');
    const root = fixture.nativeElement as HTMLElement;
    const page = text(fixture);
    expect(page).toContain('Yearly spending is not recorded');
    expect(page).not.toContain('FI target');
    expect(page).not.toContain('Portfolio gap');
    const basis = root.querySelector('[aria-label="Spending basis"]');
    const extra = root.querySelector('input[name="extraAnnualExpenses"]');
    const index = root.querySelector('app-planning-tool-index');
    expect(basis).not.toBeNull();
    expect(extra).not.toBeNull();
    expect(index).not.toBeNull();
    expect(basis!.compareDocumentPosition(extra!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(extra!.compareDocumentPosition(index!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const withdrawal = root.querySelector('input[name="withdrawalrate"]');
    expect(root.querySelector('app-planning-tool-index')!.compareDocumentPosition(withdrawal!) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
    fixture.destroy();
  });

  function setManualSpending(fixture: ComponentFixture<PlanningComponent>, value: string): void {
    fixture.componentInstance.onSpendingModeChange('manual');
    fixture.detectChanges();
    const input = fixture.nativeElement.querySelector('input[name="annual_spending"]') as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  it('blocks missing spending in the results, button and run handler, including a partial draft', async () => {
    writeSimulationDraft({
      horizonYears: 15, seed: 8, nPaths: 500, spendingMode: 'components', annualSpending: null,
    });
    const fixture = await open('simulation');
    const component = fixture.componentInstance;
    const run = fixture.nativeElement.querySelector('.mc-run-row button') as HTMLButtonElement;
    const compare = spyOn(component.workflow, 'runComparison');
    expect(text(fixture)).toContain('Scenario incomplete');
    expect(text(fixture)).not.toContain('Scenario ready');
    expect(run.disabled).toBeTrue();
    expect(run.getAttribute('aria-describedby')).toEqual('simulation-blocker');
    component.runSimulation();
    expect(compare).not.toHaveBeenCalled();

    setManualSpending(fixture, '0');
    expect(text(fixture)).toContain('Scenario ready');
    expect(run.disabled).toBeFalse();
    setManualSpending(fixture, '');
    expect(text(fixture)).not.toContain('Scenario ready');
    expect(run.disabled).toBeTrue();
    expect(compare).not.toHaveBeenCalled();
    fixture.destroy();
  });

  it('requires a deliberate category amount before saving or running, even after changing basis', async () => {
    const fixture = await open('simulation');
    const component = fixture.componentInstance;
    component.savedInputName = 'Categories';
    setManualSpending(fixture, '12000');
    component.onSpendingModeChange('components');
    expect(component.spendingBaseline).toBe('missing');
    component.saveSavedInputs();
    expect(encStore.savePlanningProfile).not.toHaveBeenCalled();
    expect(component.savedInputsError).toContain('Enter yearly spending');
    component.setSpendingComponent('variable_annual', -50);
    expect(component.effectiveSpendingComponents.variable_annual).toBe(-50);
    expect(component.runBlocker).toContain('category');
    component.setSpendingComponent('variable_annual', 0);
    expect(component.runBlocker).toBeNull();
    component.setSpendingComponent('variable_annual', null);
    expect(component.spendingBaseline).toBe('missing');
    await fixture.whenStable();
    fixture.destroy();
  });

  it('keeps invalid run settings out of the model', async () => {
    writeSimulationDraft({
      horizonYears: 61, nPaths: 500, seed: 7, spendingMode: 'manual', annualSpending: 24000,
    });
    const fixture = await open('simulation');
    const component = fixture.componentInstance;
    const compare = spyOn(component.workflow, 'runComparison');
    expect(component.horizonYears).toBe(61);
    expect(component.runBlocker).toContain('horizon');
    component.runSimulation();
    component.setHorizonYears(30);
    component.setPathCount(100.5);
    expect(component.runBlocker).toContain('paths');
    component.setPathCount(500);
    component.setSeed(null);
    expect(component.runBlocker).toContain('seed');
    component.setSeed(7);
    component.useNetCashflowOverride = true;
    expect(component.runBlocker).toContain('cashflow');
    component.onNetCashflowInput(0);
    expect(component.runBlocker).toBeNull();
    expect(compare).not.toHaveBeenCalled();
    fixture.destroy();
  });

  it('distinguishes running and failed comparisons and makes retry explicit', async () => {
    const fixture = await open('simulation');
    const component = fixture.componentInstance;
    const pending = new Subject<never>();
    const compare = spyOn(component.workflow, 'runComparison').and.returnValue(pending);
    setManualSpending(fixture, '12500');
    component.runSimulation();
    fixture.detectChanges();
    expect(text(fixture)).toContain('Running simulation');
    expect(text(fixture)).not.toContain('Scenario ready');
    component.runSimulation();
    expect(compare).toHaveBeenCalledTimes(1);

    pending.error(new Error('private data'));
    fixture.detectChanges();
    expect(text(fixture)).toContain('Simulation failed');
    expect(text(fixture)).not.toContain('private data');
    expect(text(fixture)).not.toContain('Scenario ready');
    expect(component.assumptions.annual_spending).toBe(12500);
    setManualSpending(fixture, '12000');
    expect(text(fixture)).toContain('Scenario ready');
    expect(compare).toHaveBeenCalledTimes(1);
    fixture.destroy();
  });

  it('preserves fixed-seed comparison paths and never reruns restored inputs', async () => {
    const fixture = await open('simulation');
    const component = fixture.componentInstance;
    setManualSpending(fixture, '0');
    component.setSeed(7);
    component.setHorizonYears(5);
    component.setPathCount(100);
    component.runSimulation();
    await fixture.whenStable();
    fixture.detectChanges();
    const median = component.scenarioRun?.result_artifacts.percentiles_by_year?.['p50'];
    expect(median?.map(value => Math.round(100 * value))).toEqual([280000, 286428, 292643, 300236, 308628, 314386]);
    expect(text(fixture)).toContain('Checkpoint goals');
    expect(text(fixture)).not.toContain('Projection table');
    expect(text(fixture)).not.toContain('Horizon survival');
    expect(text(fixture)).not.toContain('Beats starting point');
    expect(text(fixture)).toContain('Starting growth allocation');
    expect(component.baselineRun?.result_artifacts.percentiles_by_year)
      .toEqual(component.scenarioRun?.result_artifacts.percentiles_by_year);
    fixture.destroy();

    const restored = await open('simulation');
    expect(restored.componentInstance.seed).toBe(7);
    expect(restored.componentInstance.horizonYears).toBe(5);
    expect(restored.componentInstance.nPaths).toBe(100);
    expect(restored.componentInstance.spendingBaseline).toBe('explicit-zero');
    expect(restored.componentInstance.lastRun).toBeNull();
    expect(text(restored)).toContain('Scenario ready');
    restored.destroy();
  });

  it('shows a retirement target for an entered zero and a known amount', async () => {
    const fixture = await open('retirement-target');
    setManualSpending(fixture, '0');
    expect(text(fixture)).toContain('FI target');
    expect(text(fixture)).toContain('Using the $0 yearly spending you entered.');

    setManualSpending(fixture, '40000');
    const known = text(fixture);
    expect(known).toContain('FI target');
    expect(known).toContain('1,000,000');
    expect(known).not.toContain('you entered');
    fixture.destroy();
  });

  it('keeps an entered amount when Retirement is opened again', async () => {
    const first = await open('retirement-target');
    first.componentInstance.onSpendingModeChange('manual');
    first.componentInstance.onAnnualSpendingInput(40000);
    first.destroy();

    const again = await open('retirement-target');
    expect(again.componentInstance.spendingMode).toBe('manual');
    expect(again.componentInstance.assumptions.annual_spending).toBe(40000);
    expect(text(again)).toContain('FI target');
    expect(text(again)).not.toContain('not recorded');
    again.destroy();
  });

  it('shows a stale price warning and keeps the last target when refresh fails', async () => {
    encStore.getFixedExpenses.and.resolveTo([{ annual_amount: 12000, is_active: true }] as never);
    encStore.getHoldings.and.resolveTo([{
      id: 10, lifecycle_status: 'active', shares: 3, current_price: 100,
      quote_date: null, position_as_of: '2026-10-01',
    }] as never);
    const fixture = await open('retirement-target');
    expect(text(fixture)).toContain('1 holding has no price date.');
    expect(text(fixture)).toContain('FI target');
    const facts = fixture.nativeElement.querySelector('details.planning-disclosure') as HTMLDetailsElement;
    expect(facts.open).toBeTrue();

    encStore.getNetWorth.and.rejectWith(new Error('planning inputs unavailable'));
    fixture.componentInstance.refreshSourceFacts();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(text(fixture)).toContain('planning inputs unavailable');
    const labels = [...fixture.nativeElement.querySelectorAll('ui-button')].map(node => (node as HTMLElement).textContent ?? '');
    expect(labels.some(label => label.includes('Retry loading current facts'))).toBeTrue();
    expect(text(fixture)).toContain('FI target');
    fixture.destroy();
  });

  it('does not project a target when planning inputs fail to load', async () => {
    encStore.getNetWorth.and.rejectWith(new Error('planning inputs unavailable'));
    const fixture = await open('retirement-target');
    expect(text(fixture)).toContain('planning inputs unavailable');
    expect(text(fixture)).not.toContain('FI target');
    fixture.destroy();
  });

  it('puts each in-page tool input ahead of the tool index', async () => {
    for (const tool of ['simulation', 'savings-goal', 'debt-payoff'] as const) {
      const fixture = await open(tool);
      const root = fixture.nativeElement as HTMLElement;
      const index = root.querySelector('app-planning-tool-index');
      const field = tool === 'simulation'
        ? root.querySelector('input[name="horizonYears"]')
        : tool === 'savings-goal'
          ? root.querySelector('input[name="name"]')
          : root.querySelector('select[name="selecteddebtliabilityid"]');
      expect(field).withContext(tool).not.toBeNull();
      expect(index).withContext(tool).not.toBeNull();
      expect(field!.compareDocumentPosition(index!) & Node.DOCUMENT_POSITION_FOLLOWING).withContext(tool).toBeTruthy();
      fixture.destroy();
    }
  });
});
