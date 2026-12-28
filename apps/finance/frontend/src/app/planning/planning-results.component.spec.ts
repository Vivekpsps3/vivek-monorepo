import { ComponentFixture, TestBed } from '@angular/core/testing';
import type { PlanningRun } from '../models/planning.model';
import { PlanningResultsComponent } from './planning-results.component';

function run(partial: {
  terminal_p10: number;
  terminal_p50: number;
  terminal_p90: number;
  annual_spending_start: number;
  years: number[];
  p10: number[];
  p50: number[];
  p90: number[];
}): PlanningRun {
  return {
    result_summary: {
      terminal_p10: partial.terminal_p10,
      terminal_p50: partial.terminal_p50,
      terminal_p90: partial.terminal_p90,
      annual_spending_start: partial.annual_spending_start,
      start_net_worth: 100000,
      annual_income_start: 80000,
      event_count: 0,
    },
    result_artifacts: {
      years: partial.years,
      percentiles_by_year: { p10: partial.p10, p50: partial.p50, p90: partial.p90 },
    },
  } as unknown as PlanningRun;
}

describe('PlanningResultsComponent', () => {
  async function render(baseline: PlanningRun, scenario: PlanningRun): Promise<ComponentFixture<PlanningResultsComponent>> {
    await TestBed.configureTestingModule({ imports: [PlanningResultsComponent] }).compileComponents();
    const fixture = TestBed.createComponent(PlanningResultsComponent);
    fixture.componentRef.setInput('blocked', false);
    fixture.componentRef.setInput('running', false);
    fixture.componentRef.setInput('failed', false);
    fixture.componentRef.setInput('lastRun', scenario);
    fixture.componentRef.setInput('baselineRun', baseline);
    fixture.componentRef.setInput('scenarioRun', scenario);
    fixture.detectChanges();
    return fixture;
  }

  it('pins baseline beside the alternative with percentiles, changed spending, and a year explanation', async () => {
    const baseline = run({
      terminal_p10: 80000, terminal_p50: 120000, terminal_p90: 180000,
      annual_spending_start: 40000,
      years: [1, 2], p10: [90000, 80000], p50: [110000, 120000], p90: [140000, 180000],
    });
    const scenario = run({
      terminal_p10: 70000, terminal_p50: 100000, terminal_p90: 150000,
      annual_spending_start: 48000,
      years: [1, 2], p10: [85000, 70000], p50: [105000, 100000], p90: [130000, 150000],
    });
    const fixture = await render(baseline, scenario);
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Planning does not write actuals.');
    expect(host.textContent).toContain('Baseline');
    expect(host.textContent).toContain('Alternative');
    expect(host.textContent).toContain('Outcome delta');
    expect(host.textContent).toContain('P10');
    expect(host.textContent).toContain('P90');
    expect(host.textContent).toContain('Yearly spending');
    const year = [...host.querySelectorAll('.planning-year')]
      .find(button => button.textContent?.includes('Year 2')) as HTMLButtonElement;
    year.click();
    fixture.detectChanges();
    expect(host.textContent).toContain('Year 2: baseline P10');
    expect(host.textContent).toContain('Alternative P10');
    fixture.destroy();
  });

  it('keeps the outcome delta visible when the phone view switches sides', async () => {
    const baseline = run({
      terminal_p10: 1, terminal_p50: 2, terminal_p90: 3,
      annual_spending_start: 10,
      years: [1], p10: [1], p50: [2], p90: [3],
    });
    const scenario = run({
      terminal_p10: 4, terminal_p50: 5, terminal_p90: 6,
      annual_spending_start: 10,
      years: [1], p10: [4], p50: [5], p90: [6],
    });
    const fixture = await render(baseline, scenario);
    const host = fixture.nativeElement as HTMLElement;
    const alt = [...host.querySelectorAll('.planning-compare__phone button')]
      .find(button => button.textContent?.includes('Alternative')) as HTMLButtonElement;
    alt.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.phoneSide).toBe('alternative');
    expect(host.querySelector('.planning-compare__delta')?.textContent).toContain('Outcome delta');
    fixture.destroy();
  });
});
