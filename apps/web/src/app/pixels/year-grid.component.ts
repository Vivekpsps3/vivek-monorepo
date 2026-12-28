import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, computed, effect, inject, input, output, signal } from '@angular/core';
import { formatDate } from '@vivek/browser';
import { adjacentYearDate, daysInMonth, isIsoDate, type YearOrientation } from './pixels-dates';
import type { PixelsColorBy } from './pixels-preferences';
import type { PixelDayView } from './pixels.types';

const YEAR_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown']);

interface YearSlot {
  month: number;
  day: number;
  date: string | null;
  view: PixelDayView | null;
}

interface YearCell {
  month: number;
  day: number;
  date: string | null;
  className: string;
  label: string;
  today: boolean;
}

function yearKey(year: number): string {
  return String(year).padStart(4, '0');
}

/** Twelve month rows of 31 columns. Impossible dates stay in the grid as empty slots. */
function yearSlots(year: number, days: readonly PixelDayView[]): YearSlot[][] {
  const byDate = new Map(days.map(day => [day.date, day]));
  const key = yearKey(year);
  const rows: YearSlot[][] = [];
  for (let month = 1; month <= 12; month += 1) {
    const length = daysInMonth(year, month);
    const row: YearSlot[] = [];
    for (let day = 1; day <= 31; day += 1) {
      const date = day <= length
        ? `${key}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
        : null;
      row.push({ month, day, date, view: date ? byDate.get(date) ?? null : null });
    }
    rows.push(row);
  }
  return rows;
}

function slotClass(slot: YearSlot, colorBy: PixelsColorBy, selected: string | null): string {
  if (!slot.date) return 'pixel none';
  const classes = ['pixel'];
  const view = slot.view;
  if (view && colorBy === 'app' && view.dominant) classes.push(`app-${view.dominant}`);
  if (view && colorBy === 'activity' && !view.future && view.level > 0) classes.push(`l${view.level}`);
  if (view?.future) classes.push('future');
  if (view?.planned) classes.push('plan');
  if (view?.trip) classes.push('trip');
  if (view?.today) classes.push('today');
  if (slot.date === selected) classes.push('selected');
  return classes.join(' ');
}

function appName(app: NonNullable<PixelDayView['dominant']>): string {
  if (app === 'town') return 'Town';
  if (app === 'media') return 'Media';
  if (app === 'travel') return 'Travel';
  return 'Finance';
}

function slotLabel(slot: YearSlot, colorBy: PixelsColorBy): string {
  const date = slot.date ?? '';
  const spoken = formatDate(date, 'heading');
  const parts = [spoken === 'No date' ? date : `${spoken}, ${date.slice(0, 4)}`];
  const view = slot.view;
  if (!view) return parts[0] ?? date;
  if (view.today) parts.push('today');
  if (view.planned) parts.push('planned trip');
  else if (view.future) parts.push('future');
  if (view.trip) parts.push(view.trip.title);
  if (colorBy === 'app') {
    if (view.dominant) parts.push(appName(view.dominant));
  } else if (!view.future && view.level > 0) {
    parts.push(`level ${view.level}`);
  }
  return parts.join(', ');
}

@Component({
  selector: 'app-year-grid',
  standalone: true,
  imports: [DatePipe],
  templateUrl: './year-grid.component.html',
  styleUrls: ['./pixels.css', './year-grid.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class YearGridComponent {
  private readonly host = inject(ElementRef<HTMLElement>);

  year = input.required<number>();
  days = input<readonly PixelDayView[]>([]);
  selected = input<string | null>(null);
  colorBy = input<PixelsColorBy>('activity');
  today = input('');
  /** Width ≤ 640px. Columns are months; rows are days. */
  phone = input(false);
  picked = output<string>();
  protected readonly month = signal(0);
  private readonly overviewOnly = signal(false);
  protected readonly weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

  constructor() {
    effect(() => {
      const date = this.selected();
      const month = this.activeMonth();
      if (!date) return;
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          const root = this.host.nativeElement as HTMLElement;
          const node = (month
            ? root.querySelector<HTMLElement>(`[data-month-date="${date}"]`)
            : null)
            ?? root.querySelector<HTMLElement>(`.year-grid [data-date="${date}"]`);
          const scroller = root.querySelector<HTMLElement>('.year-scroll');
          if (node && scroller) {
            const pitch = 46;
            if (!this.phone() && scroller.clientWidth > 0) {
              const day = Number(date.slice(8, 10));
              const monthNum = Number(date.slice(5, 7));
              scroller.style.maxWidth = '';
              const cols = Math.max(1, Math.floor(scroller.clientWidth / pitch));
              scroller.style.maxWidth = `${cols * pitch}px`;
              const startDay = Math.min(Math.max(1, 32 - cols), Math.max(1, day - cols + 1));
              scroller.scrollLeft = (startDay - 1) * pitch;
              const axis = scroller.querySelector<HTMLElement>('.year-days')?.offsetHeight ?? 22;
              const rows = Math.max(1, Math.floor((scroller.clientHeight - axis + 2) / pitch));
              const startMonth = Math.min(Math.max(1, 13 - rows), Math.max(1, monthNum - rows + 1));
              scroller.scrollTop = (startMonth - 1) * pitch;
            } else {
              const next = node.getBoundingClientRect();
              const port = scroller.getBoundingClientRect();
              if (next.top < port.top || next.bottom > port.bottom || next.left < port.left || next.right > port.right) {
                node.scrollIntoView({ block: 'nearest', inline: 'nearest' });
              }
              scroller.scrollTop = Math.round(scroller.scrollTop / pitch) * pitch;
              scroller.scrollLeft = Math.round(scroller.scrollLeft / pitch) * pitch;
            }
            this.syncMonthScroll({ target: scroller } as unknown as Event);
          } else {
            node?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
          }
          const sheet = document.querySelector<HTMLElement>('app-day-detail .sheet');
          if (!sheet) return;
          const limit = sheet.getBoundingClientRect().top - 8;
          if (node) {
            const overflow = node.getBoundingClientRect().bottom - limit;
            if (overflow > 0) window.scrollBy(0, overflow);
          }
          const sheared = [...root.querySelectorAll<HTMLElement>('[data-month-date]')].find(day => {
            const box = day.getBoundingClientRect();
            return box.top < limit && box.bottom > limit;
          });
          if (sheared) window.scrollBy(0, sheared.getBoundingClientRect().bottom - limit);
        });
      });
    });
  }
  /** Date the cut points at: the URL day, or today when none is selected. */
  protected readonly cutDate = computed(() => {
    const selected = this.selected();
    if (selected && selected.startsWith(`${yearKey(this.year())}-`) && isIsoDate(selected)) return selected;
    const today = this.today();
    if (today && today.startsWith(`${yearKey(this.year())}-`) && isIsoDate(today)) return today;
    return null;
  });
  /** Phone month calendar. Year overview stays visible; the month opens with the selected day. */
  protected readonly activeMonth = computed(() => {
    if (!this.phone() || this.overviewOnly()) return 0;
    if (this.month()) return this.month();
    const selected = this.selected();
    if (selected && selected.startsWith(`${yearKey(this.year())}-`) && isIsoDate(selected)) {
      return Number(selected.slice(5, 7));
    }
    const today = this.today();
    if (today && today.startsWith(`${yearKey(this.year())}-`) && isIsoDate(today)) {
      return Number(today.slice(5, 7));
    }
    return 1;
  });
  protected readonly monthDays = computed(() => this.cells()[this.activeMonth() - 1]?.filter(cell => cell.date) ?? []);
  protected readonly monthCells = computed(() => {
    const month = this.activeMonth();
    if (!month) return [];
    const days = this.monthDays();
    const first = days[0]?.date;
    if (!first) return [];
    const pad = new Date(`${first}T00:00:00Z`).getUTCDay();
    return [
      ...Array.from({ length: pad }, (_, index) => ({ key: `pad-${index}`, date: null as string | null, day: 0, label: '', className: 'pixel none' })),
      ...days.map(cell => ({ key: cell.date as string, date: cell.date, day: cell.day, label: cell.label, className: cell.className })),
    ];
  });

  /** The one gridcell in the tab order. Arrows move this without changing selection. */
  private readonly roving = signal<{ date: string; selection: string | null } | null>(null);

  readonly label = computed(() => String(this.year()));

  readonly tabDate = computed(() => {
    const key = yearKey(this.year());
    const selection = this.selected();
    const roving = this.roving();
    const candidates = [roving?.selection === selection ? roving.date : null, selection, this.today()];
    for (const candidate of candidates) {
      if (candidate && candidate.startsWith(`${key}-`) && isIsoDate(candidate)) return candidate;
    }
    return `${key}-01-01`;
  });

  readonly cells = computed((): YearCell[][] => {
    const colorBy = this.colorBy();
    const selected = this.selected();
    return yearSlots(this.year(), this.days()).map(row => row.map(slot => ({
      month: slot.month,
      day: slot.day,
      date: slot.date,
      className: slotClass(slot, colorBy, selected),
      label: slot.date ? slotLabel(slot, colorBy) : '',
      today: slot.view?.today === true,
    })));
  });

  readonly rows = computed(() => {
    const months = this.cells();
    return this.phone() ? months[0].map((_, day) => months.map(month => month[day])) : months;
  });

  cellId(date: string): string {
    return `pixel-day-${date}`;
  }

  onKeydown(event: KeyboardEvent): void {
    if (!YEAR_KEYS.has(event.key)) return;
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    const date = target.getAttribute('data-date');
    if (!date) return;
    event.preventDefault();
    const next = adjacentYearDate(date, event.key, this.orientation());
    if (!next || next === date) return;
    this.roving.set({ date: next, selection: this.selected() });
    const node = this.host.nativeElement.querySelector(`[data-date="${next}"]`) as HTMLElement | null;
    node?.focus();
  }

  syncMonthScroll(event: Event): void {
    const source = event.target;
    if (!(source instanceof HTMLElement)) return;
    const months = this.host.nativeElement.querySelector('.year-months') as HTMLElement | null;
    if (months) months.scrollTop = source.scrollTop;
  }

  pick(date: string): void {
    this.overviewOnly.set(false);
    if (this.phone()) this.month.set(Number(date.slice(5, 7)));
    this.roving.set({ date, selection: this.selected() });
    this.picked.emit(date);
  }

  protected chooseMonth(index: number): void {
    this.overviewOnly.set(index === 0);
    this.month.set(index);
  }

  protected showYear(chooser: HTMLSelectElement): void {
    this.overviewOnly.set(true);
    this.month.set(0);
    chooser.focus();
  }

  /** Keep this day as the one tab stop, then focus it after the grid repaints. */
  focusDate(date: string, preventScroll = false): void {
    this.roving.set({ date, selection: this.selected() });
    const focus = () => {
      if (this.roving()?.date !== date) return;
      const node = this.host.nativeElement.querySelector(`[data-date="${date}"]`) as HTMLElement | null;
      node?.focus({ preventScroll });
      // A month button can select a day outside the overview's scroll window.
      if (preventScroll) node?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    };
    // Route restoration already runs after paint. Resizing rebuilds the rows.
    if (preventScroll) focus();
    else requestAnimationFrame(focus);
  }

  private orientation(): YearOrientation {
    return this.phone() ? 'days-by-month' : 'months-by-day';
  }
}
