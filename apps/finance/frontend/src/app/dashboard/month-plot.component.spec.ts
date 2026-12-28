import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { Transaction } from '../models/transaction.model';
import { MonthPlotComponent } from './month-plot.component';

describe('MonthPlotComponent', () => {
  beforeEach(() => TestBed.resetTestingModule());

  async function render(phone: boolean): Promise<ComponentFixture<MonthPlotComponent>> {
    spyOn(window, 'matchMedia').and.returnValue({
      matches: phone,
      media: phone ? '(max-width: 759px)' : '(max-width: 759px)',
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    } as unknown as MediaQueryList);
    await TestBed.configureTestingModule({
      imports: [MonthPlotComponent],
      providers: [provideRouter([])],
    }).compileComponents();
    const fixture = TestBed.createComponent(MonthPlotComponent);
    fixture.componentRef.setInput('month', '2026-12');
    fixture.componentRef.setInput('transactions', [{
      id: 1,
      date: '2026-12-25',
      type: 'expense',
      category: 'Food',
      amount: 18.4,
      description: 'Harbor Ferry',
      kind: 'purchase',
    } as Transaction]);
    fixture.componentInstance.selectedDate = '2026-12-25';
    fixture.detectChanges();
    return fixture;
  }

  it('keeps empty days from filling the month table on desktop', async () => {
    const fixture = await render(false);
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelectorAll('button.month-plot__day').length).toBe(31);
    expect(host.querySelectorAll('button.month-plot__day.is-empty').length).toBe(30);
    expect(host.querySelectorAll('button.month-plot__day.in-range').length).toBe(0);
    expect(host.querySelectorAll('.month-plot__table--days tbody tr').length).toBe(1);
    expect(host.textContent).toContain('Harbor Ferry');
    expect(host.querySelectorAll('.soundings-cut').length).toBe(1);
    expect(host.querySelector('button.month-plot__day.is-selected .soundings-cut')).not.toBeNull();
    expect(host.querySelector('input[name="plotFrom"]')).not.toBeNull();
    expect(host.querySelector('input[name="plotThrough"]')).not.toBeNull();
    expect(host.querySelector('#plot-from-civil')?.textContent?.trim()).toBe('Tuesday, 1 December 2026');
    expect(host.querySelector('#plot-through-civil')?.textContent?.trim()).toBe('Thursday, 31 December 2026');
    fixture.destroy();
  });

  it('shows one phone week above the occupied-day list', async () => {
    const fixture = await render(true);
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.month-plot__week-nav')).not.toBeNull();
    expect(host.querySelectorAll('button.month-plot__day').length).toBe(7);
    expect(host.querySelector('.month-plot__week-label')?.textContent).toContain('Dec');
    expect(host.querySelector('aside.month-plot__day')?.textContent).toContain('Harbor Ferry');
    expect(host.querySelectorAll('.month-plot__table--days tbody tr').length).toBe(1);
    fixture.componentInstance.shiftWeek(-1);
    fixture.detectChanges();
    expect(fixture.componentInstance.selectedDate).toBe('2026-12-18');
    expect(host.querySelectorAll('button.month-plot__day').length).toBe(7);
    fixture.destroy();
  });

  it('pins a dragged range without changing posted totals', async () => {
    const fixture = await render(false);
    const plot = fixture.componentInstance;
    plot.onDayPointerDown('2026-12-01');
    plot.onDayPointerEnter('2026-12-21');
    plot.onDayPointerUp();
    fixture.detectChanges();
    expect(plot.rangePinned).toBeTrue();
    expect(plot.rangeFrom).toBe('2026-12-01');
    expect(plot.rangeThrough).toBe('2026-12-21');
    expect(plot.plot.days[24].spending).toBe(18.4);
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('button.month-plot__day.in-range').length).toBe(21);
    fixture.destroy();
  });
});
