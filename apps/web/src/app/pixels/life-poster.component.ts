import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import {
  LIFE_FILLS,
  lifeNearestWeek,
  lifePosterPathStrings,
  lifePosterSize,
  lifeRingRect,
  lifeSelectionRect,
  lifeSvgLabels,
  lifeTripDots,
  type LifePosterMetrics,
  type LifeWeekCell,
} from './life-model';

@Component({
  selector: 'app-life-poster',
  standalone: true,
  templateUrl: './life-poster.component.html',
  styleUrl: './life-poster.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LifePosterComponent {
  weeks = input.required<readonly LifeWeekCell[]>();
  metrics = input.required<LifePosterMetrics>();
  birthday = input.required<string>();
  showAge = input(false);
  rowCount = input.required<number>();
  firstRow = input(0);
  now = input<{ row: number; week: number } | null>(null);
  selected = input<{ row: number; week: number } | null>(null);

  selectedChange = output<{ row: number; week: number }>();

  private readonly visibleWeeks = computed(() => {
    const firstRow = this.firstRow();
    return this.weeks().map(week => ({ ...week, row: week.row - firstRow }));
  });

  private readonly visibleNow = computed(() => this.positionInDecade(this.now()));

  protected readonly paths = computed(() => {
    const entries = lifePosterPathStrings(this.visibleWeeks(), this.metrics());
    const painted: { key: string; d: string; fill: string; stroke: string | null }[] = [];
    for (const key of ['lived', 'future', 'l1', 'l2', 'l3', 'l4'] as const) {
      const d = entries[key];
      if (!d) continue;
      const paint = LIFE_FILLS[key];
      painted.push({ key, d, fill: paint.fill, stroke: paint.stroke });
    }
    return painted;
  });

  protected readonly dots = computed(() => lifeTripDots(this.visibleWeeks(), this.metrics()));

  protected readonly labels = computed(() => lifeSvgLabels({
    birthday: this.birthday(),
    rowCount: this.rowCount(),
    firstRow: this.firstRow(),
    showAge: this.showAge(),
    metrics: this.metrics(),
    now: this.visibleNow(),
  }));

  protected readonly size = computed(() => lifePosterSize(this.metrics(), this.rowCount()));

  protected readonly nowRect = computed(() => {
    const now = this.visibleNow();
    return now ? lifeRingRect(this.metrics(), now.row, now.week) : null;
  });

  protected readonly selectionRect = computed(() => {
    const selected = this.positionInDecade(this.selected());
    return selected ? lifeSelectionRect(this.metrics(), selected.row, selected.week) : null;
  });

  protected readonly viewBox = computed(() => {
    const size = this.size();
    return `0 0 ${size.width} ${size.height}`;
  });

  protected onPosterClick(event: MouseEvent): void {
    const svg = event.currentTarget;
    if (!(svg instanceof SVGSVGElement)) return;
    const bounds = svg.getBoundingClientRect();
    const size = this.size();
    const width = bounds.width || size.width;
    const height = bounds.height || size.height;
    if (width === 0 || height === 0) return;
    const x = ((event.clientX - bounds.left) / width) * size.width;
    const y = ((event.clientY - bounds.top) / height) * size.height;
    const nearest = lifeNearestWeek(this.metrics(), x, y, this.rowCount());
    this.selectedChange.emit({ row: this.firstRow() + nearest.row, week: nearest.week });
  }

  private positionInDecade(position: { row: number; week: number } | null): { row: number; week: number } | null {
    if (!position) return null;
    const row = position.row - this.firstRow();
    return row >= 0 && row < this.rowCount() ? { row, week: position.week } : null;
  }
}
