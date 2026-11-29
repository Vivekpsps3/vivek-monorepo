import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import type { LifeYearRow } from './life-model';

export type LifeTableYear = Pick<LifeYearRow, 'row' | 'label'> & Partial<Omit<LifeYearRow, 'row' | 'label'>>;

@Component({
  selector: 'app-life-table',
  standalone: true,
  templateUrl: './life-table.component.html',
  styleUrl: './life-table.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LifeTableComponent {
  years = input.required<readonly LifeTableYear[]>();
  showAge = input(false);
  showTown = input(true);
  selectedRow = input<number | null>(null);

  pick = output<number>();
}
