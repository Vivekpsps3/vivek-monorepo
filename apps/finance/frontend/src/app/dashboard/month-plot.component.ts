import { AfterViewChecked, ChangeDetectionStrategy, ChangeDetectorRef, Component, ElementRef, Input, OnChanges, OnDestroy, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { todayIsoDate } from '@vivek/browser';
import { MoneyPipe, UiButtonComponent } from '@vivek/ui';
import type { FixedExpense, JobIncome, Subscription, Transaction } from '../models/transaction.model';
import { monthDelta } from '../utils/category-spend';
import {
  monthPlot,
  monthPlotDayLabel,
  monthPlotDayOccupied,
  monthPlotListedDays,
  monthPlotMerchants,
  weekWindow,
  type MonthPlot,
  type MonthPlotDay,
  type MonthPlotScheduled,
} from '../utils/month-plot';

@Component({
  selector: 'app-month-plot',
  standalone: true,
  imports: [FormsModule, RouterLink, MoneyPipe, UiButtonComponent],
  templateUrl: './month-plot.component.html',
  styleUrl: './month-plot.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MonthPlotComponent implements OnChanges, OnInit, OnDestroy, AfterViewChecked {
  @Input() month = '';
  @Input() transactions: Transaction[] = [];
  @Input() jobIncomes: JobIncome[] = [];
  @Input() bills: FixedExpense[] = [];
  @Input() subscriptions: Subscription[] = [];

  plot: MonthPlot = monthPlot(this.fallbackMonth(), [], [], [], []);
  selectedDate = todayIsoDate();
  selectedMatch: MonthPlotScheduled | null = null;
  pinnedCategory = '';
  rangeFrom = '';
  rangeThrough = '';
  rangePinned = false;
  phone = typeof matchMedia === 'function' && matchMedia('(max-width: 759px)').matches;
  private dragStart: string | null = null;
  private phoneQuery: MediaQueryList | null = null;
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  private scrolledFor = '';
  private readonly onPhoneChange = (event: MediaQueryListEvent) => {
    this.phone = event.matches;
    this.cdr.markForCheck();
  };

  ngOnInit(): void {
    if (typeof matchMedia !== 'function') return;
    this.phoneQuery = matchMedia('(max-width: 759px)');
    this.phone = this.phoneQuery.matches;
    this.phoneQuery.addEventListener('change', this.onPhoneChange);
  }

  ngOnDestroy(): void {
    this.phoneQuery?.removeEventListener('change', this.onPhoneChange);
  }

  ngAfterViewChecked(): void {
    if (this.scrolledFor === this.selectedDate) return;
    const selected = this.host.nativeElement.querySelector('.month-plot__day.is-selected') as HTMLElement | null;
    if (!selected) return;
    const tracks = selected.closest('.month-plot__tracks') as HTMLElement | null;
    if (tracks && tracks.scrollWidth > tracks.clientWidth) {
      const left = selected.offsetLeft - (tracks.clientWidth - selected.offsetWidth) / 2;
      tracks.scrollLeft = Math.max(0, left);
    } else if (tracks) {
      tracks.scrollLeft = 0;
    }
    this.scrolledFor = this.selectedDate;
  }

  ngOnChanges(): void {
    const month = this.month || this.fallbackMonth();
    this.plot = monthPlot(month, this.transactions, this.jobIncomes, this.bills, this.subscriptions);
    if (!this.plot.days.some(day => day.date === this.selectedDate)) {
      this.selectedDate = this.plot.days.some(day => day.date === todayIsoDate())
        ? todayIsoDate()
        : (this.plot.days[0]?.date ?? `${month}-01`);
    }
    if (!this.rangeFrom) this.rangeFrom = `${month}-01`;
    if (!this.rangeThrough) this.rangeThrough = this.plot.days[this.plot.days.length - 1]?.date ?? `${month}-01`;
    this.scrolledFor = '';
  }

  get visibleDays(): MonthPlotDay[] {
    return this.phone ? weekWindow(this.plot.days, this.selectedDate) : this.plot.days;
  }

  get listDays(): MonthPlotDay[] {
    return monthPlotListedDays(this.visibleDays, this.selectedDate);
  }

  get weekLabel(): string {
    const days = this.visibleDays;
    if (!days.length) return '';
    return `${monthPlotDayLabel(days[0].date)} – ${monthPlotDayLabel(days[days.length - 1].date)}`;
  }

  get rangeHighlighted(): boolean {
    return this.rangePinned && !!this.rangeFrom && !!this.rangeThrough && this.rangeFrom !== this.rangeThrough;
  }

  dayOccupied(day: MonthPlotDay): boolean {
    return monthPlotDayOccupied(day);
  }

  weekStart(day: MonthPlotDay): boolean {
    return day.day === 1 || (day.day - 1) % 7 === 0;
  }

  get selectedDay(): MonthPlotDay | undefined {
    return this.plot.days.find(day => day.date === this.selectedDate);
  }

  get categories(): string[] {
    return [...new Set(this.transactions
      .filter(row => row.date.startsWith(`${this.plot.month}-`))
      .map(row => row.category)
      .filter(Boolean))].sort();
  }

  get comparison() {
    const delta = monthDelta(this.transactions, this.plot.month);
    const throughDay = this.comparisonThroughDay();
    return {
      delta,
      throughDay,
      merchants: throughDay
        ? monthPlotMerchants(this.transactions, this.plot.month, throughDay, this.pinnedCategory)
        : [],
    };
  }

  merchantActivityQuery(merchant: string): Record<string, string | null> {
    const throughDay = this.comparisonThroughDay();
    const through = throughDay
      ? `${this.plot.month}-${String(throughDay).padStart(2, '0')}`
      : null;
    return {
      month: 'all',
      from: `${this.plot.month}-01`,
      through,
      merchant,
      category: this.pinnedCategory || null,
    };
  }

  get activityRangeQuery(): Record<string, string | null> {
    return {
      month: 'all',
      from: this.rangeFrom || null,
      through: this.rangeThrough || null,
      category: this.pinnedCategory || null,
    };
  }

  postedRows(day: MonthPlotDay) {
    if (!this.pinnedCategory) return day.posted;
    return day.posted.filter(row => {
      const tx = this.transactions.find(item => item.id === row.id);
      return tx?.category === this.pinnedCategory;
    });
  }

  selectDay(date: string): void {
    this.selectedDate = date;
    this.selectedMatch = this.plot.days.find(day => day.date === date)?.scheduled.find(row => row.matched) ?? null;
    this.scrolledFor = '';
  }

  selectMatch(match: MonthPlotScheduled): void {
    this.selectedMatch = match;
  }

  pinCategory(category: string): void {
    this.pinnedCategory = this.pinnedCategory === category ? '' : category;
  }

  applyRange(): void {
    this.rangePinned = true;
    if (this.rangeFrom && this.rangeThrough && this.rangeFrom > this.rangeThrough) {
      const swap = this.rangeFrom;
      this.rangeFrom = this.rangeThrough;
      this.rangeThrough = swap;
    }
  }

  shiftWeek(step: number): void {
    const index = this.plot.days.findIndex(day => day.date === this.selectedDate);
    const next = this.plot.days[Math.max(0, Math.min(this.plot.days.length - 1, index + step * 7))];
    if (next) this.selectDay(next.date);
  }

  shiftDay(step: number): void {
    const index = this.plot.days.findIndex(day => day.date === this.selectedDate);
    const next = this.plot.days[Math.max(0, Math.min(this.plot.days.length - 1, index + step))];
    if (next) this.selectDay(next.date);
  }

  onDayPointerDown(date: string): void {
    this.dragStart = date;
  }

  onDayPointerEnter(date: string): void {
    if (!this.dragStart || date === this.dragStart) return;
    this.rangePinned = true;
    this.rangeFrom = this.dragStart < date ? this.dragStart : date;
    this.rangeThrough = this.dragStart < date ? date : this.dragStart;
  }

  onDayPointerUp(): void {
    this.dragStart = null;
  }

  barHeight(value: number): number {
    if (!value || !this.plot.maxAbs) return 0;
    const cap = this.phone ? 24 : 52;
    return Math.max(8, Math.round((Math.abs(value) / this.plot.maxAbs) * cap));
  }

  scheduledTotal(day: MonthPlotDay): number {
    return day.scheduled.reduce((sum, row) => sum + (row.direction === 'in' ? row.amount : -row.amount), 0);
  }

  dayLabel(date: string): string {
    return monthPlotDayLabel(date);
  }

  civilDayLabel(iso: string): string {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
    const [year, month, day] = iso.split('-').map(Number);
    return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString('en-GB', {
      weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
    });
  }

  private comparisonThroughDay(): number {
    const today = todayIsoDate();
    const todayMonth = today.slice(0, 7);
    const last = this.plot.days[this.plot.days.length - 1]?.day ?? 0;
    if (this.plot.month === todayMonth) return Number(today.slice(8, 10));
    if (this.plot.month < todayMonth) return last;
    return 0;
  }

  private fallbackMonth(): string {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  }
}
