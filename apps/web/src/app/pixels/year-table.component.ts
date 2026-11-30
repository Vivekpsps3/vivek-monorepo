import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, output, signal } from '@angular/core';
import { dayActivities, type PixelApp } from '@vivek/ui';
import { adjacentYearDate, isIsoDate } from './pixels-dates';
import { tripDayLabel } from './pixels-model';
import type { PixelDayView } from './pixels.types';
import { formatDayHeading } from './day-detail.component';

const APP_LABEL: Record<PixelApp, string> = {
  travel: 'Travel',
  town: 'Town',
  media: 'Media',
  finance: 'Finance',
};

/**
 * Real calendar days only. Invalid dates are the 31-column padding.
 * When the list has a non-future day, future dates in another year are
 * future-only padding and stay out. A year that is entirely in the future stays.
 */
export function yearTableDays(days: readonly PixelDayView[]): PixelDayView[] {
  const valid = days.filter(day => isIsoDate(day.date));
  const anchoredYears = new Set(valid.filter(day => !day.future).map(day => day.date.slice(0, 4)));
  if (anchoredYears.size === 0) return valid;
  return valid.filter(day => !day.future || anchoredYears.has(day.date.slice(0, 4)));
}

export function financeCell(fin: number | null): string {
  if (fin === 1) return 'budget kept';
  if (fin === 0) return 'over budget pace';
  return '';
}

export function dominantLabel(app: PixelApp | null): string {
  return app ? APP_LABEL[app] : '';
}

export function dominantClass(app: PixelApp | null): string {
  return app ? `pixel swatch app-${app}` : 'pixel swatch';
}

@Component({
  selector: 'app-year-table',
  standalone: true,
  templateUrl: './year-table.component.html',
  styleUrls: ['./pixels.css', './year-table.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class YearTableComponent {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly roving = signal<{ date: string; selection: string | null } | null>(null);

  days = input<readonly PixelDayView[]>([]);
  currentDate = input<string | null>(null);
  selected = output<string>();

  readonly rows = computed(() => yearTableDays(this.days()));
  protected readonly tabDate = computed(() => {
    const rows = this.rows();
    const current = this.currentDate();
    const roving = this.roving();
    if (roving?.selection === current && rows.some(row => row.date === roving.date)) return roving.date;
    return current ?? rows.find(row => row.today)?.date ?? rows[0]?.date;
  });

  heading(date: string): string {
    return formatDayHeading(date);
  }

  activities(day: PixelDayView): number {
    return dayActivities(day.channels);
  }

  travel(day: PixelDayView): string {
    if (day.trip) return tripDayLabel(day.trip, day.date);
    return day.channels.trip > 0 ? String(Math.floor(day.channels.trip)) : '0';
  }

  finance(day: PixelDayView): string {
    return financeCell(day.channels.fin);
  }

  dominant(day: PixelDayView): string {
    return dominantLabel(day.dominant);
  }

  swatch(day: PixelDayView): string {
    return dominantClass(day.dominant);
  }

  choose(date: string): void {
    this.roving.set({ date, selection: this.currentDate() });
    this.selected.emit(date);
  }

  protected onKeydown(event: KeyboardEvent, date: string, index: number): void {
    const rows = this.rows();
    let next: string | undefined | null;
    switch (event.key) {
      case 'ArrowUp': next = rows[index - 1]?.date; break;
      case 'ArrowDown': next = rows[index + 1]?.date; break;
      case 'Home': next = rows[0]?.date; break;
      case 'End': next = rows.at(-1)?.date; break;
      case 'PageUp':
      case 'PageDown': next = adjacentYearDate(date, event.key, 'months-by-day'); break;
      default: return;
    }
    event.preventDefault();
    if (next) this.focusDate(next);
  }

  focusDate(date: string, preventScroll = false): void {
    const button = this.host.nativeElement.querySelector<HTMLButtonElement>(`[data-table-date="${date}"]`);
    if (!button) return;
    this.roving.set({ date, selection: this.currentDate() });
    button.focus({ preventScroll });
  }
}
