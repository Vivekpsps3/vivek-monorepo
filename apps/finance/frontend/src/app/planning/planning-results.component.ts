import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { UiCardComponent, UiDataTableComponent } from '@vivek/ui';
import {
  PlanningCashflowEvent,
  PlanningCheckpointResult,
  PlanningRun,
  PlanningProjectionRow,
} from '../models/planning.model';
import { McChartData, MonteCarloFanChartComponent } from './monte-carlo-fan-chart.component';
import { formatEstimate } from '../shared/stored-money';
import { formatPlanningPct, PROJECTED_RESULT_NOTE } from './planning-copy';

@Component({
  selector: 'app-planning-results',
  standalone: true,
  imports: [UiCardComponent, UiDataTableComponent, MonteCarloFanChartComponent],
  templateUrl: './planning-results.component.html',
  styleUrl: './planning-results.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlanningResultsComponent {
  readonly projectedNote = PROJECTED_RESULT_NOTE;
  @Input({ required: true }) blocked = false;
  @Input({ required: true }) running = false;
  @Input({ required: true }) failed = false;
  @Input() staleMessage = '';
  @Input() lastRun: PlanningRun | null = null;
  @Input() baselineRun: PlanningRun | null = null;
  @Input() scenarioRun: PlanningRun | null = null;
  @Input() chartData: McChartData | null = null;
  @Input() events: PlanningCashflowEvent[] = [];
  phoneSide: 'baseline' | 'alternative' = 'baseline';
  selectedYear: number | null = null;

  fanPathCaption(): string | null {
    const artifacts = this.lastRun?.result_artifacts;
    const simulated = artifacts?.n_paths_simulated ?? this.lastRun?.result_summary?.n_paths;
    const displayed = artifacts?.fan_paths?.length ?? artifacts?.fan_paths_displayed;
    if (!simulated) return null;
    if (displayed != null && displayed < simulated) {
      return `Fan chart shows ${displayed.toLocaleString()} sample paths (evenly spaced from ${simulated.toLocaleString()} simulated). Percentiles use the full run.`;
    }
    return `Fan shows all ${simulated.toLocaleString()} simulated paths.`;
  }

  checkpointRows(): PlanningCheckpointResult[] {
    return this.lastRun?.result_artifacts.checkpoint_results ?? [];
  }

  projectionRows(): PlanningProjectionRow[] {
    return this.lastRun?.result_artifacts.projection_table ?? [];
  }

  yearRows(): Array<{ year: number; baselineP10: number | null; baselineP50: number | null; baselineP90: number | null; scenarioP10: number | null; scenarioP50: number | null; scenarioP90: number | null }> {
    const base = this.baselineRun?.result_artifacts.percentiles_by_year;
    const alt = this.scenarioRun?.result_artifacts.percentiles_by_year;
    const years = this.scenarioRun?.result_artifacts.years
      ?? this.baselineRun?.result_artifacts.years
      ?? (alt?.['p50'] ?? base?.['p50'] ?? []).map((_, index) => index + 1);
    return years.map((year, index) => ({
      year,
      baselineP10: base?.['p10']?.[index] ?? null,
      baselineP50: base?.['p50']?.[index] ?? null,
      baselineP90: base?.['p90']?.[index] ?? null,
      scenarioP10: alt?.['p10']?.[index] ?? null,
      scenarioP50: alt?.['p50']?.[index] ?? null,
      scenarioP90: alt?.['p90']?.[index] ?? null,
    }));
  }

  changedAssumptions(): string[] {
    const base = this.baselineRun?.result_summary;
    const alt = this.scenarioRun?.result_summary;
    if (!base || !alt) return [];
    const rows: string[] = [];
    if (base.annual_spending_start !== alt.annual_spending_start) {
      rows.push(`Yearly spending ${this.formatMoney(base.annual_spending_start)} → ${this.formatMoney(alt.annual_spending_start)}`);
    }
    if (base.start_net_worth !== alt.start_net_worth) {
      rows.push(`Starting net worth ${this.formatMoney(base.start_net_worth)} → ${this.formatMoney(alt.start_net_worth)}`);
    }
    if (base.annual_income_start !== alt.annual_income_start) {
      rows.push(`Yearly income ${this.formatMoney(base.annual_income_start)} → ${this.formatMoney(alt.annual_income_start)}`);
    }
    if ((base.event_count ?? 0) !== (alt.event_count ?? 0)) {
      rows.push(`Cashflow events ${base.event_count ?? 0} → ${alt.event_count ?? 0}`);
    }
    for (const event of this.events) {
      const scope = event.applies_to || 'both';
      if (scope === 'scenario') rows.push(`Alternative only: ${event.label} ${this.formatSignedMoney(event.amount)}`);
      if (scope === 'baseline') rows.push(`Baseline only: ${event.label} ${this.formatSignedMoney(event.amount)}`);
    }
    return rows;
  }

  breakEvenYear(): number | null {
    const rows = this.yearRows();
    for (let index = 1; index < rows.length; index += 1) {
      const previous = (rows[index - 1].scenarioP50 ?? 0) - (rows[index - 1].baselineP50 ?? 0);
      const current = (rows[index].scenarioP50 ?? 0) - (rows[index].baselineP50 ?? 0);
      if (previous === 0 || current === 0 || Math.sign(previous) !== Math.sign(current)) {
        return rows[index].year;
      }
    }
    return null;
  }

  outcomeDelta(): number {
    return (this.scenarioRun?.result_summary?.terminal_p50 ?? 0) - (this.baselineRun?.result_summary?.terminal_p50 ?? 0);
  }

  formatMoney(value: number | undefined | null): string {
    return formatEstimate(value);
  }

  formatSignedMoney(value: number | undefined | null): string {
    return formatEstimate(value, 'always');
  }

  formatPct(value: number | undefined | null, source: 'decimal' | 'percent' = 'decimal'): string {
    if (value == null || Number.isNaN(value)) return '-';
    return formatPlanningPct(value, source);
  }

  successVariant(): 'success' | 'warning' | 'danger' {
    const probability = this.lastRun?.result_summary.success_rate_pct ?? 0;
    if (probability >= 75) return 'success';
    if (probability >= 45) return 'warning';
    return 'danger';
  }
}
