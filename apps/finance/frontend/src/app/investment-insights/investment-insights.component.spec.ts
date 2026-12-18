import { TestBed } from '@angular/core/testing';
import { NetWorth } from '../models/transaction.model';
import { InvestmentInsightsComponent } from './investment-insights.component';

describe('InvestmentInsightsComponent', () => {
  const createComponent = () =>
    TestBed.runInInjectionContext(() => new InvestmentInsightsComponent({} as any, { markForCheck: () => undefined } as any));

  const key = 'finance.chartTable.projection';
  beforeEach(() => localStorage.removeItem(key));
  afterEach(() => localStorage.removeItem(key));

  it('restores only the saved projection choice and defaults to the chart', () => {
    expect(createComponent().tableOpen).toBeFalse();
    for (const raw of ['1', '0', 'true', 'bad']) {
      localStorage.setItem(key, raw);
      expect(createComponent().tableOpen).withContext(raw).toBe(raw === '1');
    }
  });

  it('still toggles with blocked storage and shows the same projected and real values', () => {
    spyOn(Storage.prototype, 'getItem').and.throwError('blocked');
    spyOn(Storage.prototype, 'setItem').and.throwError('blocked');
    const component = createComponent();
    component.netWorth = { portfolio: 700.86 } as unknown as NetWorth;
    const points = component.projection;
    expect(component.tableOpen).toBeFalse();
    component.toggleTable();
    expect(component.tableOpen).toBeTrue();
    expect(component.milestoneRows.length).toBeGreaterThan(1);
    for (const row of component.milestoneRows) expect(row).toEqual(points[row.year]);
  });

  it('legend toggles hide series and the table choice persists (F20)', () => {
    const component = createComponent();
    component.netWorth = { portfolio: 700.86 } as unknown as NetWorth;

    expect(component.legendItems.map(item => item.label)).toEqual(['Projected value', "In today's dollars"]);
    component.toggleSeries('Projected value');
    expect(component.legendItems[0].hidden).toBeTrue();
    component.toggleSeries('Projected value');
    expect(component.legendItems[0].hidden).toBeFalse();

    expect(component.isCustomGrowth).toBeFalse();
    component.annualGrowthRate = 6;
    expect(component.isCustomGrowth).toBeTrue();

    component.toggleTable();
    expect(component.tableOpen).toBeTrue();
    expect(localStorage.getItem('finance.chartTable.projection')).toBe('1');
    component.toggleTable();
    expect(localStorage.getItem('finance.chartTable.projection')).toBe('0');
  });

  it('does not paint a projection after the lock epoch changes', async () => {
    const component = createComponent();
    component.netWorth = { portfolio: 100 } as unknown as NetWorth;
    (component as unknown as { viewReady: boolean }).viewReady = true;
    (component as unknown as { projectionEpoch: number }).projectionEpoch = 1;
    (component as unknown as { _projectionChartCanvas: unknown })._projectionChartCanvas = {
      nativeElement: document.createElement('canvas'),
    };
    const pending = (component as unknown as { renderProjectionChart(): Promise<void> }).renderProjectionChart();
    (component as unknown as { projectionEpoch: number }).projectionEpoch = 2;
    await pending;
    expect((component as unknown as { projectionChart?: unknown }).projectionChart).toBeUndefined();
  });
});
